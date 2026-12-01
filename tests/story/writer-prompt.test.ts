import { describe, expect, it } from 'vitest';
import { buildWriterPrompt } from '../../src/story/writer-prompt.js';

const input = {
  identity: { id: 'casting-0', date: '2026-12-01', timezone: 'Europe/Madrid', artworkHash: 'a'.repeat(64), createdAt: '2026-12-01T05:00:00Z' },
  hours: [9], forecast: [], recentStories: [],
};
describe('protagonist-first adult casting', () => {
  it('prefers younger adult protagonists while keeping supporting ages independent and mixed ages optional', () => {
    const prompt = buildWriterPrompt(input);
    expect(prompt).toContain('Default human protagonists to ages 18–49');
    expect(prompt).toContain('Choose each supporting character independently');
    expect(prompt).toContain('Intergenerational friends, colleagues, rivals, partners and relatives');
    expect(prompt).toContain('do not require an older mentor and younger learner');
    expect(prompt).toContain('without a required age mix');
    expect(prompt).not.toContain("Today's optional human-lead age suggestion");
    expect(prompt).toContain('Every human character must be unambiguously an adult (18 or older)');
  });
  it('does not alternate casting instructions by identity or invert the historical cast age range', () => {
    const instructions = (prompt: string) => prompt.split('INPUT DATA (JSON):\n')[0];
    const expected = instructions(buildWriterPrompt(input));
    for (let i = 0; i < 50; i++) {
      for (const age of [28, 68]) {
        expect(instructions(buildWriterPrompt({ ...input, identity: { ...input.identity, id: `casting-${i}` }, recentStories: [{
          date: '2026-11-30', title: 'Un día', premise: 'Una visita.', ending: 'Se despiden.',
          cast: [{ identity: `Persona adulta de ${age} años.`, humanAge: age }], actions: ['Pasea.'],
        }] }))).toBe(expected);
      }
    }
  });
});
