#!/usr/bin/env npx tsx
/** Offline paired story experiment. Never invokes the live preparer or image pipeline. */
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { CodexStoryWriter, writerEnvironment } from '../src/story/codex-writer.js';
import { buildWriterPrompt, type StoryPromptInput } from '../src/story/writer-prompt.js';
import { STORY_WRITER_JSON_SCHEMA, validateStory, validateWriterStory } from '../src/story/schema.js';
import type { DailyStory } from '../src/story/types.js';
import { summarizeStory } from '../src/story/story-store.js';
import type { HourlyConditions } from '../src/weather/types.js';
import { JUDGE_RUBRIC, PAIR_JUDGMENT_SCHEMA, PREFERRED_YOUNG_LEAD_RANGE, summarizeVariety, compareJudgments, checkDeclaredAges, type PairJudgment } from '../src/evaluation/story-variety.js';

const args = process.argv.slice(2);
const execute = args.includes('--execute');
const judgeOnly = args.includes('--judge-only');
const candidateOnly = args.includes('--candidate-only');
function option(name: string, fallback: string) { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; }
const source = path.resolve(option('--source', path.join(os.homedir(), '.haystack/stories')));
const runDir = path.resolve(option('--out', path.join(os.homedir(), '.codex/artifacts/haystack-story-variety', new Date().toISOString().slice(0, 10))));
const baselineRef = option('--baseline-ref', '541b827054abcf8187c7d3c2867755dcfa0495a4');
const concurrency = Number(option('--concurrency', '6'));
const executable = option('--codex', '/opt/homebrew/bin/codex');
const judgeModel = option('--judge-model', 'gpt-6-astra');
const allowed = new Set(['--execute', '--judge-only', '--candidate-only', '--source', '--out', '--baseline-ref', '--concurrency', '--codex', '--judge-model']);
for (let i = 0; i < args.length; i++) {
  if (!allowed.has(args[i])) throw new Error('Unknown evaluation argument');
  if (!['--execute', '--judge-only', '--candidate-only'].includes(args[i])) {
    if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Missing evaluation argument value');
    i++;
  }
}
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8) throw new Error('Concurrency must be 1–8');
if (runDir === source || runDir.startsWith(source + path.sep) || source.startsWith(runDir + path.sep)) throw new Error('Evaluation output must be separate from source vault');
const hash = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
function read<T>(file: string): T { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; }
function save(file: string, value: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(value, null, 2)); fs.renameSync(file + '.tmp', file);
}
async function pool<T>(items: readonly T[], task: (item: T) => Promise<void>) {
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) await task(items[cursor++]);
  }));
}
function weather(date: string, index: number): HourlyConditions[] {
  // Frozen representative weather, not a reconstruction of historical observations.
  return Array.from({ length: 24 }, (_, hour) => ({ time: `${date}T${String(hour).padStart(2, '0')}:00`,
    weatherCode: index % 3 === 0 ? 3 : 1, cloudPercent: index % 3 === 0 ? 80 : 20,
    precipProbability: 10, temperature: 8 + index % 12, isDay: hour >= 8 && hour < 18,
    humidity: 65, windSpeed: 8, windGusts: 15, visibility: 10000,
    precipitation: 0, rain: 0, snowfall: 0, snowDepth: 0, directRadiation: 100, diffuseRadiation: 50,
  }));
}

