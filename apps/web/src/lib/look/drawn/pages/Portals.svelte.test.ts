/**
 * Portals in the drawn look, in every state its three reads can be in: held
 * back, failed, none and some; with one portal and with many. What goes where
 * is tested where it is decided (`../portals/choose.test.ts`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
import type { JourneyCardView } from '$lib/page-builder';
import type { PortalsPageData } from '$lib/portals/page';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const at = vi.hoisted(() => ({
  url: new URL('http://of-blood-and-bones.lvh.me:3000/portals'),
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return at.url;
    },
    state: {},
  },
}));
const goto = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('$app/navigation', () => ({
  goto,
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
}));
/** This browser's own rows of what they played. */
const rows = vi.hoisted(() => ({ data: [] as object[] }));
vi.mock('$lib/collections', () => ({
  progressCollection: {},
  useLiveQuery: () => rows,
}));
const player = vi.hoisted(() => ({ piece: null as { id: string } | null }));
vi.mock('$lib/components/player/global-player.svelte', () => ({
  hasPlayerHost: () => false,
  player,
}));

import { barTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
import type { Mine } from '../portals/choose';
import Portals from './Portals.svelte';

const NOBODY: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};
const FAILED = { ok: false as const };
const ok = <T>(value: T) => ({ ok: true as const, value });

const portal = (
  pageId: string,
  more: Partial<JourneyCardView> = {}
): JourneyCardView => ({
  pageId,
  slug: pageId,
  title: `Portal ${pageId}`,
  kicker: null,
  tagline: `What ${pageId} is for`,
  courseId: `course-${pageId}`,
  courseSlug: pageId,
  priceCents: 4900,
  stageCount: 2,
  stageNames: ['Arriving', 'Leaving'],
  practiceCount: 2,
  featured: false,
  coverImageUrl: `http://cdn.test/${pageId}/md.webp`,
  ...more,
});
const some = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => portal(`p${from + i}`));

function mine(pageId: string, more: Partial<Mine> = {}): Mine {
  const practice = (n: number, state: 'done' | 'next') => ({
    n,
    contentId: `${pageId}-${n + 1}`,
    slug: null,
    title: `Practice ${n + 1} of ${pageId}`,
    contentType: 'audio' as const,
    seconds: 600,
    state,
  });
  return {
    ...portal(pageId),
    completedPractices: 1,
    totalPractices: 2,
    percent: 50,
    status: 'in-progress',
    enrolledAt: '2026-12-01T00:00:00.000Z',
    lastActivityAt: '2026-12-20T00:00:00.000Z',
    completedAt: null,
    path: {
      done: 1,
      total: 2,
      minutesLeft: 10,
      next: {
        contentId: `${pageId}-2`,
        slug: null,
        title: `Practice 2 of ${pageId}`,
        contentType: 'audio',
        durationSeconds: 600,
        thumbnailUrl: null,
        stageNumeral: 'I',
        stageName: 'Arriving',
        stageGloss: null,
      },
      stages: [
        {
          id: `${pageId}-s`,
          numeral: 'I',
          name: 'Arriving',
          gloss: null,
          done: 1,
          total: 2,
          state: 'now',
          dots: ['done', 'next'],
          practices: [practice(0, 'done'), practice(1, 'next')],
        },
      ],
    },
    ...more,
  };
}
/** Every practice of it done. */
function over(pageId: string): Mine {
  const card = mine(pageId, { status: 'completed', completedPractices: 2 });
  if (card.path) card.path = { ...card.path, done: 2, next: null };
  return card;
}

interface Reads {
  portals?: PortalsPageData['portals'];
  atCap?: boolean;
  yours?: ForYouRead<Mine[]> | Promise<never>;
  access?: ForYouRead<ForYouAccess> | Promise<never>;
}

let component: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  at.url = new URL('http://of-blood-and-bones.lvh.me:3000/portals');
  player.piece = null;
  rows.data = [];
  goto.mockClear();
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

async function settled() {
  for (let i = 0; i < 12; i++) {
    await new Promise((done) => setTimeout(done, 0));
    flushSync();
  }
}
async function draw({
  portals = ok([]),
  atCap = false,
  yours = ok([]),
  access = ok(NOBODY),
}: Reads) {
  component = mount(Portals, {
    target: document.body,
    props: {
      data: {
        portals,
        atCap,
        yours: Promise.resolve(yours),
        access: Promise.resolve(access),
      },
    },
  });
  await settled();
}

const clean = (words: string | null | undefined) =>
  words?.replace(/\s+/g, ' ').trim() ?? '';
const text = () => clean(document.body.textContent);
const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];
const said = (selector: string) =>
  all(selector).map((e) => clean(e.textContent));
