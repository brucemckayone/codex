/**
 * The words that only New and Search draw, apart from the catalogue: a line
 * for each piece, and the names of each portal's practices. The same for
 * everyone.
 *
 * APART because of their weight. On every piece the frame would carry them to
 * each arrival, for two places: a line is about 130 letters, so some 4 kB for
 * 25 pieces and 34 kB for 200.
 */
export interface OrgWords {
  /** A piece's first sentence, by its id: none for a piece with no description. */
  lines: Record<string, string>;
  /**
   * A portal's practices by name, in the order of its path, by the portal's
   * page id. The names of its stages are on the catalogue's portal
   * (`stageNames`).
   */
  portals: Record<string, string[]>;
}

/** A read of them. `words` is null when they are the ones the asker holds. */
export interface OrgWordsRead {
  /** What they were read under, to ask with next time. Null: ask for them whole. */
  tag: string | null;
  words: OrgWords | null;
}

/** The most letters in a line. */
export const LINE_LETTERS = 140;
