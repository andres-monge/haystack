# Daily artwork stories

Daily story mode is opt-in. Haystack prepares one standalone story from today's artwork and full forecast, then depicts the current hourly scene. Interactive editing, scenario overrides and artwork extension keep their independent prompts and original-only references.

A local `codex exec` process uses the existing ChatGPT login with `gpt-6.1-sol` at medium effort, falling back to `gpt-6-sol` when the primary reports model capacity or times out. It receives the original artwork, today's forecast and up to 14 brief recent-story summaries. One bounded preparation operation proposes the cast, complete scene states, ending and a spoiler-free Spanish trailer. Both models share a ten-minute deadline and 1 MiB output budget; the primary has at most 300 seconds so a silent hang leaves time for the fallback. Other errors do not start a second model attempt. Each attempt logs its model, elapsed time, outcome, exit code and a safe diagnostic category (transport, rate limit, authentication or none), without raw child output. The expanded deadline gives a fourteen-scene story more headroom than the former 150-second primary allowance. Safe writer failure codes are persisted and logged without raw child diagnostics. Other failures identify their preparation stage (original snapshot, forecast fetch/validation, recent summaries, story validation or commit); a successful writer exit without its required response file reports `writer_output_missing`. The visual-first baseline plans distinct visible situations before connecting them into a simple causal story. Adjacent scenes should change substantially in dominant activity, prominent shapes/groups and arrangement, rather than merely moving an object or continuing preparation. Physically plausible temporary foreground objects and activity can use the whole existing frame beyond a main building or its immediate surroundings. All human story characters and background people must be adults aged 18 or older. Children, babies, teenagers and other minors are excluded from stories and rendered images. The scene prompt applies this rule even when older story data or reference images contain a minor. The camera, permanent architecture, artistic style and character identities remain fixed. Comedy, adventure, suspense, tenderness and inspiration are available, with a warm, hopeful or satisfying ending; moral growth is not required. Structural validation protects identity and scene slots; narrative taste still needs household review.

## Configuration and activation

Configure these separately from image-provider credentials:

```dotenv
HAYSTACK_STORY_ENABLED=false
HAYSTACK_STORY_PREPARE_TIME=06:45
HAYSTACK_STORY_DIR=/absolute/path/to/story-state
HAYSTACK_CODEX_PATH=/opt/homebrew/bin/codex
# Optional: root of the existing synced Obsidian vault (both public notes)
HAYSTACK_TRAILER_DIR=/absolute/path/to/vault
```

Story mode needs `HAYSTACK_IMAGE_DIR`, latitude, longitude and timezone. Preparation uses the configured timezone, normally Europe/Madrid; the shared trailer handoff requires Europe/Madrid. Active hours are exactly the existing start-inclusive/end-exclusive window, or all 24 hours if unset. For example, an 08:00–22:00 configuration gives fourteen slots, 08 through 21. Preparation is independent of that window: the resident server checks the morning time and catches up after waking before active end. It prepares only an unprepared date. Failed or interrupted preparation retries automatically in each later local hour before active end, preserving the frozen original and stopping once a story is ready. The persisted failure timestamp prevents restarting the server from retrying again in the same hour. A successful retry during active hours requests the current scene without replaying missed hours.

Authenticate with `codex login` and verify `codex login status` says ChatGPT. The executable path is absolute, so launchd's minimal PATH need not contain Codex. The writer uses a dedicated temporary cwd, ignores user configuration/rules, disables apps, MCP configuration inheritance, hooks, plugins and shell tools, and allowlists runtime/login environment fields. API keys and unrelated credentials never enter its environment. Execution is ephemeral and read-only, bounded to 600 seconds and 1 MiB of captured output. Read-only restricts writes; it is not filesystem read isolation. The writer receives no vault path or note contents.

Activation requires explicitly enabled configuration and a resident-server restart. The approved production deployment is recorded below. The Mac must be awake; launchd cannot overcome clamshell sleep.

## Inspect and recover locally

```bash
npm run story:prepare                 # prepare today, reusing a ready artifact
npm run story:prepare -- --retry      # explicitly retry a failed attempt
npm run story:prepare -- --export     # re-export the ready trailer and committed recap; no generation
```

These commands use local configuration and can write the configured trailer destination. For trials, point story, rotation and trailer storage at temporary fixtures; do not use the live vault. Export failure does not discard a ready story. `--export` retries only the handoff, with no writer call. Missing forecast or incomplete/non-finite slots cannot produce a ready story or new trailer.

