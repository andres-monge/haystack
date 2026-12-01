# Story variety evaluation — 1 December 2026

The revised planner improved freshness in a blinded comparison of 30 baseline
and 30 revised full stories. It reduced measured activity repetition and used
both adult age bands. Several activity flags remain; this is an improvement,
not a claim that every variety preference passes. The live service was not
restarted or reconfigured, and no images or public notes were generated.

## Implementation

New human cast members declare an integer age of at least 18 and repeat that
age in their Spanish identity text. Nonhumans use `humanAge: null`, with no
animal age restriction or quota. Existing saved stories remain readable.
A stable, optional age-band suggestion derived from story identity gives each
day a creative starting point. It neither rejects other ages nor requires humans.
Recent-14 memory now includes bounded cast descriptions and every scene action,
so the writer can vary underlying activities and causal plots, not just titles.

An initial pilot exposed overcorrection: all 22 human protagonists in its first
12 judged pairs were under 50. That version always preferred the less-used
historical age band. The final version replaces that pressure with the independent
suggestion. These final results come from a fresh set of 30 revised stories;
the exact baseline outputs were reused after checking matching frozen inputs
and output hashes. No judge rubric or threshold was tuned after seeing results.

## Experiment

- 30 paired contexts dated 2 November–1 December 2026, using 21 distinct original artworks.
- Both arms received the same artwork, identity, hours and frozen representative
  weather. Weather is not a reconstruction of historical observations.
- Baseline prompt/schema: commit `541b827054abcf8187c7d3c2867755dcfa0495a4`.
- Revised prompt SHA-256: `03af77dd91d85d390ccbcb51d0ab8a32091a4e11ef98f1be4d20f2762546eec7`.
- Both arms used the production `gpt-6.1-sol` / `gpt-6-sol` writer chain.
  One baseline used the existing timeout fallback.
- Independent judge: `gpt-6-astra`, medium effort, separate contexts, balanced
  left/right order. Labels and declared-age metadata were hidden; ages remained
  visible in ordinary story descriptions. The initially attempted `gpt-6.2-astra`
  judge was unavailable through the ChatGPT-backed CLI and produced no grades.
- One revised attempt failed existing identity-field validation and was retried
  with the same frozen case and prompt. The failure was retained; its original
  invalid raw response was not retained by the first runner version. Future
  attempts retain raw responses and attempt logs. No quality-based retry occurred.

## Results

| Measure | Baseline | Revised |
|---|---:|---:|
| Human protagonists aged 18–49 | 23 | 24 |
| Human protagonists aged 50+ | 54 | 15 |
| Unknown exact protagonist ages | 3 | 0 |
| Bowling/croquet/pétanque activity family | 13/30 | 0/30 |
| Activity families above 20% | 9 | 5 |
| Adjacent-date activity-family repeats | 63 | 11 |
| Plot families above one-third | 0 | 0 |
| Stories judged coherent | 30/30 | 30/30 |
| Stories with detected human minors | 0 | 0 |

Freshness: **28 revised wins, 1 baseline win, 1 tie**. The revised win rate among
29 decisive judgments is 96.6%, with a nominal 95% Wilson interval of roughly
82.8%–99.4%. This interval describes sample votes, not judge accuracy.

Coherence: **29 ties, 1 baseline win, 0 revised wins**. Both sets were individually
judged coherent throughout. No declared-age discrepancies or unknown revised
protagonist ages were found. Among known ages, the baseline split was about
30% aged 18–49 / 70% aged 50+; the revised split was about 62% / 38%. Both meet
the agreed 75% ceiling; the revised mix addresses the observed older-cast skew.

Remaining frequency flags: animal care 9/30, searching 8/30, exploring 8/30,
physical challenges 7/30 and feasting 7/30. Eleven adjacent-date activity-family
repeats remain. These are batch review flags, not grounds for rejecting a daily
story. No animal-led, animal-age, cast-size or relationship quota was measured.

## Evidence and limits

The full local report, 60 readable stories, source images, frozen input manifest,
prompts, thresholds, schemas, raw judge outputs and receipts are retained under
`~/.codex/artifacts/haystack-story-variety/2026-12-01-balanced-casting/`.
The report links each pair and includes the judge's reasoning. Initial pilot
artifacts remain separately under `2026-12-01/` and are marked superseded.

This evaluates fixed historical contexts, not a fresh rolling month in which
generated stories become subsequent history. The same contexts were used for
the pilot and final comparison; there is no held-out generalization estimate.
Activities classified as `other` are reported but not collapsed into one repeated
family. Model classification can be wrong and is not independently human-calibrated.
No rendered-image compliance or future absence of minors is established.

Verification: build, standalone evaluator typecheck and all **688 tests** pass.
The CLI integration test verifies resume, schema freezing and unchanged source
files with temporary fixtures. Code review findings on schema freezing,
declared-age consistency and empty batches were fixed. Lint remains unavailable
because the repository lacks an ESLint 9 configuration.
