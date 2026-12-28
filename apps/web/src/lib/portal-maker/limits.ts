/**
 * How long each of a portal's words may be, in the maker. What the server
 * refuses is much longer (`portalDocSchema`): an old page's words come across
 * whole, whatever their length.
 */
export const LIMIT = {
  title: 80,
  line: 140,
  searchTitle: 60,
  searchLine: 160,
  stage: 60,
  gloss: 90,
  about: 320,
  forYou: 240,
  after: 110,
  needs: 160,
  guideName: 80,
  guideRole: 80,
  guideWords: 280,
  voice: 500,
  voiceBy: 80,
  question: 160,
  answer: 800,
  payName: 60,
  payLine: 140,
  payPoint: 120,
  payNote: 140,
  /** One line in a list that only one page asks for, unless that page says. */
  listed: 160,
};

/** As many as today's builder takes. No page has room for fewer. */
export const ROWS = { after: 6, voices: 9, faq: 12, payPoints: 6 };

/**
 * How many of a thing the server takes (`portalDocSchema`). A path that went
 * past it could never be saved again, so the maker stops there.
 */
export const MOST = { stages: 100, practices: 200 };

/** A longer one that came across is kept as it is, and may only get shorter. */
export const roomFor = (limit: number, words: string): number =>
  Math.max(limit, words.length);