## Rendering and durability

The original is frozen before writing and remains canonical all day even if the rotation directory changes. The first successful image starts from that original, including a late first render. Later images use the original followed by the preceding successful same-story frame. Its story ID, local date, artwork hash and preceding scene hour must all match. Failed attempts and interactive outputs never become story references. The current scene carries cumulative props/location state and only its present characters, allowing missed hours without backlog replay.

Fresh Scenario conditions control weather and light while the prepared cast and premise stay fixed. All providers receive the same ordered references and use geometry from the original. Story mode never changes artwork after provider exhaustion. Changing active hours preserves an already-ready story; rendering holds if its committed slots no longer match the configured window. Missing story, unavailable required snapshots or generation failure retains the displayed Render. Current-slot deduplication matches story identity, so an interactive image in that hour does not suppress the scheduled scene.

Story JSON, original and latest continuity snapshots live outside normal output retention. Image sidecars remain the Render commit authority. On restart, validated committed same-story outputs repair a lagging continuity pointer. A required corrupt frame holds rendering rather than silently dropping the second reference. A new local date owns its own story and references; a late prior-day completion cannot advance the new day's pointer.

## Public trailer contract

`Haystack/TV Today.md` keeps its exact original contract, atomically after story commit:

```yaml
---
schema_version: 1
date: "2026-10-10"
story_id: "opaque-story-id"
artwork_id: "content-sha256"
ready: true
generated_at: "2026-10-10T04:45:00.000Z"
---
```

The body contains exactly the Spanish trailer sentence. Future beats, full premise/cast, separate ending, history and image references remain local. The date is never relabeled during re-export. Existing Obsidian Sync transports the note; no additional sync service is introduced. A downstream assistant must reject absent, invalid or stale notes and may include the eligible trailer under `¿Qué pasa hoy en la tele?` in an existing message. Consumer integration belongs to a separate plan.

## Current story so far

The same configured vault root receives one fixed `Haystack/TV Story So Far.md`. Its header contains `schema_version: 1`, the quoted Madrid-local `date`, `story_id`, `artwork_id`, `ready: true`, ISO `updated_at`, and nullable `latest_scene_hour`. The body starts with the spoiler-free trailer, followed only by chronological `## HH:00` sections containing the committed scenes' state/action. These hours identify story slots; they do not mean an action lasted an hour.

Preparation initially publishes trailer-only zero progress. Only successfully committed same-story renders can advance it. Failed, skipped, interactive, wrong-story and future slots are excluded; skipped hours remain gaps. A later successful scene may describe current cumulative state without claiming the missing scene occurred. The full premise, cast catalogue, future scenes and separate ending field are never exported. The final scene's visible result becomes eligible when its render commits.

Progress is captured durably outside normal image retention before purge. Retained commit evidence can repair a missed capture on restart, and `story:prepare -- --export` republishes without another writer or image call. Publication is atomic and ordered, with current-date/identity checks: delayed yesterday work cannot replace today's note, nor can an older prefix replace a newer one. Export failure does not invalidate an already successful render. No exported recap archive is created.

A busy or failed final publication needs restart or explicit re-export if no later scene succeeds. During a progress-storage outage, cleanup preserves uncaptured sidecars and may temporarily retain more images than the configured limit; normal cleanup resumes after recovery.

The downstream assistant's separately owned Spanish `tv-story-so-far` skill reads this exact note through its existing Obsidian capability. It validates current Madrid date/readiness/identity and never extrapolates the plot. Before the first render, it can give only the trailer and say that no story scene has been generated. A missing or stale note yields an honest unavailable response. Generated progress is not an acknowledgement that the TV displayed an image; the kiosk has no display acknowledgement. Delayed sync means the consumer reports the last available generated update.

## Release checks

Local tests cover identity, persistence, payload order, scheduling and fixture-note format. Five bounded subscription-writer fixture runs have confirmed structured responses using the configured model/effort and ChatGPT login in the production wrapper; actual launchd wake behavior still needs a release check. Review actual stories for specificity, warmth, visual feasibility, late entrances and trailer spoilers. Neither schema validation nor automated tests establish creative quality.

For each rollout, verify the synced note's arrival/readiness and the downstream assistant's active message source. The deployment below records those current runtime checks. Morning wake behavior and the next natural downstream delivery still need observation. D was selected from an eight-frame prototype; full-active-window stability and visual quality on Gemini/xAI remain unproven. Additional paid image trials require separate scope and budget.

## Local verification record — 2026-10-10