const hrefs = (selector: string) =>
  all(selector).map((e) => e.getAttribute('href') ?? '');

describe('Portals, drawn', () => {
  it('stands whole while nothing is in yet', async () => {
    const never = new Promise<never>(() => {});
    await draw({ portals: ok(some(3)), yours: never, access: never });
    expect(said('h1')).toEqual(['Portals']);
    expect(text()).toContain(m.drawn_portals_say());
    expect(all('.dr-wait .ps-box')).toHaveLength(1);
    expect(all('.dr-wait .px--big')).toHaveLength(2);
    // Nothing is claimed of what is not in.
    expect(all('a.px, .pp-none, .dr-quiet')).toHaveLength(0);
  });

  it('has theirs first, under the sign for it, then the ones to go into', async () => {
    await draw({ portals: ok(some(4)), yours: ok([mine('p1')]) });
    expect(said('.pp h2')).toEqual([
      m.for_you_portal_title(),
      `${m.drawn_portals_to_next()} 3`,
    ]);
    expect(all('.pp-mine h2 svg')).toHaveLength(1);
    expect(all('.ps-b')).toHaveLength(1);
    expect(all('[role=tablist]')).toHaveLength(0);
    // Each of the others has a place of its own, one on each side in turn.
    expect(said('a.px h3')).toEqual(['Portal p0', 'Portal p2', 'Portal p3']);
    expect(all('a.px--big').map((a) => a.dataset.side)).toEqual([
      'l',
      'r',
      'l',
    ]);
    expect(said('.px__n b')).toEqual(Array(3).fill('£49 to keep.'));
    // Its stages follow each other in one line on a phone, and stay apart.
    expect(said('.px__s')[0]).toBe('Arriving. Leaving.');
    expect(hrefs('a.px')[0]).toContain('/journeys/p0');
  });

  it('says what is left of a practice they have begun, on the band and in its stage', async () => {
    rows.data = [
      {
        contentId: 'p1-2',
        positionSeconds: 300,
        durationSeconds: 600,
        completed: false,
        updatedAt: '2026-12-25T09:00:00.000Z',
      },
    ];
    await draw({ portals: ok(some(2)), yours: ok([mine('p1')]) });
    expect(said('.ps-w .ps-n')).toContain('Recording, 5 min left');
    all('.ps-sb')[0].click();
    flushSync();
    expect(said('.ps-o small')).toEqual([
      'Recording, 10 min. Done',
      'Recording, 5 min left. Next',
    ]);
  });

  it('has a slider for more than one of theirs, and its arrows', async () => {
    await draw({
      portals: ok(some(3)),
      yours: ok([mine('p0'), mine('p1'), mine('p2')]),
    });
    expect(said('.pp h2')).toEqual([`${m.for_you_portals_title()} 3`]);
    expect(said('[role=tab] b')).toEqual([
      'Portal p0',
      'Portal p1',
      'Portal p2',
    ]);
    const [before, after] = all('.row__b button');
    expect(before?.getAttribute('aria-disabled')).toBe('true');
    expect(after?.getAttribute('aria-disabled')).toBe('false');
    expect(text()).toContain(m.drawn_portals_all_yours());
  });

  it('puts the finished ones under the slider, each with the way back in', async () => {
    await draw({ portals: ok(some(3)), yours: ok([mine('p0'), over('p1')]) });
    expect(all('.ps-b')).toHaveLength(1);
    expect(said('.pp-and')).toEqual([m.for_you_portal_finished()]);
    expect(said('.pp-i h4')).toEqual(['Portal p1']);
    expect(said('.pp-my')).toEqual([
      `${m.drawn_yours()}${m.for_you_portal_finished()}`,
    ]);
    expect(said('.pp-go')).toEqual([`${m.drawn_portal_back_in()}, Portal p1`]);
    expect(hrefs('.pp-go')[0]).toContain('/dashboard');
  });

  it('knows a finished one is finished, whether its path was read or not', async () => {
    await draw({
      portals: ok(some(2)),
      yours: ok([mine('p0'), { ...over('p1'), path: null }]),
    });
    expect(said('.pp-my')[0]).toContain(m.for_you_portal_finished());
    expect(said('.pp-go')).toEqual([`${m.drawn_portal_back_in()}, Portal p1`]);
    // One ring, as its stages are not known: never none.
    expect(all('.pp-i .pr-ring')).toHaveLength(1);
  });

  it('keeps one that has closed, says so, and leads to the way back in', async () => {
    await draw({
      portals: ok([portal('p0', { includedInTierIds: ['t'] })]),
      yours: ok([
        mine('p0', {
          open: false,
          path: null,
          disputeHold: null,
          includedInTierIds: ['t'],
        }),
      ]),
    });
    const band = clean(all('.ps-b')[0]?.textContent);
    expect(band).toContain('1 of 2 practices');
    expect(band).toContain(m.drawn_portals_closed());
    expect(band).toContain('With membership, or £49 to keep.');
    expect(said('.ps-b .dr-btn')).toEqual([
      `${m.drawn_portals_back()}, Portal p0`,
    ]);
    for (const href of hrefs('.ps-b a'))
      expect(href).not.toContain('dashboard');
    expect(text()).not.toContain(m.drawn_portals_all_yours_one());
  });

  it.each([
    ['one', 1],
    ['more than one', 2],
  ])('asks nothing of somebody whose payment is being looked into, with %s', async (_, n) => {
    const held = {
      // One that is held is closed, whatever else is said of it.
      open: true,
      disputeHold: 'purchase_dispute' as const,
      includedInTierIds: ['t'],
    };
    await draw({
      portals: ok(some(n)),
      yours: ok(some(n).map((p) => mine(p.pageId, held))),
    });
    expect(said('.ps-b')[0]).toContain(`1 of 2 practices ${m.drawn_held()}`);
    expect(said('[role=tab] span span')).toEqual(
      n > 1 ? Array(n).fill(m.drawn_held()) : []
    );
    // No price, no plan, and no way to either: not one link or button on it.
    expect(all('.ps-b :is(a, button)')).toHaveLength(0);
    expect(text()).not.toMatch(/£|membership|get back in/i);
    expect(barTools()?.go).toBeNull();
  });

  it('says it is closed, and offers nothing, where nobody said why', async () => {
    await draw({
      portals: ok(some(1)),
      yours: ok([mine('p0', { open: false, path: null })]),
    });
    expect(said('.ps-b')[0]).toContain(m.drawn_portals_closed());
    expect(all('.ps-b :is(a, button)')).toHaveLength(0);
    expect(text()).not.toMatch(/£|membership|get back in/i);
  });

  it('is as quiet about one that is held in the lines, when it is searched for', async () => {
    at.url.searchParams.set('q', 'p0');
    await draw({
      portals: ok(some(9)),
      yours: ok([mine('p0', { disputeHold: 'subscription_dispute' })]),
    });
    expect(said('.pp-i .pp-nx')).toEqual([m.drawn_held()]);
    expect(all('.pp-i :is(a, button)')).toHaveLength(0);
    expect(text()).not.toContain('£');
  });

  it('claims nothing of one whose path was not read', async () => {
    await draw({
      portals: ok(some(1)),
      yours: ok([mine('p0', { path: null })]),
    });
    expect(text()).not.toContain(m.drawn_portals_closed());
    expect(said('.ps-b .dr-btn')).toEqual([
      `${m.drawn_portal_open()}, Portal p0`,
    ]);
    expect(hrefs('.ps-b .dr-btn')[0]).toContain('/dashboard');
  });

  it('says what is bought and never opened is theirs, before the rest', async () => {
    await draw({
      portals: ok(some(3)),
      access: ok({ ...NOBODY, bought: ['course-p2'] }),
    });
    expect(said('a.px h3')[0]).toBe('Portal p2');
    expect(said('.px__n b')[0]).toBe(
      `${m.drawn_yours()} ${m.drawn_portals_begin()}`
    );
    expect(said('.pp h2')).toEqual([`${m.drawn_portals_to()} 3`]);
  });

  it('gives three of many a large place, and the rest a few at a time', async () => {
    await draw({ portals: ok(some(20)) });
    expect(all('a.px--big')).toHaveLength(3);
    expect(all('.pp-g2 > li')).toHaveLength(6);
    all('.fl-m button')[0]?.click();
    await settled();
    expect(all('.pp-g2 > li')).toHaveLength(12);
  });

  it('gives no number it does not know: there may be more than were read', async () => {
    await draw({ portals: ok(some(4)), atCap: true });
    expect(said('.pp h2')).toEqual([m.drawn_portals_to()]);
  });
});

