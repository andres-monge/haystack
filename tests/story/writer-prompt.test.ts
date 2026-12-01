import { describe, expect, it } from 'vitest';
import { buildWriterPrompt } from '../../src/story/writer-prompt.js';

describe('daily casting suggestion', () => {
  it('is stable for one story identity and allows both age bands independently of recent cast ages', () => {
    const suggestions = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const input = {
        identity: { id: `casting-${i}`, date: '2026-12-01', timezone: 'Europe/Madrid', artworkHash: 'a'.repeat(64), createdAt: '2026-12-01T05:00:00Z' },
        hours: [9], forecast: [], recentStories: [],
      };
      const prompt = buildWriterPrompt(input);
      expect(buildWriterPrompt(input)).toBe(prompt);
      const suggestion = prompt.match(/Today's optional human-lead age suggestion: (18–49|50\+)/)?.[1];
      expect(suggestion).toBeDefined();
      const hints = [28, 68].map(age => buildWriterPrompt({ ...input, recentStories: [{
        date: '2026-11-30', title: 'Un día', premise: 'Una visita.', ending: 'Se despiden.',
        cast: [{ identity: `Persona adulta de ${age} años.`, humanAge: age }], actions: ['Pasea.'],
      }] }).match(/Today's optional human-lead age suggestion: (18–49|50\+)/)?.[1]);
      expect(hints).toEqual([suggestion, suggestion]);
      suggestions.add(suggestion!);
    }
    expect([...suggestions].sort()).toEqual(['18–49', '50+']);
  });
});