The TypeScript build passed and all 637 Vitest tests passed with file parallelism disabled. ESLint could not run: the repository has no ESLint 9 configuration file. No live service, launchd job, vault or image provider was changed or called for these checks.

Three actual subscription-backed writer calls used the production wrapper, `gpt-6.1-sol` at medium effort, ChatGPT authentication and the allowlisted environment. Each produced a schema-valid 12-scene story in approximately 98–109 seconds, using temporary state and fixture forecasts:

| Artwork / forecast | Story | Observation |
|---|---|---|
| Hotel Adriano / sunny | El concierto de las cucharas | Visible ensemble premise; initially introduced a sign and overly fixed weather language |
| Waterfall landscape / rain | El concierto de las gotas | Warm, visually concrete family premise; repeated the concert theme with no supplied history |
| France landscape / recent story summaries | El capitán de las tres puertas | Different croquet premise with clear props and relationships |

The writer prompt now forbids added lettering and asks to preserve setting and period; the scene prompt gives current render conditions authority over forecast weather. Two subsequent writer runs exercised that final wording; image rendering has not been trialed with it. Full local JSON samples and invocation receipts remain under `.context/compound-engineering/daily-story-verification/` for household review; they are not exported in the public note. Household creative acceptance, full-day image continuity, morning wake/sync and downstream delivery acceptance remain release checks.

### Follow-up: final calibrated writer prompt

Two further production-wrapper calls used the final prompt at `8a115af`, the same model/effort and temporary state. The lake/clear run received all three earlier summaries; the dancing/rain run received those plus the new lake summary, through the normal newest-first store history. Both returned valid 12-scene stories without retries (115.1 and 118.8 seconds).

| Source / final-prompt story | Creative findings |
|---|---|
| `artwork/lake-landscape.png` — Una montaña con orejas | Painter/horse obstruction and portrait progression; controlled entrances and complete prop state. Tiny figures and canvas details may be hard to read on the TV. |
| `artwork/dancing-landscape.png` — El dragón que no sabía hacer reverencias | Large puppet/branch/hat comedy offers stronger poses. Rain motivates shelter; written puddles need a fresh dry Scenario to override them. |

Neither repeats concerts or croquet, but both reuse Inés/Tomás, helpers solving a practical problem and a warm cooperative finish. The dragon's proud adult learning from another character echoes the croquet arc. No written lettering or modern props were requested, and both trailers leave the resolution unrevealed. Setting preservation and current-weather authority are supported in the text and prompt; no image run demonstrates them.

The compact human review is `.context/compound-engineering/daily-story-verification/final-prompt-review.md`, with source links and clearly marked spoiler scenes. Full prompts, proposals, validated stories and receipts are adjacent. These two runs close the final-writer-prompt smoke gap; they do not establish household acceptance or rendered visual quality. Runtime code is unchanged, so the existing build/637-test result still applies; only documentation verification was repeated.

### Recap producer verification

The U7 review completed with local receipts retained outside Git. Both confirmed findings were resolved: unavailable story storage now postpones purge of uncaptured commit evidence, and the future-scene recovery test retains its evidence through the late-clock assertion. The outage regression failed before the fix and passed afterward. Exact zero-progress and committed-progress notes assert every header field and the visible trailer/state/action content.

Final TypeScript build and all 646 tests across 31 files passed after the fixes. ESLint remains unavailable because the existing repository has no ESLint 9 configuration. Three simplification reviewers found no useful reuse or clarity change; two bounded-work efficiency suggestions were skipped to retain conservative recovery timing.

The approved single-call creative baseline produced today's real `El retrato del dueño`, using `gpt-6.1-sol` at medium effort and the frozen current `ghibli-bar.jpeg`. All fourteen slots, 08 through 21, validated. Its artwork hash matches the current rotation selection; preparation neither selected tomorrow nor regenerated an existing ready story. This is writer and identity evidence, not a full-day image-continuity trial.

## Production deployment — 2026-10-10

Reviewed code `93068f2` was fast-forwarded into clean `main` and pushed. Story mode was enabled with 06:45 preparation in Europe/Madrid, the existing 08:00–22:00 image window, the configured synced vault and durable state under `~/.haystack/stories`. The installed server job was restarted without reinstalling launchd. Its startup log records Node v22.22.0; the scheduler health endpoint reports running. The unchanged backup trigger remains HH:05, with a 660-second wait and no curl retry.