describe('Portals, drawn: a read that failed is not an empty one', () => {
  it('the space’s portals: theirs still stand', async () => {
    await draw({ portals: FAILED, yours: ok([mine('p0')]) });
    expect(all('.ps-b')).toHaveLength(1);
    expect(said('.dr-quiet')).toEqual([
      `${m.drawn_gates_failed()} ${m.drawn_try_again()}`,
    ]);
    expect(text()).not.toContain(m.drawn_portals_all_yours_one());
    expect(all('.pp-none')).toHaveLength(0);
  });

  it('theirs: all are shown, and nobody is asked to begin one', async () => {
    await draw({
      portals: ok(some(2)),
      yours: FAILED,
      access: ok({ ...NOBODY, team: true }),
    });
    expect(said('.dr-quiet')[0]).toContain(m.for_you_portals_failed());
    expect(said('.pp h2')).toEqual([`${m.portals_page_all()} 2`]);
    expect(text()).not.toContain(m.drawn_gate_open());
    expect(text()).not.toContain(m.drawn_portals_begin());
  });

  it('theirs, for somebody who is no member: one may be held, so no price is said', async () => {
    at.url.searchParams.set('who', 'keep');
    await draw({ portals: ok(some(9)), yours: FAILED });
    expect(all('a.px')).toHaveLength(9);
    expect(text()).not.toMatch(/£|membership/i);
    expect(all('[data-who] a, .fl-w')).toHaveLength(0);
  });

  it('theirs, in a space that shows none: not "no portals yet"', async () => {
    await draw({ yours: FAILED });
    expect(all('.pp-none')).toHaveLength(0);
    expect(said('.dr-quiet')).toHaveLength(1);
  });

  it('what opens each one: it says so once, and guesses no price', async () => {
    at.url.searchParams.set('who', 'keep');
    await draw({ portals: ok(some(9)), access: FAILED });
    expect(said('.dr-quiet')).toEqual([
      `${m.drawn_portals_access_failed()} ${m.drawn_try_again()}`,
    ]);
    expect(text()).not.toContain('£49');
    // Who can open it cannot be asked: no choice of it, and none is on.
    expect(all('[data-who] a, .fl-w')).toHaveLength(0);
    expect(all('a.px')).toHaveLength(9);
  });

  it('says there are none only when both were read and are empty', async () => {
    await draw({});
    expect(said('.pp-none h2')).toEqual([m.drawn_portals_none()]);
    expect(hrefs('.pp-none a')).toEqual(['/explore']);
    expect(all('.dr-quiet')).toHaveLength(0);
  });
});

