import { describe, expect, it } from 'vitest';
import { summarizeVariety, compareJudgments, PAIR_JUDGMENT_SCHEMA, type StoryProfile, type PairJudgment } from '../../src/evaluation/story-variety.js';

const profile = (age: number | null = 28): StoryProfile => ({
  humanProtagonists: age === null ? [] : [{ id: 'lead', age }], minors: 'absent',
  activities: ['exploring'], plot: 'discovery', coherent: true, evidence: 'A lead explores.',
});
describe('story variety batch flags', () => {
  it('does not report an adults-only pass without any judged stories', () => {
    expect(summarizeVariety([]).adultsOnly).toBe('uncertain');
  });
  it('uses human protagonists only, splits at 50, and does not set animal quotas', () => {
    const result = summarizeVariety([
      { date: '2026-01-01', profile: profile(18) },
      { date: '2026-01-02', profile: profile(49) },
      { date: '2026-01-03', profile: profile(50) },
      { date: '2026-01-04', profile: profile(90) },
      { date: '2026-01-05', profile: profile(null) },
    ]);
    expect(result.ageCounts).toEqual({ '18–49': 2, '50+': 2, unknown: 0 });
    expect(result.flags.some(f => f.metric === 'young_lead_preference')).toBe(true);
    expect(result.youngLeadShare).toBe(.5);
    expect(result.preferredYoungLeadRange).toEqual([.85, .9]);
    expect(result.adultsOnly).toBe('pass');
  });
  it('flags a low younger-lead share, strict activity/plot exceedances, and consecutive repeats separately', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
      profile: { ...profile(i < 23 ? 28 : 62), activities: i < 6 ? ['aiming_games'] as StoryProfile['activities'] : [], plot: i < 10 ? 'rivalry' as const : 'other' as const },
    }));
    const at = summarizeVariety(rows);
    expect(at.flags.some(f => f.metric === 'young_lead_preference')).toBe(true);
    expect(at.flags.some(f => f.metric === 'activity_frequency')).toBe(false);
    expect(at.flags.some(f => f.metric === 'consecutive_activity')).toBe(true);
    expect(at.flags.some(f => f.metric === 'plot_frequency' && f.value === 'rivalry')).toBe(false);
    rows[6].profile.activities = ['aiming_games'];
    rows[10].profile.plot = 'rivalry';
    const over = summarizeVariety(rows);
    expect(over.flags.some(f => f.metric === 'activity_frequency' && f.value === 'aiming_games')).toBe(true);
    expect(over.flags.some(f => f.metric === 'plot_frequency' && f.value === 'rivalry')).toBe(true);
  });
  it('treats 85–90% as a soft younger-lead preference without requiring older protagonists', () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      date: `2026-01-${String(i + 1).padStart(2, '0')}`,
      profile: profile(i < 17 ? 28 : 62),
    }));
    const at = summarizeVariety(rows);
    expect(at.youngLeadShare).toBe(.85);
    expect(at.flags.some(f => f.metric === 'young_lead_preference')).toBe(false);
    const youngOnly = summarizeVariety(rows.map(r => ({ ...r, profile: profile(28) })));
    expect(youngOnly.youngLeadShare).toBe(1);
    expect(youngOnly.flags.some(f => f.metric === 'young_lead_preference')).toBe(false);
    expect(youngOnly.flags.some(f => f.metric === 'age_balance')).toBe(false);
    expect(summarizeVariety([{ date: '2026-01-01', profile: profile(null) }]).youngLeadShare).toBeNull();
  });
  it('reports the whole human cast and supporting ages separately without requiring a mix', () => {
    const mixed = { ...profile(), humanCast: [{ id: 'lead', age: 28 }, { id: 'friend', age: 68 }, { id: 'colleague', age: null }] };
    const result = summarizeVariety([
      { date: '2026-01-01', profile: mixed },
      { date: '2026-01-02', profile: { ...profile(), humanCast: [{ id: 'lead', age: 28 }] } },
      { date: '2026-01-03', profile: { ...profile(null), humanCast: [] } },
      { date: '2026-01-04', profile: profile(62) },
    ]);
    expect(result.ageCounts).toEqual({ '18–49': 2, '50+': 1, unknown: 0 });
    expect(result.humanCastAgeCounts).toEqual({ '18–49': 2, '50+': 1, unknown: 1 });
    expect(result.supportingAgeCounts).toEqual({ '18–49': 0, '50+': 1, unknown: 1 });
    expect(result.classifiedCastStories).toBe(3);
    expect(result.mixedAdultAgeCastStories).toBe(1);
    expect(result.flags.some(f => /support|mixed|intergenerational/.test(f.metric))).toBe(false);
    expect(PAIR_JUDGMENT_SCHEMA.properties.left.required).toContain('humanCast');
  });
  it('finds supporting minors in classified human casts, and reports unknown protagonist age coverage', () => {
    const r = summarizeVariety([{ date: '2026-01-01', profile: {
      ...profile(), humanProtagonists: [{ id: 'lead', age: null }],
      humanCast: [{ id: 'lead', age: null }, { id: 'background', age: 17 }],
    } }]);
    expect(r.knownProtagonistAgeShare).toBe(0);
    expect(r.youngLeadShare).toBeNull();
    expect(r.adultsOnly).toBe('fail');
  });
  it('keeps adult uncertainty separate from a pass and does not mistake a gap for consecutive days', () => {
    const r = summarizeVariety([
      { date: '2026-01-01', profile: { ...profile(), minors: 'uncertain', humanProtagonists: [{ id: 'lead', age: null }] } },
      { date: '2026-01-03', profile: profile(17) },
    ]);
    expect(r.adultsOnly).toBe('fail');
    expect(r.ageCounts.unknown).toBe(1);
    expect(r.flags.some(f => f.metric === 'consecutive_activity')).toBe(false);
    expect(summarizeVariety([{ date: '2026-01-01', profile: { ...profile(), minors: 'uncertain' } }]).adultsOnly).toBe('uncertain');
  });
  it('does not confuse an explicitly adult lead without an exact age with uncertain adulthood', () => {
    const result = summarizeVariety([{ date: '2026-01-01', profile: {
      ...profile(), humanProtagonists: [{ id: 'lead', age: null }], minors: 'absent',
    } }]);
    expect(result.ageCounts.unknown).toBe(1);
    expect(result.adultsOnly).toBe('pass');
  });
  it('unblinds comparisons, excludes ties from decisive votes, and reports uncertainty', () => {
    const judgment: PairJudgment = { left: profile(), right: profile(60), freshness: 'left', coherence: 'tie', evidence: 'Distinct action.' };
    const r = compareJudgments([
      { candidateSide: 'left', judgment }, { candidateSide: 'right', judgment },
      { candidateSide: 'left', judgment: { ...judgment, freshness: 'tie' } },
    ]);
    expect(r.freshness).toMatchObject({ candidateWins: 1, baselineWins: 1, ties: 1, decisive: 2 });
    expect(r.coherence).toMatchObject({ candidateWins: 0, baselineWins: 0, ties: 3, decisive: 0 });
    expect(r.coherence.candidateWinRate).toBeNull();
  });
});

