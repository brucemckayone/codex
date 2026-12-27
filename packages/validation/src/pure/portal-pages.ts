/**
 * What each sales page is, for whoever offers one: what it shows of a portal,
 * what it can't do without, and what only it asks. The studio builds its step
 * from this and names no page itself. The words (a page's name, its line, its
 * questions) are the web's messages, keyed by these ids and keys.
 *
 * A page stands here once the app draws it. Whether an answer is ALLOWED is
 * the document's schema, not this.
 */
import type { PortalPageId } from './portal-page';

/** The page of every space that wears no look of its own. */
export const TODAY_PAGE = 'today';

/** What a portal can hold that a page may or may not show. */
export const PORTAL_PAGE_FIELDS = [
  'line',
  'cover',
  'film',
  'forYou',
  'after',
  'needs',
  'guide',
  'guidePicture',
  'voices',
  'faq',
  'stageAbout',
  'stagePicture',
] as const;
export type PortalPageField = (typeof PORTAL_PAGE_FIELDS)[number];

/** Something only one page asks. The answer is `choices[page][key]`; `start` is what it is until somebody answers. */
export type PortalPageQuestion = { readonly key: string } & (
  | {
      readonly kind: 'choice';
      readonly options: readonly string[];
      readonly start: string;
    }
  | { readonly kind: 'switch'; readonly start: boolean }
  | { readonly kind: 'text'; readonly limit: number }
  /** A few lines: at most so many, each at most so long. */
  | { readonly kind: 'lines'; readonly most: number; readonly limit?: number }
  /** Rows of a title and a line. */
  | {
      readonly kind: 'rows';
      readonly most: number;
      readonly limit: { readonly title: number; readonly line: number };
    }
  | { readonly kind: 'picture' }
  | { readonly kind: 'film' }
);

export interface PortalPageCard {
  readonly id: PortalPageId | typeof TODAY_PAGE;
  /** Whether only a space that wears the drawn look may choose it. */
  readonly offered: 'drawn' | 'every';
  readonly shows: readonly PortalPageField[];
  /** It can't be published without these: `page:<field>` in `portalNeeds`. */
  readonly needs: readonly PortalPageField[];
  /** Where it has less room than the document allows: letters, and how many. */
  readonly limits: Partial<
    Record<
      PortalPageField,
      { readonly letters?: number; readonly most?: number }
    >
  >;
  /** A field it stops showing in a portal with more stages than this. */
  readonly upTo?: Partial<Record<PortalPageField, number>>;
  /** How many stages it suits. Advice: it stops nobody. */
  readonly best?: { readonly from: number; readonly to: number };
  readonly questions: readonly PortalPageQuestion[];
}

/** Everything but `needs`: what to have ready reaches no page yet. */
const ALL_BUT_NEEDS = [
  'line',
  'cover',
  'film',
  'forYou',
  'after',
  'guide',
  'guidePicture',
  'voices',
  'faq',
  'stageAbout',
  'stagePicture',
] as const satisfies readonly PortalPageField[];

const drawn = {
  offered: 'drawn',
  shows: ALL_BUT_NEEDS,
  needs: [],
  limits: {},
} as const;

export const PORTAL_PAGES = [
  { id: 'gathering', ...drawn, best: { from: 1, to: 12 }, questions: [] },
  {
    id: 'through',
    ...drawn,
    best: { from: 2, to: 12 },
    questions: [
      {
        key: 'world',
        kind: 'choice',
        options: ['water', 'mist', 'depths', 'night'],
        start: 'water',
      },
    ],
  },
  { id: 'light', ...drawn, best: { from: 1, to: 12 }, questions: [] },
  { id: 'touch', ...drawn, best: { from: 2, to: 12 }, questions: [] },
  { id: 'around', ...drawn, best: { from: 1, to: 12 }, questions: [] },
  {
    id: TODAY_PAGE,
    offered: 'every',
    // Not the guide's picture: today's page does not draw it.
    shows: [
      'line',
      'cover',
      'film',
      'forYou',
      'after',
      'guide',
      'voices',
      'faq',
      'stageAbout',
      'stagePicture',
    ],
    // Past six stages three share a screen: no words about each, and one picture of the three.
    upTo: { stageAbout: 6, stagePicture: 6 },
    needs: [],
    limits: {},
    // Kept in `choices.today`. The limits are those of today's builder.
    questions: [
      { key: 'over', kind: 'text', limit: 60 },
      { key: 'signs', kind: 'lines', most: 6 },
      { key: 'turn', kind: 'switch', start: true },
      { key: 'nowTitle', kind: 'text', limit: 40 },
      { key: 'before', kind: 'lines', most: 6 },
      { key: 'afterTitle', kind: 'text', limit: 40 },
      { key: 'feel', kind: 'switch', start: true },
      { key: 'feels', kind: 'rows', most: 9, limit: { title: 80, line: 160 } },
      { key: 'reelOn', kind: 'switch', start: true },
      { key: 'reel', kind: 'film' },
      { key: 'story', kind: 'text', limit: 1500 },
      { key: 'credentials', kind: 'lines', most: 6, limit: 60 },
      { key: 'priceTitle', kind: 'text', limit: 140 },
      { key: 'priceText', kind: 'text', limit: 400 },
      {
        key: 'world',
        kind: 'choice',
        options: ['mist', 'depths', 'water', 'night'],
        start: '',
      },
      { key: 'lettered', kind: 'switch', start: false },
    ],
  },
] as const satisfies readonly PortalPageCard[];
