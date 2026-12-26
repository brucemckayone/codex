/**
 * How long each of a portal's words may be, in the maker. What the server
 * refuses is much longer (`portalDocSchema`): an old page's words come across
 * whole, whatever their length.
 */
export const LIMIT = { title: 80, line: 140, searchTitle: 60, searchLine: 160 };

/** A longer one that came across is kept as it is, and may only get shorter. */
export const roomFor = (limit: number, words: string): number =>
  Math.max(limit, words.length);