Today's ready story is `ce4cd9a2-9655-41ac-a1a0-884bf738bb17`. Both notes initially exported only its trailer. Normal late-wake catch-up then committed `20261010_191715_801220c2` for slot 21 through OpenAI in 22.35 seconds. This first story render correctly bootstrapped from the frozen original. Durable progress and the recap contain only scene 21; earlier ungenerated slots remain absent. The downstream parser accepts the two Mac public notes and verifies the recap body matches that committed scene's state/action. The kiosk-facing latest-image API returns the same render and serves bytes matching its saved SHA-256.

A local rollback procedure restores the previous server source/configuration and exact predeployment public-note state without resetting the repository or discarding durable stories. Sanitized writer, export, runtime and review-resolution receipts and private configuration backups stay local.

The separately reviewed downstream consumer was deployed. Its `tv-story-so-far` skill was reported eligible, model-visible and user-invocable. Both exact public-note hashes on its synced mount matched the Mac, and its runtime reader returned the eligible trailer and only committed scene 21. The existing message integration received the reviewed TV appendix after drift checks. Private deployment identifiers, schedule details and rollback locations are omitted here.

Generation, serving and public-note export are verified. The next scheduled preparation and downstream delivery, full-day reference continuity and physical TV display have not been observed; there is no kiosk display acknowledgement.

## Accepted visual-first calibration — 2026-10-13

The household accepted the Hotel Adriano visual-first comparison for real use. The writer first plans distinct visual situations with substantial adjacent-frame changes, then connects them through simple causality and varied emotions. The renderer preserves the original camera/framing and permanent architecture while allowing temporary staging to change across the existing frame, including prominent foreground objects through natural perspective. The hotel/pier-specific prototype sentence was generalized to all artworks. All remaining Spanish, schema, artistic, physical-condition, character and data-boundary instructions are preserved.

The accepted evidence is under `.context/compound-engineering/ce-prototype/2026-10-13-adriano-story-interest/visual-first/`: `prompt-changes.json`, `verification.json` and `parent-visual-review.md`. Four revised frames showed clear foreground-scale/staging gains against the matched control; the 12→13 transition remained weaker. The household accepted that limitation. This comparison used a matched GPT 6 Sol prototype writer; its shim is not production code. Production keeps configured GPT 6.1 Sol medium with its existing capacity/timeout fallback, the existing image chain/quality, D continuity and schedules.

No new prompt-text unit tests were added: they would mirror the prose rather than prove visual variety. The accepted rendered comparison is the creative evidence; existing prompt/privacy, writer, scheduler and provider tests supply regression coverage. No further paid trial, today-story regeneration, scheduler trigger or downstream assistant change is part of this rollout. Tomorrow was not already prepared at preflight, so its normal preparation will use the new prompt. Tomorrow's run and physical TV display remain unobserved.

TypeScript build and all 662 tests pass. The first full run had a five-second timeout in an unchanged legacy-image HTTP test; that test passed in isolation and the subsequent full run passed without assertion changes. ESLint remains unavailable because the repository has no ESLint 9 configuration. Focused `ce-code-review` completed with no findings; it verified the approved substitutions and collected a local adversarial pass.

## Source-style fidelity — 2026-10-20

Andrés selected option B from the isolated localhost comparison: stronger source-style instructions while retaining the existing prominent foreground staging. The renderer now makes the canonical original authoritative for rendering technique, texture, edge treatment, detail and abstraction, including every added character and prop. Pixel-like features are preserved when present; painted and other originals retain their own technique. Narrative details must be simplified when necessary to preserve that technique, and continuity images may guide identity/state without overriding the original style. The writer, story data, provider order/quality and schedules are unchanged.

The accepted visual sample, exact experiment prompts, original and metadata remain in ignored `.context/compound-engineering/style-fidelity-2026-10-20/`. B used Sunburst with explicit granular-source wording; production generalizes that wording to follow each source's actual medium. That generalization and continuity behavior have not had a separate rendered trial. Three fresh Sunburst samples completed; both Gemini model attempts returned provider errors without an image, so this experiment does not establish a provider comparison or consistent success rate.

TypeScript build and all 662 tests passed. Existing prompt/privacy and scheduler/provider tests remain unchanged; new prose assertions would mirror the implementation without proving style fidelity. The owner-selected B render supplies visual acceptance for the approach. Lint remains blocked by the pre-existing missing ESLint 9 configuration.

Focused `ce-code-review` completed with no findings (`20261020-124958-dd3f4479`). It confirmed the original-first reference order and unchanged staging/physical-condition instructions; generative adherence remains probabilistic.


