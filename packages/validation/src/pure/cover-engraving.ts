/**
 * A portal's cover drawn as an engraving, for a paper ground and a dark one.
 * The creator's browser draws both; the server checks and keeps them in the
 * cover's own folder, and the row keeps one word that names the pair
 * (`courses.cover_engraving`): how it was drawn, and a nonce.
 *
 * The nonce is what lets every file be cached for a year: drawing a cover
 * again makes new names, and a name that was dropped never comes back.
 */
import { MAX_IMAGE_SIZE_BYTES } from './image';

/** Both drawings' exact size, in pixels. */
export const COVER_ENGRAVING_SIZE = [960, 640] as const;

/** The grounds a cover is drawn for. Both are kept, or neither. */
export const COVER_ENGRAVING_GROUNDS = ['paper', 'dark'] as const;
export type CoverEngravingGround = (typeof COVER_ENGRAVING_GROUNDS)[number];

/** The most one drawing may weigh as it is sent: a browser may send a PNG. */
export const COVER_ENGRAVING_MAX_UPLOAD_BYTES = MAX_IMAGE_SIZE_BYTES;

/**
 * The most one may weigh as it is kept and served. Pictures are kept without
 * loss, so what a drawing weighs is how many inks and strengths it uses: at
 * four and six they come to about 150 to 350 KB, and undrawn down to 600 to
 * 900 KB. Every portal's card carries one, so the limit is on the served file.
 */
export const COVER_ENGRAVING_MAX_STORED_BYTES = 600 * 1024;

/** How a pair was drawn, as the studio names it: `ink1`. */
export const COVER_ENGRAVING_INKS = /^[a-z][a-z0-9]{0,11}$/;

const WORD = /^([a-z][a-z0-9]{0,11})-[0-9a-f]{8}$/;
const COVER_FILE = /^(.+)\/(?:sm|md|lg|xl)\.webp$/;
const OBJECT = /^(.+)\/([a-z][a-z0-9]{0,11}-[0-9a-f]{8})-(?:paper|dark)\.webp$/;

/** The word for one new pair; `nonce` is 8 lowercase hex characters. */
export function coverEngravingWord(inks: string, nonce: string): string {
  return `${inks}-${nonce}`;
}

/** How the pair a stored word names was drawn, or null for any other text. */
export function readCoverEngraving(
  word: string | null | undefined
): { inks: string } | null {
  const inks = word ? WORD.exec(word)?.[1] : undefined;
  return inks ? { inks } : null;
}

/** Where a pair's two files are. */
export function coverEngravingKeys(
  coverImageKey: string,
  word: string
): Record<CoverEngravingGround, string> {
  return {
    paper: `${coverImageKey}/${word}-paper.webp`,
    dark: `${coverImageKey}/${word}-dark.webp`,
  };
}

/** The cover and the word a drawing's own key names, or null for any other. */
export function coverEngravingOfObject(
  r2Key: string
): { coverImageKey: string; word: string } | null {
  const match = OBJECT.exec(r2Key);
  return match?.[1] && match[2]
    ? { coverImageKey: match[1], word: match[2] }
    : null;
}

/** A pair's two addresses, and how it was drawn. */
type CoverEngravingPair = Record<CoverEngravingGround, string> & {
  inks: string;
};

/**
 * The pair a word names, found from the cover it was drawn of: `coverUrl` is
 * the address of any of the cover's own files. So a page that has the cover
 * needs the word alone, some 20 bytes, and not two more addresses. Null for a
 * cover's address of another shape, and for what is no word.
 */
export function coverEngravingAt(
  coverUrl: string | null | undefined,
  word: string | null | undefined
): CoverEngravingPair | null {
  const folder = coverUrl ? COVER_FILE.exec(coverUrl)?.[1] : undefined;
  const drawn = readCoverEngraving(word);
  if (!folder || !drawn || !word) return null;
  return { ...coverEngravingKeys(folder, word), inks: drawn.inks };
}

/**
 * The word to send in place of a pair's addresses. Null unless
 * {@link coverEngravingAt} leads from it back to these same two.
 */
export function coverEngravingWordFor(
  coverUrl: string | null | undefined,
  pair: Record<CoverEngravingGround, string> | null | undefined
): string | null {
  const word = pair && coverEngravingOfObject(pair.paper)?.word;
  if (!word) return null;
  const back = coverEngravingAt(coverUrl, word);
  return back?.paper === pair.paper && back.dark === pair.dark ? word : null;
}
