import { describe, expect, it } from 'vitest';
import { summarizeVariety, compareJudgments, type StoryProfile, type PairJudgment } from '../../src/evaluation/story-variety.js';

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
    expect(result.flags.some(f => f.metric === 'age_balance')).toBe(false);
    expect(result.adultsOnly).toBe('pass');
  });
  it('flags strict exceedances at 75%, 20%, and one-third; flags consecutive repeats separately', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
      profile: { ...profile(i < 23 ? 28 : 62), activities: i < 6 ? ['aiming_games'] as StoryProfile['activities'] : [], plot: i < 10 ? 'rivalry' as const : 'other' as const },
    }));
    const at = summarizeVariety(rows);
    expect(at.flags.some(f => f.metric === 'age_balance')).toBe(true);
    expect(at.flags.some(f => f.metric === 'activity_frequency')).toBe(false);
    expect(at.flags.some(f => f.metric === 'consecutive_activity')).toBe(true);
    expect(at.flags.some(f => f.metric === 'plot_frequency' && f.value === 'rivalry')).toBe(false);
    rows[6].profile.activities = ['aiming_games'];
    rows[10].profile.plot = 'rivalry';
    const over = summarizeVariety(rows);
    expect(over.flags.some(f => f.metric === 'activity_frequency' && f.value === 'aiming_games')).toBe(true);
    expect(over.flags.some(f => f.metric === 'plot_frequency' && f.value === 'rivalry')).toBe(true);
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