### Morning recovery and adults-only stories — 4 November 2026

The 06:45 and 07:00 Madrid preparations exhausted both writer attempts; the 08:00 attempt recorded only `preparation_failed`. With no ready story, the image scheduler correctly retained yesterday's output. A production retry using the frozen original and new adults-only prompt completed in 131 seconds and produced fourteen validated scenes. The historical stderr was discarded, so the upstream cause of the earlier timeouts and the specific 08:00 failure cannot be established retroactively. Extending the budget from five to ten minutes mitigates the narrow former 150-second primary allowance; it is not proof of the upstream cause. Safe attempt diagnostics and distinct preparation-stage errors now make subsequent failures distinguishable.

The live server was restarted with the updated writer and rendering prompts. A fresh current-scene production render succeeded through OpenAI, was saved with story provenance, and was returned by `/api/latest`. Visual inspection found two adult women and a peacock, with no children visible. This is evidence for today's image, not a mechanical guarantee of future image-model compliance. Planning and every story render now explicitly exclude minors, including background figures and reference-image continuity. Build and 665 tests pass; the existing lint command is unavailable because the repository has no ESLint 9 configuration. The existing hourly schedule, original artwork and provider chain remain in use.


### Controlled timeout reproduction — 4 November 2026

Three isolated subscription-writer calls used the same full fourteen-scene input (30,339 prompt bytes, 23,948–23,956 reported input tokens including the attached original), production GPT-6.1 Sol at medium effort, and the production writer. An observing executable added CLI JSON events and retained sanitized event types, timings and numeric usage. The first run inherited the interactive runtime context; the next two used the resident server's allowlisted runtime environment. No live story, rotation, output, public-note or schedule changes were made by these probes.

| Probe | Environment | Validated completion | Former 150-second primary allowance |
|-------|-------------|----------------------|--------------------------------------|
| 1 | interactive | 146.2 seconds | within, with under four seconds to spare |
| 2 | resident server | 218.1 seconds | exceeded by 68.1 seconds |
| 3 | resident server | 166.9 seconds | exceeded by 16.9 seconds |

All three returned valid fourteen-scene stories on the primary model, with no observed transport, rate-limit, capacity or authentication failure. The CLI reached its turn-start event in under two seconds; the remaining time was spent awaiting the model response. The captured startup warning in the server-environment runs concerned the enabled experimental skill-discovery flag. This reproduces a concrete timeout defect: the former deadline would terminate healthy requests before they could return, while the deployed 300-second primary allowance admits these cases. It supports slow but successful generation as a cause of this failure mode; it does not identify the discarded details of every morning failure, particularly the separate generic 08:00 preparation failure.

A regression test replays a healthy 218-second response at 100x clock speed, including deadline accounting: the former shared budget times out, while the current default completes on the primary. Build and all 666 tests pass. Sanitized event receipts, isolated output stories and the probe harness are retained privately under `~/.haystack/story-evaluations/20261104-writer-latency/`; they are not public handoffs. The live writer already uses the verified longer deadline, so this follow-up required no server restart or additional image generation.

### Story variety evaluation (local only)

New writer proposals declare `humanAge` for each cast member: an integer of at
least 18 for a human, or `null` for an animal or other nonhuman. Human identity
text also states the numeric age for rendering. Existing v1 stories without the
field remain readable. This validates declared ages, not the semantic truth of
free text: the story evaluator checks for contradictory ages or human minors.
Animals have no age restriction or quota.

The writer treats recent stories as history to vary rather than examples to
imitate. Its last-14 memory includes bounded cast descriptions and every scene's
action, alongside premise and ending. Age, relationships, cast size, activities
and causal plot are preferences, never daily demographic quotas. Only the human
minors exclusion is a hard content rule. Human protagonists now default to ages
18–49, with older leads occasional. The previous whole-story seeded age-band
suggestion has been removed. Choose supporting characters individually from the
full adult range, without assigning everyone the protagonist's age band.
Intergenerational relationships are welcome without requiring a mix or a default
older-mentor/younger-learner plot. All actual co-protagonists retain their roles
when evaluated. The initial evaluation and its historical casting policy are
recorded in `docs/evaluations/2026-12-01-story-variety.md`.

`npm run evaluate:story-variety` previews an isolated text experiment with zero
model calls. With `-- --execute --out <separate-directory>`, it generates **30
baseline plus 30 revised full stories**, using the same artwork, identity, hours
and representative frozen weather for each pair. The baseline prompt/schema are
pinned to commit `541b827`; override with `--baseline-ref`. Each pair receives
its historical prior-14 context: the baseline gets the original brief summaries,
the revised writer gets enriched memory. This isolates the combined prompt and
memory change; it is not a simulation of a fresh rolling month.

