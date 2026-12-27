/**
 * The seeded covers' engravings: a word every reader of one accepts, and its
 * two files where that word says they are. No store and no network.
 */
import { describe, expect, it, vi } from 'vitest';
import { coverEngravingOfObject } from '../../../../validation/src/pure/cover-engraving';
import { type CopyObject, engraveSeededCover } from '../cover-engraving';

const COVER = 'user-1/media-thumbnails/portal-bone-deep';

describe('engraveSeededCover', () => {
  it('puts two files in the cover’s folder, both named by the word it answers', () => {
    const copy = vi.fn<CopyObject>();
    const word = engraveSeededCover(copy, COVER, 'bone-deep');
    expect(copy).toHaveBeenCalledTimes(1);
    const [from, to] = copy.mock.calls[0] ?? [];
    expect(from).toBe(`${COVER}/md.webp`);
    expect(to).toHaveLength(2);
    expect(new Set(to).size).toBe(2);
    for (const key of to ?? []) {
      expect(coverEngravingOfObject(key)).toEqual({
        coverImageKey: COVER,
        word,
      });
    }
  });

  it('gives a portal the same word again, and another portal another', () => {
    const word = (slug: string) => engraveSeededCover(() => {}, COVER, slug);
    expect(word('bone-deep')).toBe(word('bone-deep'));
    expect(word('bone-deep')).not.toBe(word('the-long-descent'));
  });

  it('answers no word for files that were not put', () => {
    const failing = () => {
      throw new Error('no store');
    };
    expect(() => engraveSeededCover(failing, COVER, 'bone-deep')).toThrow();
  });
});
