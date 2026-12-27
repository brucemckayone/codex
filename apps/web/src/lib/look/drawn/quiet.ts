/**
 * Pictures that are never first in a row and never shown large: a stranger's
 * face, or a bare body (the owner's rule, 2026-12-23). The app has nothing
 * that marks a picture so; these are MARROW's own five, by their address,
 * until a creator can say it for themselves.
 */
const QUIET: ReadonlySet<string> = new Set([
  'tooth-talismans',
  'skin-talismans',
  'eco-somatic-experiencing',
  'held',
  'limpia-energy-cleansing',
]);

export const isQuiet = (piece: { slug?: string | null }): boolean =>
  !!piece.slug && QUIET.has(piece.slug);

/** The same list with those last, each group in its own order. */
export function quietLast<T extends { slug?: string | null }>(
  pieces: readonly T[]
): T[] {
  return [
    ...pieces.filter((piece) => !isQuiet(piece)),
    ...pieces.filter(isQuiet),
  ];
}