A separate `gpt-6-astra` judge reads the story text with old/new labels and numeric
age metadata removed. Left/right placement is balanced across the 30 pairs. It
classifies all human cast members and human protagonists separately, substantive
activity families and causal plot patterns, then compares freshness and coherence separately. Frozen inputs,
prompts, thresholds, raw stories, judgments and JSON/Markdown reports stay under
the explicit output directory (default `~/.codex/artifacts/haystack-story-variety/
<UTC-date>`). No image provider, preparation service, public-note exporter or
live-vault writer is invoked.

The agreed **batch flags** are:

- Human protagonists: a soft preference for **85–90% aged 18–49**. Flag a share
  below 85% for review; a share above 90% does not require adding older leads.
  Unknown exact ages and known-age coverage are reported separately. Adulthood
  is judged from all story text.
- Full human cast and supporting-cast ages are reported separately. Counts of
  casts spanning both adult age bands are informational, with no age-mix or
  supporting-age quota. Spanning the two bands alone does not establish a
  generational relationship or a substantial age gap.
- Flag a substantive activity family above 20% of stories or on consecutive
  context dates. Bowling, croquet and pétanque share one aiming-games family.
- Flag a causal plot family above one-third of stories. Renamed characters and
  changed props do not establish a new plot.
- Report blinded freshness/coherence wins, losses and ties, plus 95% Wilson
  intervals for decisive votes. A preference is not a calibrated quality score.

No animal, cast-size or relationship quota is measured. Generic `other` labels
are reported but not collapsed into one allegedly repeated activity or plot.
The taxonomy and judge may still misclassify stories; these results are not
independently human-calibrated. They also do not prove image compliance or the
absence of future minors.

Re-run the same `--out` to resume missing work without regenerating completed
stories. `--judge-only` grades completed pairs without generation. `--candidate-only`
generates revised stories for an experiment with separately prepared frozen
baselines; the report stays incomplete until all baseline pairs are present. The prompt, rubric and writer/judge schemas must match the frozen run to
resume it; use a new directory after changing them. A different
`--judge-model` may be selected before any judgments exist; after that, use a
new output directory. Story-generation concurrency defaults to six and can be
set with `--concurrency` (1–8). Keep evaluation artifacts outside the live vault.

### Live activation — 1 December 2026

Activated code `60cb96c` at 11:33 Madrid by restarting only
`com.haystack.server`. The new resident process started with Node 22.22.0, loaded
today's existing story, and reported the scheduler running. The installed server
and hourly plists, environment, 08:00–22:00 image window and 06:45 story preparation
time remain unchanged. No launchd reinstall or schedule change was needed.

Verification:

- Scheduler status, `/kiosk` and the current image endpoint responded correctly;
  the image endpoint returned HTTP 200 with a 4,168,893-byte PNG. A manual scheduler
  trigger confirmed current-hour deduplication and retained render
  `20261201_100044_0181e48d`.
- Both public notes remained current for 1 December, matching the committed story
  and original artwork; the recap remained at scene 11. Today's story JSON and
  canonical-original descriptor were byte-identical before and after activation.
- A real `DailyStoryPreparer` / `CodexStoryWriter` call used today's frozen
  original, current Open-Meteo forecast and 14 recent stories copied into isolated
  state. It prepared **Una mesa para el cuervo**, fourteen scenes with a bear and
  a crow, in 177.4 seconds on the primary writer model. No live story or public note
  was created by this verification.
- One scene from that isolated story rendered through the production-configured
  provider chain using OpenAI `gpt-image-2.6-sunburst` in 39.2 seconds. Its PNG and
  story-provenance sidecar were committed to isolated output storage and resolved
  successfully. Visual inspection found the bear and crow in the artwork and no
  people. The verification image was not published to the live output directory.

The new casting and variety rules are active for **new story preparation**.
Today's committed story continues unchanged; the next scheduled preparation is
**2 December at 06:45 Madrid**, with hourly image generation continuing through the
existing active window. Its first scheduled image is at **08:00 Madrid**. The next
natural morning execution and physical TV presentation were not observed in this
deployment check.

Local receipts, captured prompts, isolated story/image outputs and startup
verification are retained under
`~/.codex/artifacts/haystack-story-variety/2026-12-01-activation/`.
