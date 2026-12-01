import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { afterEach, expect, it } from 'vitest';
import { image, story } from '../story/fixtures.js';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach(d => rmSync(d, { recursive: true, force: true })));
it('resumes only missing work, freezes schemas, and writes nothing to the source vault', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'story-variety-cli-')); dirs.push(dir);
  const source = join(dir, 'source'), out = join(dir, 'evaluation'), log = join(dir, 'calls.jsonl');
  mkdirSync(source);
  const png = await image(), sha = createHash('sha256').update(png).digest('hex');
  const original = join(source, 'original.png'); writeFileSync(original, png);
  const sourceBefore: Record<string, string> = {};
  for (let i = 1; i <= 30; i++) {
    const date = `2026-01-${String(i).padStart(2, '0')}`, day = join(source, date); mkdirSync(day);
    const s = { ...story(sha), date };
    for (const [file, value] of Object.entries({ 'story.json': s, 'original.json': { path: original, sha256: sha } })) {
      const p = join(day, file), text = JSON.stringify(value); writeFileSync(p, text); sourceBefore[p] = text;
    }
  }
  const fake = join(dir, 'codex.mjs');
  writeFileSync(fake, `#!/usr/bin/env node
import fs from 'node:fs';
const args=process.argv.slice(2), get=k=>args[args.indexOf(k)+1];
let prompt=''; for await (const chunk of process.stdin) prompt+=chunk;
const isJudge=!args.includes('--image');
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({isJudge})+'\\n');
let value;
if(isJudge){
 const d=JSON.parse(prompt.split('INPUT DATA:\\n')[1]);
 const p=s=>{const humanCast=[{id:'lead',age:Number(s.cast[0].identity.match(/(\\d+) años/)[1])}];return {humanCast,humanProtagonists:humanCast,minors:'absent',activities:['exploring'],plot:'discovery',coherent:true,evidence:'An explicitly adult lead explores.'};};
 value={left:p(d.left),right:p(d.right),freshness:'tie',coherence:'tie',evidence:'Both have a coherent discovery.'};
}else{
 const d=JSON.parse(prompt.split('INPUT DATA (JSON):\\n')[1]);
 const schema=JSON.parse(fs.readFileSync(get('--output-schema'),'utf8'));
 const revised=schema.properties.cast.items.required.includes('humanAge');
 value={...d.identity,schemaVersion:1,title:'La visita',premise:'Una persona adulta explora.',trailer:'Una persona adulta explora el jardín.',cast:[{id:'lead',identity:'Persona adulta de '+(revised?28:56)+' años.',...(revised?{humanAge:28}:{})}],scenes:d.hours.map(hour=>({hour,presentCast:['lead'],state:'La persona está en el jardín.',action:'Explora el jardín.'})),ending:'Vuelve a casa.'};
}
fs.writeFileSync(get('-o'),JSON.stringify(value));
`);
  chmodSync(fake, 0o755);
  const argv = ['--import', 'tsx', resolve('scripts/evaluate-story-variety.ts'), '--execute', '--source', source, '--out', out, '--codex', fake, '--concurrency', '8'];
  function run() { return spawnSync(process.execPath, argv, { encoding: 'utf8', timeout: 60_000 }); }
  const first = run(); expect(first.status, first.stdout + first.stderr).toBe(0);
  const calls = () => readFileSync(log, 'utf8').trim().split('\n').length;
  expect(calls()).toBe(90);
  const manifestPath = join(out, 'manifest.json'), manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  expect(manifest.candidateSchemaHash).toMatch(/^[a-f0-9]{64}$/);
  expect(manifest.baselineSchemaHash).toMatch(/^[a-f0-9]{64}$/);
  expect(manifest.judgeSchemaHash).toMatch(/^[a-f0-9]{64}$/);
  rmSync(join(out, 'cases/2026-01-30/candidate.json')); rmSync(join(out, 'cases/2026-01-30/judgment.json'));
  const resumed = run(); expect(resumed.status, resumed.stdout + resumed.stderr).toBe(0); expect(calls()).toBe(92);
  const goodManifest = JSON.stringify(manifest);
  manifest.candidateSchemaHash = 'wrong'; writeFileSync(manifestPath, JSON.stringify(manifest));
  const changed = run(); expect(changed.status).toBe(1); expect(changed.stderr).toContain('Frozen run configuration changed'); expect(calls()).toBe(92);
  const changedJudge = JSON.parse(goodManifest); changedJudge.judgeSchemaHash = 'wrong';
  writeFileSync(manifestPath, JSON.stringify(changedJudge));
  const judgeDrift = run(); expect(judgeDrift.status).toBe(1);
  expect(judgeDrift.stderr).toContain('Frozen run configuration changed'); expect(calls()).toBe(92);
  writeFileSync(manifestPath, goodManifest);
  const schemaPath = join(out, 'baseline-schema.mts'), alteredSnapshot = readFileSync(schemaPath, 'utf8') + '\n// retained audit marker\n';
  writeFileSync(schemaPath, alteredSnapshot);
  const altered = run(); expect(altered.status).toBe(1);
  expect(readFileSync(schemaPath, 'utf8')).toBe(alteredSnapshot); expect(calls()).toBe(92);
  for (const [p, text] of Object.entries(sourceBefore)) expect(readFileSync(p, 'utf8')).toBe(text);
  expect(readFileSync(original).equals(png)).toBe(true);
}, 90_000);
