# Younger adult protagonists with casts spanning generations — 1 December 2026

The revised prompt produced **29 of 33 human protagonists aged 18–49 (87.9%)**
across 30 new full stories. Of all human characters, **32 of 39 were 18–49
(82.1%)**. Seven stories contained both adult age bands. The separate judge
preferred the revised story for freshness in **27 pairs**, the original baseline
in **two**, with **one tie**. No live service or schedule change was made.

## Change

The whole-story seeded age-band suggestion is removed. Human protagonists default
to 18–49, with older leads occasional. Supporting characters are chosen
individually from the full adult range. Intergenerational peers, colleagues,
rivals, partners and relatives are welcome, without requiring a mix or a default
older-mentor/younger-learner story. Every real co-lead remains a protagonist when
counted. No animal or supporting-cast age quota is imposed.

The 85–90% younger-protagonist range is a soft creative preference. A share below
85% is a review flag, while a share above 90% does not require adding older leads.
Only the exclusion of human minors is a hard content rule.

## Experiment

- Thirty **new** revised stories used the exact 30 saved baseline story files from
  the earlier balanced-casting experiment. All 30 byte hashes were checked before
  generation and again after grading. No baseline story was regenerated.
- The same frozen originals (21 distinct artworks), dates, scene hours,
  representative forecasts and prior-14 histories were reused. This evaluates
  fixed historical contexts, not a fresh rolling month.
- Baseline prompt/schema reference: `541b827054abcf8187c7d3c2867755dcfa0495a4`.
- Revised prompt SHA-256: `1932e2f983ba141fc69918870037bdc9995566a6a0072d274ae931374b0463d5`.
- The existing `gpt-6.1-sol` / `gpt-6-sol` writer chain was used. All 30 revised
  stories completed on the primary without retries or validation failures.
- `gpt-6-astra` graded all 30 pairs in fresh, separate contexts with balanced
  left/right order. Labels and declared-age metadata were hidden. Freshness and
  coherence grading remained age-neutral; the judge did not see the 85–90% target.
- The judge observed all human cast members in addition to protagonists. Counts
  for supporting characters and casts spanning both bands are informational.
  These are fresh role classifications, which can vary from earlier judge runs.

## Results

| Measure | Same baseline stories | New revised stories |
|---|---:|---:|
| Human protagonists18–49 | 23 | 29 |
| Human protagonists50+ | 52 | 4 |
| Unknown exact protagonist ages | 3 | 0 |
| Younger protagonists, among known ages | 30.7% | 87.9% |
| All human characters18–49 /50+ /unknown | 25 / 57 / 3 | 32 / 7 / 0 |
| Supporting humans18–49 /50+ /unknown | 2 / 5 / 0 | 3 / 3 / 0 |
| Stories spanning both adult age bands | 14 | 7 |
| Bowling/croquet/pétanque activity family | 13/30 | 0/30 |
| Activity families above20% | 9 | 2 |
| Adjacent-date activity-family repeats | 60 | 7 |
| Plot families above one-third | 0 | 0 |
| Stories judged coherent | 30/30 | 30/30 |
| Stories with detected human minors | 0 | 0 |

Freshness: **27 revised wins /2 baseline wins /1 tie**. The revised win rate in
29 decisive judgments is 93.1%, with a nominal 95% Wilson interval of roughly
78.0%–98.1%. This interval describes sample votes, not judge accuracy.

Coherence: **2 revised wins /0 baseline wins /28 ties**. There were no detected
age discrepancies or omitted declared human characters. Full-cast observations
were present for all 30 pairs. The remaining activity frequency flags are
searching (8/30) and swimming (7/30); seven adjacent-date activity repeats remain.
No story was rejected to force these soft preferences.

## Examples of casts spanning ages

- **Una habitación sobre el agua**: a 30-year-old underwater explorer, a
  43-year-old hotel owner and a 62-year-old mechanic/pilot. All three are counted
  as protagonists.
- **La villana quiere el balcón**: a 29-year-old director works with a 26-year-old
  actor and a 54-year-old stunt performer who wants a romantic scene. The older
  colleague is counted as a co-lead.
- **El sillón llega por la tarde**: a 28-year-old bartender and a 56-year-old
  furniture carrier; the latter is classified as supporting.

These demonstrate permitted relationships across ages without assigning an age
band to an entire story or demoting older co-leads for the metric. A span across
the two bands alone does not establish a substantial age gap; the examples above
provide actual ages and roles. No minimum intergenerational count is required.

## Evidence and limits

The full local report links all 30 readable pairs and retains raw stories,
originals, input manifest, prompts, threshold/schema snapshots, judgments and
baseline reuse receipts under
`~/.codex/artifacts/haystack-story-variety/2026-12-01-younger-leads/`.

The model judge is not independently human-calibrated. The contexts are the same
ones used in previous evaluations, with no held-out generalization estimate.
Activities classified as `other` are reported but not collapsed into a single
repeated family. No rendered images were generated or graded, and no guarantee
of future story or image compliance is established.

Verification: build, standalone evaluator typecheck and all **695 tests** pass.
Code review identified two age-observation gaps; regression tests now check both
protagonist/full-cast observations and flag omitted declared supporting humans.
The CLI also freezes its judge schema. Lint remains unavailable because the
repository lacks an ESLint9configuration. No live restart, configuration edit,
schedule change, live-vault write or public-note export was performed.
