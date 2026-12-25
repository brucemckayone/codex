/**
 * A seeded cover with its engraving, as the studio leaves one: the word on the
 * portal's row, and the word's two files in the cover's own folder.
 *
 * The seed has no pen, so both files are the photograph. What they are for is
 * the rest: that a page can draw them, and that a page's data is weighed with
 * them in it (`front.pageDataKb`).
 */
import { createHash } from 'node:crypto';
import {
  coverEngravingKeys,
  coverEngravingWord,
} from '../../../validation/src/pure/cover-engraving';

/** Copies one stored object to each of these keys. */
export type CopyObject = (from: string, to: string[]) => void;

/**
 * Put a cover's two files in the store, and answer the word that names them.
 * The same portal has the same word each time, so a second run leaves no more
 * files than the first.
 */
export function engraveSeededCover(
  copy: CopyObject,
  coverImageKey: string,
  portalSlug: string
): string {
  const nonce = createHash('sha256').update(portalSlug).digest('hex');
  const word = coverEngravingWord('ink1', nonce.slice(0, 8));
  copy(
    `${coverImageKey}/md.webp`,
    Object.values(coverEngravingKeys(coverImageKey, word))
  );
  return word;
}
