import { describe, expect, it } from 'vitest';
import { validateStory, validateWriterStory } from '../../src/story/schema.js';
import { hours, story } from './fixtures.js';
const hash = 'a'.repeat(64);
const expected = { date: '2026-10-10', artworkHash: hash, hours, timezone: 'Europe/Madrid' };
describe('daily story schema', () => {
  it('accepts complete identity and exact active slots', () => expect(validateStory(story(hash), expected)).toEqual(story(hash)));
  it.each([
    { date: '2026-10-09' }, { artworkHash: 'b'.repeat(64) }, { scenes: story(hash).scenes.slice(1) },
    { scenes: [story(hash).scenes[0], story(hash).scenes[0], story(hash).scenes[2]] },
    { scenes: [{ ...story(hash).scenes[0], presentCast: ['unknown'] }, ...story(hash).scenes.slice(1)] },
    { extra: 'not in schema' }, { trailer: 'Primera frase. Segunda frase.' },
    { trailer: 'Primera frase. Segunda frase sin punto final' },
    { scenes: [...story(hash).scenes].reverse() },
  ])('rejects incompatible or malformed story %j', change => expect(() => validateStory({ ...story(hash), ...change }, expected)).toThrow());
});


describe('writer adult ages', () => {
  const proposal = () => ({ ...story(hash), cast: [
    { id: 'ana', identity: 'Ana, mujer adulta de 24 años.', humanAge: 24 },
    { id: 'fox', identity: 'Un zorro joven.', humanAge: null },
  ] });
  it('preserves explicit human age and allows young animals without an age', () => {
    expect(validateStory(proposal(), expected)).toEqual(proposal());
    expect(validateWriterStory(proposal(), expected)).toEqual(proposal());
  });
  it('loads legacy stored cast without changing it but requires ages for new proposals', () => {
    expect(validateStory(story(hash), expected)).toEqual(story(hash));
    expect(() => validateWriterStory(story(hash), expected)).toThrow(/humanAge/);
  });
  it.each([17, 0, -1, 23.5, '24', undefined])('rejects invalid declared human age %s', humanAge => {
    const s = proposal();
    const input = { ...s, cast: [{ ...s.cast[0], humanAge }] };
    expect(() => validateStory(input, expected)).toThrow(/humanAge/);
  });
});
