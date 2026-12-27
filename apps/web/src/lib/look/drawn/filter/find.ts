/** Finding by words in a list this browser already holds. Pure. */

/** Lower case, accents folded: "Morán" is "moran". */
const fold = (text: string): string =>
  text
    .toLocaleLowerCase('en-GB')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '');

export const wordsIn = (text: string): string[] =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Whether every word that was typed begins a word of one of these texts. Nothing typed finds everything. */
export function found(
  typed: readonly string[],
  texts: readonly (string | null | undefined)[]
): boolean {
  if (typed.length === 0) return true;
  const words = texts.flatMap((text) => (text ? wordsIn(text) : []));
  return typed.every((token) => words.some((word) => word.startsWith(token)));
}