describe('Portals, drawn: from eight on it can be asked', () => {
  const NINE: Reads = {
    portals: ok([
      ...some(7),
      portal('plan', {
        priceCents: null,
        includedInTierIds: ['plan-1'],
        title: 'Tending the Grief',
      }),
      portal('p8'),
    ]),
    yours: ok([mine('p0')]),
  };

  it('has no field with seven', async () => {
    await draw({ portals: ok(some(7)) });
    expect(all('input, [data-who]')).toHaveLength(0);
  });

  it('has who can open it, each with its number, and none is no way anywhere', async () => {
    await draw(NINE);
    expect(said('[data-who] .fl__c')).toEqual([
      'All 9',
      'Open to you 1',
      'To keep 7',
      'With membership 1',
    ]);
    expect(hrefs('[data-who] a')).toEqual([
      '/portals',
      '/portals?who=open',
      '/portals?who=keep',
      '/portals?who=member',
    ]);
  });

  it('shows what is chosen in the address, with a way to take it off', async () => {
    at.url.searchParams.set('who', 'open');
    await draw(NINE);
    expect(said('.pp-i h3')).toEqual(['Portal p0']);
    expect(all('a.px, .ps-b')).toHaveLength(0);
    expect(said('.fl-w a')[0]).toContain(m.drawn_portals_who_open());
    expect(hrefs('.fl-w a')).toEqual(['/portals']);
    expect(said('[aria-live]')[0]).toBe(m.portals_page_results_one());
  });

  it('finds as it is typed, and says when there is none', async () => {
    await draw(NINE);
    const field = all('input')[0] as HTMLInputElement;
    const type = async (words: string) => {
      field.value = words;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      await settled();
    };
    await type('grief');
    expect(said('a.px h3')).toEqual(['Tending the Grief']);
    await type('zzz');
    expect(text()).toContain(m.drawn_portals_nothing());
    expect(all('.pp-none')).toHaveLength(0);
  });
});

describe('Portals, drawn: the bar at the foot', () => {
  it('has the page’s two parts and one tap to the next practice', async () => {
    await draw({ portals: ok(some(3)), yours: ok([mine('p0')]) });
    const tools = barTools();
    expect(tools?.jumps.map((jump) => [jump.label, jump.count])).toEqual([
      [m.for_you_portal_title(), 1],
      [m.drawn_portals_to_next(), 2],
    ]);
    for (const jump of tools?.jumps ?? [])
      expect(document.getElementById(jump.target)).not.toBeNull();
    expect(tools?.go?.label).toBe('Next: Practice 2 of p0');
    expect(tools?.searchLabel).toBe(m.frame_search_portals());
  });

  it('offers no next while something of that portal plays', async () => {
    player.piece = { id: 'p0-1' };
    await draw({ portals: ok(some(1)), yours: ok([mine('p0')]) });
    expect(barTools()?.go).toBeNull();
  });
});
