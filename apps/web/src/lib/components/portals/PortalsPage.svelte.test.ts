/**
 * The Portals page (Codex-4mxee.10.4; prototype H `view=portal`): its heading
 * and count line, the chips (only those with any), a chip's rows and their
 * clearing, All portals beside More portals, the failed read, and the bar's
 * one tap to the next practice.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import type {
  ForYouAccess,
  ForYouPortal,
  ForYouRead,
} from '$lib/for-you/types';
import type { JourneyCardView } from '$lib/page-builder';
import type { PortalsPageData } from '$lib/portals/page';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL('http://studio-alpha.lvh.me:3000/portals');
    },
    state: {},
  },
}));

import { barToolsHold } from '$lib/components/layout/ActionBar/action-bar';
import { barTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
import PortalsPage from './PortalsPage.svelte';

let component: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

const portal = (
  pageId: string,
  over: Partial<JourneyCardView> = {}
): JourneyCardView =>
  ({
    pageId,
    slug: pageId,
    title: `Portal ${pageId}`,
    kicker: null,
    tagline: null,
    courseId: `c-${pageId}`,
    courseSlug: `c-${pageId}`,
    priceCents: null,
    stageCount: 2,
    practiceCount: 4,
    featured: false,
    coverImageUrl: null,
    includedInTierIds: [],
    ...over,
  }) as JourneyCardView;

const follower: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};

const THREE = [
  portal('a', { priceCents: 4900 }),
  portal('b', { priceCents: 2900 }),
  portal('c', { includedInTierIds: ['plan-1'] }),
];

function data(
  over: {
    portals?: PortalsPageData['portals'];
    yours?: ForYouRead<ForYouPortal[]>;
    access?: ForYouRead<ForYouAccess>;
  } = {}
): PortalsPageData {
  const portals = over.portals ?? { ok: true, value: THREE };
  return {
    portals,
    atCap: false,
    yours: Promise.resolve(over.yours ?? { ok: true, value: [] }),
    access: Promise.resolve(over.access ?? { ok: true, value: follower }),
  };
}

async function settled() {
  await Promise.resolve();
  await Promise.resolve();
  flushSync();
}

const text = (selector: string) =>
  [...document.querySelectorAll(selector)].map((el) => el.textContent?.trim());

describe('the Portals page', () => {
  test('its heading, and for someone not a member how many are open to them', async () => {
    component = mount(PortalsPage, {
      target: document.body,
      props: { data: data() },
    });
    flushSync();
    expect(document.querySelector('h1')?.textContent).toBe('Portals');
    // Before what opens them is read: only how many.
    expect(document.querySelector('.portals__line')?.textContent).toBe(
      '3 portals.'
    );
    await settled();
    expect(document.querySelector('.portals__line')?.textContent).toBe(
      '3 portals, 0 open to you.'
    );
  });

  test('a bought portal plays (counted open to you) but is under no chip, as H', async () => {
    component = mount(PortalsPage, {
      target: document.body,
      props: {
        data: data({
          access: { ok: true, value: { ...follower, bought: ['c-a'] } },
        }),
      },
    });
    await settled();
    expect(document.querySelector('.portals__line')?.textContent).toBe(
      '3 portals, 1 open to you.'
    );
    expect(text('.portals__chip')).toEqual(['For members', 'To buy']);
  });

  test('a member is not told how many are open', async () => {
    component = mount(PortalsPage, {
      target: document.body,
      props: {
        data: data({
          access: { ok: true, value: { ...follower, tierId: 't1' } },
        }),
      },
    });
    await settled();
    expect(document.querySelector('.portals__line')?.textContent).toBe(
      '3 portals.'
    );
  });

  test('a chip only when it holds any; on, its portals as rows; cleared, the grid again', async () => {
    component = mount(PortalsPage, {
      target: document.body,
      props: { data: data() },
    });
    await settled();
    expect(text('.portals__chip')).toEqual(['For members', 'To buy']);
    expect(text('.portals__part h2')).toEqual(['All portals']);
    expect(document.querySelectorAll('.portals__grid > li')).toHaveLength(3);

    const buy = [
      ...document.querySelectorAll<HTMLButtonElement>('.portals__chip'),
    ].find((chip) => chip.dataset.take === 'buy');
    buy?.click();
    flushSync();
    expect(buy?.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('.portals__count')?.textContent?.trim()).toBe(
      '2 results in Portals'
    );
    expect(document.querySelectorAll('.portals__rows > li')).toHaveLength(2);
    expect(document.querySelector('.portals__grid')).toBeNull();

    document.querySelector<HTMLButtonElement>('.portals__clear')?.click();
    flushSync();
    expect(document.querySelectorAll('.portals__grid > li')).toHaveLength(3);
  });

  test('a failed read says so, and draws no grid', () => {
    component = mount(PortalsPage, {
      target: document.body,
      props: { data: data({ portals: { ok: false } }) },
    });
    flushSync();
    expect(document.querySelector('.portals__quiet')?.textContent).toBe(
      'The portals did not load. Refresh the page to try again.'
    );
    expect(document.querySelector('.portals__line')).toBeNull();
    expect(document.querySelector('.portals__grid')).toBeNull();
  });

  // Codex-3p1wp: not read is not "none are yours". One of these may be theirs,
  // so nobody is told what it costs, or asked to buy it.
  test.each([
    ['yours', { yours: { ok: false } }, m.for_you_portals_failed],
    [
      'what opens them',
      { access: { ok: false } },
      m.portals_page_access_failed,
    ],
    [
      'neither',
      { yours: { ok: false }, access: { ok: false } },
      m.for_you_portals_failed,
    ],
  ] as const)('%s could not be read: the portals, no price, and it says so', async (_, over, says) => {
    component = mount(PortalsPage, {
      target: document.body,
      props: { data: data(over) },
    });
    await settled();
    expect(document.querySelectorAll('.portals__grid > li')).toHaveLength(3);
    expect(document.querySelector('.portals__grid')?.textContent).not.toMatch(
      /£|Membership|Members/
    );
    // No way to ask for the ones "to buy" either, and no count of the open ones.
    expect(text('.portals__chip')).toEqual([]);
    expect(document.querySelector('.portals__line')?.textContent).toBe(
      '3 portals.'
    );
    const said = [...document.querySelectorAll('.portals__body [role=status]')];
    expect(said).toHaveLength(1);
    expect(said[0]?.textContent).toContain(says());
    // It reads the page again, with or without its scripts.
    const again = said[0]?.querySelector('a');
    expect(again?.textContent).toBe('Try again');
    expect(again?.getAttribute('href')).toBe('/portals');
    expect(again?.hasAttribute('data-sveltekit-reload')).toBe(true);
  });

  test('Try again asks for what is missing alone, and the page stays as it is', async () => {
    const onagain = vi.fn();
    component = mount(PortalsPage, {
      target: document.body,
      props: { data: data({ yours: { ok: false } }), onagain },
    });
    await settled();
    const again = document.querySelector('[role=status] a');
    const press = new MouseEvent('click', { bubbles: true, cancelable: true });
    again?.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    expect(onagain.mock.calls).toEqual([[['yours']]]);
    expect(document.querySelectorAll('.portals__grid > li')).toHaveLength(3);
  });

  test('both read, each says what it takes', async () => {
    component = mount(PortalsPage, {
      target: document.body,
      props: { data: data() },
    });
    await settled();
    expect(document.querySelector('.portals__grid')?.textContent).toMatch(
      /£49.*£29/s
    );
    expect(document.querySelector('.portals__body [role=status]')).toBeNull();
  });

  // Codex-4mxee.10.6: search is named for the place (H kit/side.js
  // `SCOPE`); with no next practice the bar's group holds nothing, so it is
  // not drawn (`barToolsHold`).
  test('no next practice, nothing on the bar; its search says Search portals', async () => {
    component = mount(PortalsPage, {
      target: document.body,
      props: { data: data() },
    });
    await settled();
    const tools = barTools();
    expect(tools?.searchLabel).toBe('Search portals');
    expect(tools?.go ?? null).toBeNull();
    expect(tools && barToolsHold(tools)).toBe(false);
  });
});
