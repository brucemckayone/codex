/**
 * "WITH MEMBERSHIP" IS A PROMISE ABOUT MONEY, so it has one rule wherever a
 * portal is named: it is said of a portal that a plan includes, and of no
 * other. A portal can be out before anybody can have it: no price, in no plan.
 * It was called "With membership" for having no price, on every page but its
 * own, and a membership does not open it.
 *
 * Each place that says how a portal is had is asked here, in both looks.
 */
import { describe, expect, it } from 'vitest';
import { journeyViewEntry } from '$lib/components/journeys/journey-entry-card';
import { portalOf } from '$lib/front/front-data';
import { offerCounts, priceOf } from '$lib/front/front-model';
import { portalsOf } from '$lib/look/drawn/pages/front';
import { whoOpens } from '$lib/look/drawn/portals/choose';
import { howPortal } from '$lib/look/drawn/say';
import type { JourneyCardView } from '$lib/page-builder';
import { portalRows } from '$lib/piece/piece-page';
import { portalStateOf, takeCounts } from '$lib/portals/page';
import { type SearchHit, tagOf, whoOfHit } from '$lib/search/screen';
import { HOLDS_NOTHING, pickWords, portalCardWords } from './takes';
import type { ForYouPick } from './types';

const row = (over: Partial<JourneyCardView> = {}) =>
  ({
    pageId: 'page-1',
    courseId: 'course-1',
    slug: 'bone-deep',
    title: 'Bone Deep',
    kicker: null,
    tagline: null,
    coverImageUrl: null,
    world: null,
    lettered: false,
    featured: false,
    stageCount: 3,
    practiceCount: 12,
    priceCents: null,
    includedInTierIds: [],
    categorySlugs: [],
    ...over,
  }) as unknown as JourneyCardView;

/** What a list that did not say its plans sends: not "in none". */
const unsaid = () => {
  const { includedInTierIds: _plans, ...rest } = row();
  return rest as JourneyCardView;
};

const visitor = { ok: true, value: HOLDS_NOTHING } as const;
const member = {
  ok: true,
  value: { ...HOLDS_NOTHING, tierId: 'plan-1', following: true },
} as const;
const NONE: ReadonlySet<string> = new Set();
const noneOfTheirs = { ok: true, value: [] } as const;

/** Every place that says how a portal is had: its words for this person. */
const PLACES: Record<
  string,
  (portal: JourneyCardView, access: typeof visitor | typeof member) => unknown
> = {
  "a card, in today's look": (portal, access) => {
    const words = portalCardWords(portal, access, noneOfTheirs);
    return words.membershipLabel ?? words.priceCents ?? words.accessLabel;
  },
  'a card with no words of its own': (portal) => {
    const card = journeyViewEntry(portal, '/journeys/bone-deep');
    return card.priceCents ?? card.membershipLabel;
  },
  "For you's pick": (portal, access) => {
    const words = pickWords(
      { kind: 'portal', portal } as unknown as ForYouPick,
      access,
      noneOfTheirs
    );
    return words?.cta ?? words?.line;
  },
  'the drawn cards': (portal, access) => howPortal(portal, access, NONE).words,
  "a piece's page, Part of": (portal, access) =>
    portalRows(
      [
        {
          id: portal.courseId,
          title: portal.title,
          slug: portal.slug,
          priceCents: portal.priceCents,
          includedInTierIds: portal.includedInTierIds,
          stage: null,
          position: null,
          total: null,
        } as never,
      ],
      [],
      access.value
    )[0]?.takes,
  'a search row': (portal, access) =>
    tagOf(
      { kind: 'portal', portal } as unknown as SearchHit,
      {
        access,
        library: NONE,
        yours: NONE,
      } as never
    )?.text,
  "today's front page": (portal) =>
    priceOf(portalOf({ ...portal, onPlan: planOf(portal) }), true),
  'the drawn front page': (portal) =>
    portalsOf([{ ...portal, onPlan: planOf(portal) }], true).flag?.say.replace(
      /^.*practices\. ?/,
      ''
    ),
};
/** As the server says it to the front page: only where it is so. */
const planOf = (portal: JourneyCardView) =>
  portal.includedInTierIds?.length > 0 || undefined;

const IN_A_PLAN = row({ includedInTierIds: ['plan-2'] });

describe.each(Object.entries(PLACES))('%s', (_place, says) => {
  it('says so of a portal a plan includes', () => {
    expect(says(IN_A_PLAN, visitor)).toMatch(/member/i);
  });

  it.each([
    ['no price and in no plan', row],
    ['no price, and its plans were not said', unsaid],
  ])('says nothing of one with %s', (_what, portal) => {
    expect(says(portal(), visitor) || null).toBeNull();
    expect(says(portal(), member) || null).toBeNull();
  });

  it('says the price of one that has a price', () => {
    expect(String(says(row({ priceCents: 3000 }), visitor))).toMatch(/30/);
  });
});

describe('the filters and the counts', () => {
  it.each([
    ['no price and in no plan', row],
    ['no price, and its plans were not said', unsaid],
  ])('one with %s is under none of them', (_what, portal) => {
    const hit = { kind: 'portal', portal: portal() } as unknown as SearchHit;
    const scope = { access: visitor, library: NONE, yours: NONE } as never;
    expect(whoOfHit(hit, scope)).toBeNull();
    expect(whoOpens(portal(), HOLDS_NOTHING)).toBeNull();
    expect(portalStateOf(portal(), HOLDS_NOTHING)).toBe('shut');
    expect(takeCounts([portal()], HOLDS_NOTHING)).toEqual({
      open: 0,
      owned: 0,
      member: 0,
      buy: 0,
      shut: 1,
    });
  });

  it("the front page counts a plan's portals, not those without a price", () => {
    const portals = [
      portalOf({ ...IN_A_PLAN, onPlan: true }),
      portalOf(row()),
      portalOf(row({ priceCents: 3000 })),
    ];
    const nothing = { joinCount: 0, cheapestCents: null };
    expect(offerCounts(nothing, portals, {} as never).memberPortals).toBe(1);
  });

  it('to the team it is open, as every portal is', () => {
    const team = { ...HOLDS_NOTHING, team: true };
    expect(portalStateOf(row(), team)).toBe('open');
  });
});