interface Case { date: string; image: string; candidateInput: StoryPromptInput; baselineInput: StoryPromptInput }
interface Manifest { baselineRef: string; baselinePromptHash: string; candidatePromptHash: string; baselineSchemaHash: string; candidateSchemaHash: string; judgeModel: string; rubricHash: string; judgeSchemaHash: string; source: string; createdAt: string; cases: Case[]; design: string }
async function judge(prompt: string, dir: string): Promise<PairJudgment> {
  fs.mkdirSync(dir, { recursive: true });
  const schema = path.join(dir, 'schema.json'), output = path.join(dir, 'response.json');
  save(schema, PAIR_JUDGMENT_SCHEMA); fs.writeFileSync(path.join(dir, 'prompt.txt'), prompt);
  const argv = ['exec', '--ignore-user-config', '--ignore-rules', '--ephemeral', '--skip-git-repo-check', '--sandbox', 'read-only',
    '--model', judgeModel, '-c', 'model_reasoning_effort="medium"', '-c', 'web_search="disabled"', '-c', 'project_doc_max_bytes=0',
    '-c', 'features.skip_host_skill_discovery=true',
    ...['apps', 'hooks', 'plugins', 'remote_plugin', 'shell_tool', 'unified_exec', 'skill_search', 'skill_mcp_dependency_install'].flatMap(x => ['-c', `features.${x}=false`]),
    '-C', dir, '--output-schema', schema, '-o', output, '--color', 'never', '-'];
  await new Promise<void>((resolve, reject) => {
    const child = spawn(executable, argv, { cwd: dir, env: writerEnvironment(), stdio: ['pipe', 'pipe', 'pipe'], detached: true });
    let bytes = 0, diagnostic = '';
    function kill() { try { if (child.pid) process.kill(-child.pid, 'SIGKILL'); } catch { /* exited */ } }
    const timer = setTimeout(kill, 600_000);
    child.stdout.on('data', (b: Buffer) => { bytes += b.length; if (bytes > 1_048_576) kill(); });
    child.stderr.on('data', (b: Buffer) => { bytes += b.length; diagnostic = (diagnostic + b.toString()).slice(-1024); if (bytes > 1_048_576) kill(); });
    child.stdin.on('error', () => {});
    child.on('error', () => { clearTimeout(timer); reject(new Error('judge_spawn')); });
    child.on('close', code => { clearTimeout(timer); if (code === 0 && fs.existsSync(output)) resolve(); else reject(new Error(/capacity/i.test(diagnostic) ? 'judge_capacity' : 'judge_exit')); });
    child.stdin.end(prompt);
  });
  const result = read<PairJudgment>(output);
  for (const p of [result.left, result.right]) {
    if (!p || !Array.isArray(p.humanProtagonists) || !Array.isArray(p.humanCast) || !Array.isArray(p.activities) || !['absent', 'present', 'uncertain'].includes(p.minors)
      || typeof p.coherent !== 'boolean') throw new Error('judge_invalid_output');
  }
  if (![result.freshness, result.coherence].every(v => ['left', 'right', 'tie'].includes(v))) throw new Error('judge_invalid_output');
  return result;
}
function blind(s: DailyStory) {
  return { title: s.title, premise: s.premise, cast: s.cast.map(c => ({ id: c.id, identity: c.identity })), scenes: s.scenes, ending: s.ending };
}
async function main() {
  if (!execute) {
    console.log(JSON.stringify({ mode: 'preview', pairs: 30, storyCalls: judgeOnly ? 0 : candidateOnly ? 30 : 60, judgeCalls: 30, imageCalls: 0, source, runDir, baselineRef, judgeModel, concurrency,
      design: '30 matched historical contexts; fixed prior14 history, full configured scene count; no rolling generated-history simulation; no live writes' }, null, 2)); return;
  }
  fs.mkdirSync(runDir, { recursive: true });
  const manifestPath = path.join(runDir, 'manifest.json');
  let manifest: Manifest;
  const baselineSource = execFileSync('git', ['show', `${baselineRef}:src/story/writer-prompt.ts`], { encoding: 'utf8' });
  const candidateHash = hash(fs.readFileSync('src/story/writer-prompt.ts'));
  const schemaFile = path.join(runDir, 'baseline-schema.mts');
  const schemaSource = execFileSync('git', ['show', `${baselineRef}:src/story/schema.ts`], { encoding: 'utf8' });
  if (fs.existsSync(schemaFile)) {
    if (hash(fs.readFileSync(schemaFile)) !== hash(schemaSource)) throw new Error('Frozen run configuration changed; archived baseline schema differs');
  } else fs.writeFileSync(schemaFile, schemaSource);
  const { STORY_JSON_SCHEMA: baselineSchema } = await import(pathToFileURL(schemaFile).href) as { STORY_JSON_SCHEMA: unknown };
  const baselineSchemaHash = hash(JSON.stringify(baselineSchema)), candidateSchemaHash = hash(JSON.stringify(STORY_WRITER_JSON_SCHEMA));
  if (fs.existsSync(manifestPath)) {
    manifest = read<Manifest>(manifestPath);
    if ((!judgeOnly && manifest.candidatePromptHash !== candidateHash) || manifest.baselinePromptHash !== hash(baselineSource) || manifest.rubricHash !== hash(JUDGE_RUBRIC) || manifest.judgeSchemaHash !== hash(JSON.stringify(PAIR_JUDGMENT_SCHEMA)) || manifest.baselineSchemaHash !== baselineSchemaHash || manifest.candidateSchemaHash !== candidateSchemaHash) throw new Error('Frozen run configuration changed; choose another output directory');
    if (manifest.judgeModel !== judgeModel) {
      if (manifest.cases.some(c => fs.existsSync(path.join(runDir, 'cases', c.date, 'judgment.json')))) throw new Error('Cannot change judge after any judgment; choose another output directory');
      save(path.join(runDir, 'judge-model-change.json'), { from: manifest.judgeModel, to: judgeModel, at: new Date().toISOString(), reason: 'Explicit judge selection before any completed judgments' });
      manifest.judgeModel = judgeModel; save(manifestPath, manifest);
    }
  } else {
    const all = fs.readdirSync(source).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && fs.existsSync(path.join(source, d, 'story.json'))).sort()
      .map(d => read<DailyStory>(path.join(source, d, 'story.json')));
    if (all.length < 30) throw new Error('At least30 source stories required');
    const cases: Case[] = all.slice(-30).map((s, index) => {
      const original = read<{ path: string; sha256: string }>(path.join(source, s.date, 'original.json'));
      const bytes = fs.readFileSync(original.path);
      if (hash(bytes) !== s.artworkHash || original.sha256 !== s.artworkHash) throw new Error('Source original hash mismatch');
      const image = path.join(runDir, 'cases', s.date, 'original' + path.extname(original.path));
      fs.mkdirSync(path.dirname(image), { recursive: true }); fs.writeFileSync(image, bytes);
      const prior = all.filter(p => p.date < s.date).slice(-14).reverse();
      const identity = { id: `evaluation-${s.date}`, date: s.date, timezone: s.timezone, artworkHash: s.artworkHash, createdAt: `${s.date}T05:00:00.000Z` };
      const common = { identity, hours: s.scenes.map(x => x.hour), forecast: weather(s.date, index) };
      return { date: s.date, image, candidateInput: { ...common, recentStories: prior.map(summarizeStory) },
        baselineInput: { ...common, recentStories: prior.map(({ date, title, premise, ending }) => ({ date, title, premise, ending })) } };
    });
    manifest = { baselineRef, baselinePromptHash: hash(baselineSource), candidatePromptHash: candidateHash, baselineSchemaHash, candidateSchemaHash, judgeModel, rubricHash: hash(JUDGE_RUBRIC), judgeSchemaHash: hash(JSON.stringify(PAIR_JUDGMENT_SCHEMA)), source,
      createdAt: new Date().toISOString(), cases,
      design: '30 paired historical artworks/contexts; same frozen representative forecast per pair; baseline original memory vs candidate enriched bounded memory; no rolling generated-history simulation' };
    save(manifestPath, manifest);
    save(path.join(runDir, 'thresholds.json'), { humanAgeBands: ['18–49', '50+'], preferredYoungLeadRange: PREFERRED_YOUNG_LEAD_RANGE, minimumYoungLeadShare: PREFERRED_YOUNG_LEAD_RANGE[0], supportingCast: 'any adult age; no quota', intergenerationalCasting: 'allowed, informational only; no quota', maximumActivityShare: .2, maximumPlotShare: 1 / 3,
      consecutiveActivity: 'flag', onlyHardRule: 'all humans18+', animals: 'no quotas or age tracking', quality: 'blind freshness and coherence comparisons; report ties and95% Wilson interval' });
    fs.writeFileSync(path.join(runDir, 'candidate-prompt.ts'), fs.readFileSync('src/story/writer-prompt.ts'));
    fs.writeFileSync(path.join(runDir, 'judge-rubric.txt'), JUDGE_RUBRIC);
    save(path.join(runDir, 'candidate-schema.json'), STORY_WRITER_JSON_SCHEMA);
    save(path.join(runDir, 'judge-schema.json'), PAIR_JUDGMENT_SCHEMA);
    fs.writeFileSync(path.join(runDir, 'evaluator.ts'), fs.readFileSync('scripts/evaluate-story-variety.ts'));
    fs.writeFileSync(path.join(runDir, 'metrics.ts'), fs.readFileSync('src/evaluation/story-variety.ts'));
  }
  const baselineFile = path.join(runDir, 'baseline-prompt.mts');
  if (fs.existsSync(baselineFile)) {
    if (hash(fs.readFileSync(baselineFile)) !== hash(baselineSource)) throw new Error('Frozen run configuration changed; archived baseline prompt differs');
  } else fs.writeFileSync(baselineFile, baselineSource);
  const { buildWriterPrompt: oldPrompt } = await import(pathToFileURL(baselineFile).href) as { buildWriterPrompt: typeof buildWriterPrompt };

  const writer = new CodexStoryWriter({ executable });
  const jobs = manifest.cases.flatMap((c, i) => (i % 2 ? ['candidate', 'baseline'] as const : ['baseline', 'candidate'] as const).map(arm => ({ c, arm })));
  await pool(judgeOnly ? [] : candidateOnly ? jobs.filter(j => j.arm === 'candidate') : jobs, async ({ c, arm }) => {
    const dir = path.join(runDir, 'cases', c.date), output = path.join(dir, `${arm}.json`);
    if (fs.existsSync(output)) return;
    const input = arm === 'candidate' ? c.candidateInput : c.baselineInput;
    const prompt = arm === 'candidate' ? buildWriterPrompt(input) : oldPrompt(input);
    fs.writeFileSync(path.join(dir, `${arm}-prompt.txt`), prompt);
    const start = Date.now();
    try {
      const raw = await writer.write({ prompt, imagePath: c.image, schema: arm === 'candidate' ? STORY_WRITER_JSON_SCHEMA : baselineSchema });
      save(path.join(dir, `${arm}-response-${start}.json`), raw);
      const expected = { ...input.identity, hours: input.hours };
      const s = arm === 'candidate' ? validateWriterStory(raw, expected) : validateStory(raw, expected);
      save(output, s); fs.rmSync(path.join(dir, `${arm}-failure.json`), { force: true }); save(path.join(dir, `${arm}-receipt.json`), { durationMs: Date.now() - start, status: 'successful', outputHash: hash(JSON.stringify(s)) });
      fs.appendFileSync(path.join(dir, 'generation-attempts.jsonl'), JSON.stringify({ arm, startedAt: new Date(start).toISOString(), status: 'successful' }) + '\n');
      console.log(`STORY ${c.date} ${arm} completed (${Math.round((Date.now() - start) / 1000)}s)`);
    } catch (e) { fs.appendFileSync(path.join(dir, 'generation-attempts.jsonl'), JSON.stringify({ arm, startedAt: new Date(start).toISOString(), status: 'failed', code: e instanceof Error ? e.message : 'failed' }) + '\n'); save(path.join(dir, `${arm}-failure.json`), { code: e instanceof Error ? e.message.replace(/[^\w -]/g, '').slice(0, 100) : 'failed' }); console.log(`STORY ${c.date} ${arm} failed`); }
  });
  await pool(manifest.cases, async (c) => {
    const dir = path.join(runDir, 'cases', c.date), file = path.join(dir, 'judgment.json');
    if (fs.existsSync(file) || !['baseline', 'candidate'].every(a => fs.existsSync(path.join(dir, `${a}.json`)))) return;
    const baseline = read<DailyStory>(path.join(dir, 'baseline.json')), candidate = read<DailyStory>(path.join(dir, 'candidate.json'));
    // Balanced order, frozen before seeing any responses. No experiment labels reach the judge.
    const index = manifest.cases.indexOf(c), candidateSide = index % 2 ? 'left' as const : 'right' as const;
    const prompt = `${JUDGE_RUBRIC}\nACTIVITY CATEGORIES: ${JSON.stringify(PAIR_JUDGMENT_SCHEMA.properties.left.properties.activities.items.enum)}\nPLOT CATEGORIES: ${JSON.stringify(PAIR_JUDGMENT_SCHEMA.properties.left.properties.plot.enum)}\nINPUT DATA:\n${JSON.stringify({
      history: c.candidateInput.recentStories, left: blind(candidateSide === 'left' ? candidate : baseline), right: blind(candidateSide === 'right' ? candidate : baseline),
    })}`;
    try { const judgment = await judge(prompt, path.join(dir, 'judge'));
      for (const side of ['left', 'right'] as const) {
        const story = (side === candidateSide) ? candidate : baseline;
        const allowedIds = new Set(story.cast.map(c => c.id));
        const profile = judgment[side], humans = profile.humanCast!;
        for (const entries of [humans, profile.humanProtagonists]) {
          if (new Set(entries.map(c => c.id)).size !== entries.length || entries.some(c => !allowedIds.has(c.id) || (c.age !== null && (!Number.isInteger(c.age) || c.age < 0)))) throw new Error('judge_invalid_cast');
        }
        if (profile.humanProtagonists.some(c => !humans.some(h => h.id === c.id))) throw new Error('judge_incomplete_cast');
      }
      save(file, { candidateSide, judgment }); fs.rmSync(path.join(dir, 'judge-failure.json'), { force: true }); console.log(`JUDGE ${c.date} completed`); }
    catch (e) { save(path.join(dir, 'judge-failure.json'), { code: e instanceof Error ? e.message : 'failed' }); console.log(`JUDGE ${c.date} failed`); }
  });
  const completed = manifest.cases.flatMap(c => {
    const file = path.join(runDir, 'cases', c.date, 'judgment.json');
    return fs.existsSync(file) ? [{ date: c.date, ...read<{ candidateSide: 'left' | 'right'; judgment: PairJudgment }>(file) }] : [];
  });
  const declaredAgeIssues = completed.flatMap(r => {
    const s = read<DailyStory>(path.join(runDir, 'cases', r.date, 'candidate.json'));
    return checkDeclaredAges(s.cast, r.judgment[r.candidateSide]).map(issue => ({ date: r.date, ...issue }));
  });
  const incompleteCastObservations = [...new Set(declaredAgeIssues.filter(i => i.issue === 'unclassified_human').map(i => i.date))];
  const report = { declaredAgeIssues, incompleteCastObservations, design: manifest.design, judgeModel, complete: completed.length === 30, pairs: completed.length,
    baseline: summarizeVariety(completed.map(r => ({ date: r.date, profile: r.judgment[r.candidateSide === 'left' ? 'right' : 'left'] }))),
    candidate: summarizeVariety(completed.map(r => ({ date: r.date, profile: r.judgment[r.candidateSide] }))),
    comparisons: compareJudgments(completed),
    limitations: ['Model judgments are not independently human-calibrated.', 'Fixed historical contexts do not test accumulation over a new30-day rolling history.', 'Representative frozen weather is not historical observed weather.', 'No images generated or graded.', 'Other activity/plot classifications are reported but not treated as one shared family.'],
  };
  save(path.join(runDir, 'report.json'), report);
  const pct = (n: number, d: number) => d ? `${Math.round(n / d * 100)}%` : 'n/a';
  const b = report.baseline, c = report.candidate;
  function frequencyTable(before: Record<string, number>, after: Record<string, number>) {
    const families = [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .sort((a, b) => Math.max(before[b] ?? 0, after[b] ?? 0) - Math.max(before[a] ?? 0, after[a] ?? 0));
    return '| Family | Baseline stories | Revised stories |\n|---|---:|---:|\n' + families.map(f => `| ${f} | ${before[f] ?? 0} | ${after[f] ?? 0} |`).join('\n');
  }
  const md = `# Story variety experiment\n\n${completed.length}/30 paired cases complete. Judge: ${judgeModel}.\n\n${manifest.design}.\n\n| Measure | Baseline | Revised |\n|---|---:|---:|\n| Human protagonists18–49 | ${b.ageCounts['18–49']} (${pct(b.ageCounts['18–49'], b.humanProtagonists)}) | ${c.ageCounts['18–49']} (${pct(c.ageCounts['18–49'], c.humanProtagonists)}) |\n| Human protagonists50+ | ${b.ageCounts['50+']} (${pct(b.ageCounts['50+'], b.humanProtagonists)}) | ${c.ageCounts['50+']} (${pct(c.ageCounts['50+'], c.humanProtagonists)}) |\n| Unknown protagonist ages | ${b.ageCounts.unknown} | ${c.ageCounts.unknown} |\n| Younger-lead share (known ages; soft target85–90%) | ${b.youngLeadShare === null ? 'n/a' : Math.round(b.youngLeadShare * 100) + '%'} | ${c.youngLeadShare === null ? 'n/a' : Math.round(c.youngLeadShare * 100) + '%'} |\n| All human cast18–49 /50+ /unknown | ${b.humanCastAgeCounts['18–49']} / ${b.humanCastAgeCounts['50+']} / ${b.humanCastAgeCounts.unknown} | ${c.humanCastAgeCounts['18–49']} / ${c.humanCastAgeCounts['50+']} / ${c.humanCastAgeCounts.unknown} |\n| Supporting humans18–49 /50+ /unknown | ${b.supportingAgeCounts['18–49']} / ${b.supportingAgeCounts['50+']} / ${b.supportingAgeCounts.unknown} | ${c.supportingAgeCounts['18–49']} / ${c.supportingAgeCounts['50+']} / ${c.supportingAgeCounts.unknown} |\n| Mixed-age human casts (no quota) | ${b.mixedAdultAgeCastStories} | ${c.mixedAdultAgeCastStories} |\n| Stories with full-cast observations | ${b.classifiedCastStories}/30 | ${c.classifiedCastStories}/30 |\n| Adults-only judge result | ${b.adultsOnly} | ${c.adultsOnly} |\n| Coherent stories | ${b.coherentStories} | ${c.coherentStories} |\n| Activity families above20% | ${b.flags.filter(f => f.metric === 'activity_frequency').length} | ${c.flags.filter(f => f.metric === 'activity_frequency').length} |\n| Consecutive activity repeats | ${b.flags.filter(f => f.metric === 'consecutive_activity').length} | ${c.flags.filter(f => f.metric === 'consecutive_activity').length} |\n| Plot families above one-third | ${b.flags.filter(f => f.metric === 'plot_frequency').length} | ${c.flags.filter(f => f.metric === 'plot_frequency').length} |\n\nComparisons (revised / baseline / ties): freshness ${report.comparisons.freshness.candidateWins} / ${report.comparisons.freshness.baselineWins} / ${report.comparisons.freshness.ties}; coherence ${report.comparisons.coherence.candidateWins} / ${report.comparisons.coherence.baselineWins} / ${report.comparisons.coherence.ties}.\n\nThe 85–90% younger-protagonist range is a soft preference; supporting ages and mixed-age casts have no quota.\n\nDeclared-age metadata discrepancies/unknowns: ${declaredAgeIssues.length}. Incomplete candidate cast observations: ${incompleteCastObservations.length}.\n\n## Activity counts\n\n${frequencyTable(b.activities, c.activities)}\n\n## Plot counts\n\n${frequencyTable(b.plots, c.plots)}\n\n## Limits\n\n${report.limitations.map(x => '- ' + x).join('\n')}\n\nRaw stories, frozen prompts, judge inputs/outputs, thresholds and receipts are retained alongside this report.\n`;
  const caseTable = completed.map(r => {
    const dir = path.join(runDir, 'cases', r.date);
    const baseline = read<DailyStory>(path.join(dir, 'baseline.json'));
    const candidate = read<DailyStory>(path.join(dir, 'candidate.json'));
    const winner = r.judgment.freshness === 'tie' ? 'Tie' : r.judgment.freshness === r.candidateSide ? 'Revised' : 'Baseline';
    for (const [arm, story] of [['baseline', baseline], ['candidate', candidate]] as const) {
      const text = `# ${story.title}\n\n${story.premise}\n\n## Cast\n\n${story.cast.map(c => '- ' + c.identity).join('\n')}\n\n${story.scenes.map(s => `## ${String(s.hour).padStart(2, '0')}:00\n\n${s.state}\n\n${s.action}`).join('\n\n')}\n\n## Ending\n\n${story.ending}\n`;
      fs.writeFileSync(path.join(dir, arm + '.md'), text);
    }
    const safe = (s: string) => s.replaceAll('|', '/').replaceAll('\n', ' ');
    return `| ${r.date} | [${safe(baseline.title)}](${path.join(dir, 'baseline.md')}) | [${safe(candidate.title)}](${path.join(dir, 'candidate.md')}) | ${winner} | ${safe(r.judgment.evidence)} |`;
  });
  fs.writeFileSync(path.join(runDir, 'report.md'), md + '\n## Paired stories\n\n| Context date | Baseline title | Revised title | Fresher | Judge evidence |\n|---|---|---|---|---|\n' + caseTable.join('\n') + '\n');
  console.log(`REPORT ${path.join(runDir, 'report.md')} (${completed.length}/30)`);
  if (!report.complete) process.exitCode = 1;
}
main().catch(e => { console.error(e instanceof Error ? e.message : 'Evaluation failed'); process.exitCode = 1; });
