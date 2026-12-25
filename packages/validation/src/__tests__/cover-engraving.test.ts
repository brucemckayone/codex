import { describe, expect, it } from 'vitest';
import {
  COVER_ENGRAVING_INKS,
  coverEngravingKeys,
  coverEngravingOfObject,
  coverEngravingWord,
  readCoverEngraving,
} from '../pure/cover-engraving';
import { coverEngravingQuerySchema } from '../schemas/journeys';

const COVER =
  'courses/2c000000-0000-4000-8000-000000000001/cover/1400x933-0a1b2c3d';

describe("a cover's drawings, by name", () => {
  it('each file names the cover and the word it came from', () => {
    const word = coverEngravingWord('ink1', '9f3a2b1c');
    expect(word).toBe('ink1-9f3a2b1c');
    expect(readCoverEngraving(word)).toEqual({ inks: 'ink1' });
    const keys = coverEngravingKeys(COVER, word);
    expect(keys.paper).toBe(`${COVER}/ink1-9f3a2b1c-paper.webp`);
    for (const key of Object.values(keys)) {
      expect(coverEngravingOfObject(key)).toEqual({
        coverImageKey: COVER,
        word,
      });
    }
  });

  it("never takes the cover's own files, or another folder's, for a drawing", () => {
    for (const key of [
      `${COVER}/lg.webp`,
      `${COVER}/ink1-9f3a2b1c.webp`,
      `${COVER}/ink1-9f3a2b1c-night.webp`,
      `${COVER}/ink1-9f3a2b1-paper.webp`,
      `${COVER}/ink1-9f3a2b1c-paper.png`,
      'ink1-9f3a2b1c-paper.webp',
    ]) {
      expect(coverEngravingOfObject(key), key).toBeNull();
    }
  });

  it.each([
    null,
    undefined,
    '',
    'ink1',
    'ink1-',
    '-9f3a2b1c',
    'a/b-9f3a2b1c',
  ])('reads %j as no drawing', (word) => {
    expect(readCoverEngraving(word)).toBeNull();
  });

  it('the inks are a short plain word, so they can go in an address', () => {
    for (const inks of ['ink1', 'a', 'abcdefghijkl'])
      expect(COVER_ENGRAVING_INKS.test(inks), inks).toBe(true);
    for (const inks of ['', '1ink', 'Ink1', 'ink-1', '../x', 'abcdefghijklm'])
      expect(COVER_ENGRAVING_INKS.test(inks), inks).toBe(false);
  });

  it('the upload asks for the org, the inks and the cover they are of', () => {
    const query = {
      organizationId: '3c111111-1111-4111-8111-111111111111',
      inks: 'ink1',
      coverKey: COVER,
    };
    expect(coverEngravingQuerySchema.parse(query)).toEqual(query);
    for (const part of ['organizationId', 'inks', 'coverKey'])
      expect(
        coverEngravingQuerySchema.safeParse({ ...query, [part]: '' }).success,
        part
      ).toBe(false);
  });
});