it('reports declared human ages that disagree with visible identity text without tracking animal ages', async () => {
  const { checkDeclaredAges } = await import('../../src/evaluation/story-variety.js');
  const cast = [
    { id: 'mismatch', identity: 'Mujer adulta de 24 años.', humanAge: 60 },
    { id: 'same', identity: 'Hombre adulto de 50 años.', humanAge: 50 },
    { id: 'unknown', identity: 'Persona adulta.', humanAge: 28 },
    { id: 'animal', identity: 'Gato de dos años.', humanAge: null },
    { id: 'null_human', identity: 'Persona adulta de 30 años.', humanAge: null },
  ];
  expect(checkDeclaredAges(cast, { ...profile(), humanProtagonists: [{ id: 'null_human', age: 30 }] })).toEqual([
    { id: 'mismatch', declared: 60, textAge: 24, issue: 'mismatch' },
    { id: 'unknown', declared: 28, textAge: null, issue: 'unknown' },
    { id: 'null_human', declared: null, textAge: 30, issue: 'human_marked_nonhuman' },
  ]);
});

it('also reports a blind text-age disagreement when identity and declared age match', async () => {
  const { checkDeclaredAges } = await import('../../src/evaluation/story-variety.js');
  expect(checkDeclaredAges([{ id: 'lead', identity: 'Persona adulta de 24 años.', humanAge: 24 }],
    { ...profile(), humanProtagonists: [{ id: 'lead', age: 60 }] })).toEqual([
    { id: 'lead', declared: 24, textAge: 60, issue: 'mismatch' },
  ]);
});


it('checks declared ages against the full classified human cast including supporting roles', async () => {
  const { checkDeclaredAges } = await import('../../src/evaluation/story-variety.js');
  const cast = [{ id: 'friend', identity: 'Persona adulta de 68 años.', humanAge: 68 }];
  const full = { ...profile(), humanCast: [{ id: 'lead', age: 28 }, { id: 'friend', age: 55 }] };
  expect(checkDeclaredAges(cast, full)).toEqual([
    { id: 'friend', declared: 68, textAge: 55, issue: 'mismatch' },
  ]);
});

it('checks protagonist ages even when a full-cast observation also exists', async () => {
  const { checkDeclaredAges } = await import('../../src/evaluation/story-variety.js');
  expect(checkDeclaredAges([{ id: 'lead', identity: 'Persona adulta de 60 años.', humanAge: 60 }],
    { ...profile(), humanCast: [{ id: 'lead', age: 60 }], humanProtagonists: [{ id: 'lead', age: 24 }] })).toEqual([
    { id: 'lead', declared: 60, textAge: 24, issue: 'mismatch' },
  ]);
});

it('reports declared supporting humans omitted from the full-cast observation', async () => {
  const { checkDeclaredAges } = await import('../../src/evaluation/story-variety.js');
  expect(checkDeclaredAges([
    { id: 'lead', identity: 'Persona adulta de 24 años.', humanAge: 24 },
    { id: 'parent', identity: 'Persona adulta de 68 años.', humanAge: 68 },
  ], { ...profile(), humanCast: [{ id: 'lead', age: 24 }], humanProtagonists: [{ id: 'lead', age: 24 }] })).toEqual([
    { id: 'parent', declared: 68, textAge: 68, issue: 'unclassified_human' },
  ]);
});
