/**
 * Every kind of piece against every kind of person, each answer written by
 * hand. Two tests read it: `gate.test.ts` asks the gate, and
 * `ContentDetailView.gate.svelte.test.ts` asks the page. The page was asked
 * first, as it was before there was a gate, so this is what it said then.
 */
import type { GatedPiece, GateFacts, PiecePlans } from '../gate';

const PRICE = { priceCents: 900, isPurchasable: true };
const READING = { contentType: 'written', mediaItem: null };
const IN_BASIC = { isTierGated: true, includedInTierIds: ['basic'] };
const IN_NONE = { isTierGated: true, includedInTierIds: [] };

export const PIECES: Record<string, Partial<GatedPiece>> = {
  'free film': {},
  'free film, not ready': { mediaItem: null },
  'free reading': READING,
  'priced film': PRICE,
  'priced reading': { ...PRICE, ...READING },
  'priced film, not for sale': { priceCents: 900 },
  'plan film': IN_BASIC,
  'plan film, priced': { ...PRICE, ...IN_BASIC },
  'plan reading': { ...READING, ...IN_BASIC },
  'film in no plan': IN_NONE,
  'film in no plan, priced': { ...PRICE, ...IN_NONE },
  'followers film': { isFollowerGated: true },
  'followers film, priced': { ...PRICE, isFollowerGated: true },
  'team film': { isTeamOnly: true },
  'team film, priced': { ...PRICE, isTeamOnly: true },
  'portal film': { courseOnly: true },
  'portal film, priced': { ...PRICE, courseOnly: true },
};

export interface Person {
  facts: Partial<
    Omit<GateFacts, 'content' | 'paywall' | 'requiresSubscription'>
  >;
  hasSubscription?: boolean;
}

/** All of them signed in and told no, unless it says otherwise. */
export const PEOPLE: Record<string, Person> = {
  stranger: { facts: { isAuthenticated: false } },
  'let in': { facts: { isAuthenticated: false, hasAccess: true } },
  member: { facts: {} },
  'other plan': { facts: {}, hasSubscription: true },
  'its plan': {
    facts: { subscriptionCoversContent: true },
    hasSubscription: true,
  },
  unpaid: { facts: { revocationReason: 'payment_failed' } },
  refunded: { facts: { revocationReason: 'refund' } },
  'off sale': { facts: { withdrawnHeld: { by: 'purchase', until: null } } },
};

/**
 * `let in` is a stranger whom the server lets in, which it does only for what
 * is free (`-`: never happens). `its plan` is somebody whose plan has the
 * piece and who was told no all the same. `off sale` is somebody who bought
 * it before it was taken off sale, and was told no later. `plan+buy`: a plan
 * opens it, and so does buying it. To `unpaid` and `refunded` the gate says
 * `lost`, and what is written here is what lies under that.
 */
const GRID = `
                          | stranger   | let in | member     | other plan | its plan   | unpaid     | refunded   | off sale
free film                 | signIn     | signIn | locked     | locked     | locked     | locked     | locked     | locked
free film, not ready      | signIn     | open   | locked     | locked     | locked     | locked     | locked     | locked
free reading              | signIn     | open   | locked     | locked     | locked     | locked     | locked     | locked
priced film               | buy        | -      | buy        | buy        | buy        | buy        | buy        | locked
priced reading            | buy        | -      | buy        | buy        | buy        | buy        | buy        | locked
priced film, not for sale | locked     | -      | locked     | locked     | locked     | locked     | locked     | locked
plan film                 | plan       | -      | plan       | plan       | locked     | plan       | plan       | plan
plan film, priced         | plan+buy   | -      | plan+buy   | plan+buy   | locked     | plan+buy   | plan+buy   | plan
plan reading              | plan       | -      | plan       | plan       | locked     | plan       | plan       | plan
film in no plan           | closed     | -      | closed     | closed     | closed     | closed     | closed     | closed
film in no plan, priced   | buy        | -      | buy        | buy        | buy        | buy        | buy        | closed
followers film            | followers  | -      | followers  | followers  | followers  | followers  | followers  | followers
followers film, priced    | followers  | -      | followers  | followers  | followers  | followers  | followers  | followers
team film                 | team       | -      | team       | team       | team       | team       | team       | team
team film, priced         | team       | -      | team       | team       | team       | team       | team       | team
portal film               | portalOnly | -      | portalOnly | portalOnly | portalOnly | portalOnly | portalOnly | portalOnly
portal film, priced       | portalOnly | -      | portalOnly | portalOnly | portalOnly | portalOnly | portalOnly | portalOnly
`;

/** Whatever the piece is. */
export const WHATEVER: Record<string, { person: Person; said: string }> = {
  'purchase disputed': {
    person: { facts: { revocationReason: 'purchase_dispute' } },
    said: 'paused',
  },
  'plan disputed': {
    person: { facts: { revocationReason: 'subscription_dispute' } },
    said: 'paused',
  },
  unanswered: {
    person: { facts: { accessCheckFailed: true } },
    said: 'checkFailed',
  },
  'let in, signed in': { person: { facts: { hasAccess: true } }, said: 'open' },
};

/**
 * Where today's page says something else, on purpose left as it is there.
 * - A free reading is open to a stranger, and beside it the page still asks
 *   them to sign in to watch. So it does for a film with nothing to play.
 * - A piece that opens only in its portal, with no price, has no note there:
 *   a stranger is asked to sign in, which would not open it, and somebody
 *   signed in is told only that it is locked.
 * - Somebody who lost a piece is told so in the player, and offered under it
 *   what anybody else is. The page reads `under` for that.
 */
const TODAY: Record<string, Record<string, string>> = {
  'free film, not ready': { 'let in': 'signIn' },
  'free reading': { 'let in': 'signIn' },
  'portal film': {
    stranger: 'signIn',
    member: 'locked',
    'other plan': 'locked',
    'its plan': 'locked',
    unpaid: 'locked',
    refunded: 'locked',
    'off sale': 'locked',
  },
};

export interface Row {
  piece: string;
  who: string;
  person: Person;
  /** What the gate says. */
  said: string;
  /** To somebody who lost it: what it says under that. */
  under: string | null;
  /** What today's page shows. */
  today: string;
}

const [head, ...lines] = GRID.trim()
  .split('\n')
  .map((line) => line.split('|').map((cell) => cell.trim()));
// `trim` took the first line's empty cell with it.
const columns = head.filter(Boolean);

export const ROWS: Row[] = [
  ...lines.flatMap(([piece, ...cells]) =>
    cells.map((cell, i) => {
      const who = columns[i];
      const person = PEOPLE[who];
      const lost = !!person.facts.revocationReason;
      return {
        piece,
        who,
        person,
        said: lost ? 'lost' : cell,
        under: lost ? cell : null,
        today: TODAY[piece]?.[who] ?? cell,
      };
    })
  ),
  ...Object.keys(PIECES).flatMap((piece) =>
    Object.entries(WHATEVER).map(([who, { person, said }]) => ({
      piece,
      who,
      person,
      said,
      under: null,
      today: said,
    }))
  ),
].filter(({ said }) => said !== '-');

/** The space's plans. Whoever has one is on Other, which has none of these. */
export const PLANS: PiecePlans = {
  tiers: [
    { id: 'basic', name: 'Basic', priceMonthly: 500 },
    { id: 'other', name: 'Other', priceMonthly: 300 },
  ],
  status: 'ready',
  currentPlan: { id: 'other', name: 'Other' },
  currentPeriodEnd: '2027-01-20T00:00:00.000Z',
};
