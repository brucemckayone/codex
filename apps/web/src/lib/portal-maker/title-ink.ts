/**
 * Where a text's letters stand on the page that drew it: a portal's name, or
 * any other of its words.
 *
 * Each page sets a name in its own way: in rows, in pieces, with breaks for a
 * wide window and others for a phone. It may add any space between the letters,
 * and it never adds or drops a letter. So a place in the name is counted in
 * LETTERS, without the spaces, on both sides: what was typed, and what is
 * drawn. That is all that has to agree for a cursor to stand where it should.
 */

/** Space of any kind, and what a page may put in a word to let it break. */
const SPACE = /[\s\u00ad\u200b\u2060\ufeff]/;

interface Letter {
  node: Text;
  at: number;
}

/** Where each letter of a text is in it: in halves of a pair, as the DOM counts. */
const placesIn = (text: string): number[] =>
  text.split('').flatMap((letter, at) => (SPACE.test(letter) ? [] : [at]));
const counted = (text: string) => placesIn(text).length;

/** What it stands in: one element, or several that are read one after another. */
export type Pieces = Element | readonly Element[];
export const listed = (pieces: Pieces): readonly Element[] =>
  Array.isArray(pieces) ? pieces : [pieces as Element];

function lettersOf(pieces: Pieces): Letter[] {
  const letters: Letter[] = [];
  for (const piece of listed(pieces)) {
    const texts = piece.ownerDocument.createTreeWalker(piece, 4 /* text */);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      for (const at of placesIn((node as Text).data))
        letters.push({ node: node as Text, at });
    }
  }
  return letters;
}

/** The box a letter is drawn in, a pair of halves (an emoji) as one. */
function boxOf({ node, at }: Letter): DOMRect | null {
  const range = node.ownerDocument.createRange();
  const code = node.data.charCodeAt(at);
  const from = code >= 0xdc00 && code <= 0xdfff ? at - 1 : at;
  const to = code >= 0xd800 && code <= 0xdbff ? at + 2 : at + 1;
  range.setStart(node, Math.max(0, from));
  range.setEnd(node, Math.min(node.data.length, to));
  const boxes = range.getClientRects();
  return boxes[boxes.length - 1] ?? null;
}

export interface Caret {
  x: number;
  y: number;
  height: number;
  /** The element whose colour the letter there has. */
  ink: Element | null;
}

/** Where the cursor stands at `index` of `typed`. Null while nothing is drawn. */
export function caretAt(
  pieces: Pieces,
  typed: string,
  index: number
): Caret | null {
  const letters = lettersOf(pieces);
  if (!letters.length) return null;
  const before = Math.min(counted(typed.slice(0, index)), letters.length);
  const spaced = index > 0 && SPACE.test(typed[index - 1] ?? '');
  const next = letters[before];
  const last = letters[before - 1];
  // At the start of a word it stands at that word, which may be a row lower.
  if (next && (spaced || !last)) {
    const box = boxOf(next);
    return (
      box && {
        x: box.left,
        y: box.top,
        height: box.height,
        ink: next.node.parentElement,
      }
    );
  }
  const box = last && boxOf(last);
  if (!last || !box) return null;
  // A space at the very end is not drawn, and is felt: the cursor moves on.
  return {
    x: box.right + (spaced ? box.height * 0.22 : 0),
    y: box.top,
    height: box.height,
    ink: last.node.parentElement,
  };
}

/**
 * The letters whose colour the cursor takes. "Where you touch" writes a text
 * twice in one place, in two inks, each cut along the wall's edge: the first
 * is read, and either may be the one that is seen here.
 */
export function inkAt({ x, y, height, ink }: Caret): Element | null {
  const both = ink?.closest('.two');
  const seen = both?.ownerDocument.elementFromPoint(x, y + height / 2);
  const second = seen === both ? both?.lastElementChild : null;
  return second ?? ink;
}

/** The boxes round what is chosen, a box for each row it is on. */
export function chosenIn(
  pieces: Pieces,
  typed: string,
  from: number,
  to: number
): { x: number; y: number; width: number; height: number }[] {
  if (from === to) return [];
  const letters = lettersOf(pieces).slice(
    counted(typed.slice(0, from)),
    counted(typed.slice(0, to))
  );
  const rows: { x: number; y: number; width: number; height: number }[] = [];
  for (const letter of letters) {
    const box = boxOf(letter);
    if (!box) continue;
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - box.top) < box.height / 2 && box.left >= row.x)
      row.width = Math.max(row.width, box.right - row.x);
    else
      rows.push({
        x: box.left,
        y: box.top,
        width: box.width,
        height: box.height,
      });
  }
  return rows;
}

/** The place in `typed` nearest to a point on the screen. */
export function indexNear(
  pieces: Pieces,
  typed: string,
  x: number,
  y: number
): number {
  let nearest = { off: Number.POSITIVE_INFINITY, letter: -1, after: false };
  lettersOf(pieces).forEach((one, letter) => {
    const box = boxOf(one);
    if (!box) return;
    const middle = (box.left + box.right) / 2;
    // The row first, then the letter in it.
    const off =
      Math.max(box.top - y, y - box.bottom, 0) * 1000 + Math.abs(middle - x);
    if (off < nearest.off) nearest = { off, letter, after: x >= middle };
  });
  const at = placesIn(typed)[nearest.letter];
  if (at === undefined) return typed.length;
  const code = typed.charCodeAt(at);
  if (nearest.after) return at + (code >= 0xd800 && code <= 0xdbff ? 2 : 1);
  return code >= 0xdc00 && code <= 0xdfff ? at - 1 : at;
}
