/**
 * The portals list as a creator meets it: what each answer of the server
 * shows, what a row says and where it leads, and what is never said. The
 * words by themselves are `row-words.test.ts`.
 */
import type { PortalEarnings, PortalRow } from '@codex/shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import PortalList from './PortalList.svelte';

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

const row = (over: Partial<PortalRow>): PortalRow => ({
  id: 'p1',
  slug: 'quiet-water',
  title: 'Quiet water',
  line: '',
  cover: null,
  state: 'live',
  pageUp: true,
  onFront: false,
  minutes: [20, 40],
  practices: 3,
  inside: 9,
  changes: 0,
  needs: [],
  changedAt: '2026-12-26T12:00:00Z',
  ...over,
});
const LIVE = row({});
const DRAFT = row({
  id: 'p2',
  title: 'Only a name',
  state: 'draft',
  minutes: [],
  practices: 0,
  inside: 0,
  needs: ['practice', 'way_in'],
});
const OFF = row({ id: 'p3', title: 'Last winter', state: 'off', inside: 2 });
const EARNED: PortalEarnings[] = [
  { id: 'p1', pence: 269_400, payments: 3, monthly: 1 },
];

function show(over: Record<string, unknown> = {}) {
  const on = {
    onagain: vi.fn(),
    onfilter: vi.fn(),
    onfront: vi.fn(),
  };
  component = mount(PortalList, {
    target: document.body,
    props: { rows: [LIVE, DRAFT, OFF], earnings: EARNED, ...on, ...over },
  });
  flushSync();
  return on;
}
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const rowOf = (name: string) =>
  [...document.querySelectorAll('.portal-row')].find((el) =>
    el.textContent?.includes(name)
  ) as HTMLElement;
const hrefs = (el: Document | HTMLElement) =>
  [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));

async function menuOf(name: string) {
  const trigger = rowOf(name).querySelector<HTMLElement>(
    '.row-actions-trigger'
  );
  trigger?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  trigger?.click();
  await vi.waitFor(() =>
    expect(document.querySelector('.row-actions-menu')).not.toBeNull()
  );
  flushSync();
  const items = [
    ...document.querySelectorAll<HTMLElement>(
      '.row-actions-menu .dropdown-item'
    ),
  ];
  return {
    words: items.map((item) => item.textContent?.trim()),
    press: (words: string) =>
      items.find((item) => item.textContent?.trim() === words)?.click(),
    leads: (words: string) =>
      items
        .find((item) => item.textContent?.trim() === words)
        ?.closest('a')
        ?.getAttribute('href'),
  };
}

describe('the way back to the page builder', () => {
  it('is there once, whatever is said of the list', () => {
    for (const over of [{}, { rows: null }, { rows: null, failed: 'Down' }]) {
      show(over as never);
      const back = hrefs(document).filter((to) => to === '/studio/journeys');
      expect(back).toHaveLength(1);
      if (component) unmount(component);
    }
  });
});

describe('the three answers', () => {
  it('reading: says nothing about how many there are', () => {
    show({ rows: null, earnings: null });
    expect(text()).toContain('Reading your portals');
    expect(text()).not.toContain('Make your first portal');
    expect(document.querySelector('[href="/studio/portals/new"]')).toBeNull();
  });

  it('not read: gives the reason and another try, never "make your first"', () => {
    const on = show({
      rows: null,
      earnings: null,
      failed: 'You are not a member.',
    });
    const alert = document.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('You are not a member.');
    expect(text()).not.toContain('Make your first portal');
    alert.querySelector('button')?.click();
    expect(on.onagain).toHaveBeenCalledOnce();
  });

  it('read and empty: only then invites the first one', () => {
    show({ rows: [], earnings: [] });
    expect(text()).toContain('Make your first portal');
    expect(hrefs(document)).toEqual([
      '/studio/portals/new',
      '/studio/journeys',
    ]);
    expect(text()).not.toContain('Nothing sold');
  });
});

describe('money, which comes later', () => {
  it('says nothing of it until it is known', () => {
    show({ earnings: null });
    expect(text()).not.toContain('£');
    expect(text()).not.toContain('Nothing sold');
    expect(text()).not.toContain('No payments');
    expect(text()).toContain('One portal wants something from you.');
  });

  it('says when it could not be read, and keeps the list', () => {
    show({ earnings: null, moneyFailed: true });
    expect(text()).toContain('What they earned could not be read.');
    expect(document.querySelectorAll('.portal-row')).toHaveLength(3);
    expect(text()).not.toContain('Nothing sold');
  });

  it('gives a portal that sold nothing its zero', () => {
    show();
    expect(text()).toContain('£2,694 in the last 30 days');
    expect(rowOf('Quiet water').textContent).toMatch(/£2,694\s+3 payments/);
    expect(rowOf('Last winter').textContent).toMatch(/£0\s+No payments/);
  });
});

describe('a row', () => {
  it('opens on its path, and its want leads to the step where it is done', () => {
    show();
    const draft = rowOf('Only a name');
    expect(hrefs(draft)).toEqual([
      '/studio/portals/p2/path',
      '/studio/portals/p2/path',
    ]);
    expect(draft.textContent).toContain('Needs its first stage and a way in');
    expect(draft.textContent).not.toContain('inside');
    expect(draft.querySelector('.portal-row__scale')).toBeNull();
  });

  it('has a name to press even without one', () => {
    show({ rows: [row({ title: '  ' })] });
    expect(document.querySelector('.portal-row__open')?.textContent).toContain(
      'No name yet'
    );
  });
});

describe('the menu', () => {
  it('of a live one: off sale and the landing page, and no Delete', async () => {
    const on = show();
    const menu = await menuOf('Quiet water');
    expect(menu.words).toEqual([
      'Open its page',
      'Show it on your landing page',
      'See it as a visitor',
      'See who is inside',
      'Take it off sale',
    ]);
    // What it means is said there, before it is pressed.
    expect(menu.leads('Take it off sale')).toBe(
      '/studio/portals/p1/publish#sale'
    );
    menu.press('Show it on your landing page');
    expect(on.onfront).toHaveBeenCalledWith(LIVE, true);
  });

  it('of a draft: publish and Delete', async () => {
    show();
    const menu = await menuOf('Only a name');
    expect(menu.words).toEqual([
      'Look it over and publish',
      'See it as a visitor',
      'Delete',
    ]);
    expect(menu.leads('Delete')).toBe('/studio/portals/p2/publish#delete');
  });

  it('never offers Delete for a draft somebody is inside', async () => {
    show({ rows: [row({ state: 'draft', inside: 1 })] });
    expect((await menuOf('Quiet water')).words).not.toContain('Delete');
  });

  it('of one off sale: back on sale, and no landing page', async () => {
    show();
    const menu = await menuOf('Last winter');
    expect(menu.words).toEqual([
      'Open its page',
      'See it as a visitor',
      'See who is inside',
      'Put it back on sale',
    ]);
    expect(menu.leads('Put it back on sale')).toBe(
      '/studio/portals/p3/publish'
    );
  });

  it('of one whose page is down: nothing to open', async () => {
    show({ rows: [row({ state: 'off', pageUp: false })] });
    expect((await menuOf('Quiet water')).words).not.toContain('Open its page');
  });
});

describe('the filter', () => {
  const pressed = () =>
    document.querySelector('.portals__filter [aria-pressed="true"]')
      ?.textContent;

  it('shows only what there is, with how many', () => {
    const on = show({ rows: [LIVE, row({ id: 'p4' }), DRAFT] });
    const buttons = [...document.querySelectorAll('.portals__filter button')];
    expect(
      buttons.map((b) => b.textContent?.replace(/\s+/g, ' ').trim())
    ).toEqual(['All 3', 'Live 2', 'Drafts 1']);
    (buttons[2] as HTMLElement).click();
    expect(on.onfilter).toHaveBeenCalledWith('draft');
  });

  it('narrows the list', () => {
    show({ filter: 'off' });
    expect(document.querySelectorAll('.portal-row')).toHaveLength(1);
    expect(pressed()).toContain('Off sale');
  });

  it('shows them all when the last of a kind has gone', () => {
    show({ rows: [LIVE, OFF, row({ id: 'p4' })], filter: 'draft' });
    expect(document.querySelectorAll('.portal-row')).toHaveLength(3);
    expect(pressed()).toContain('All');
  });

  it('is not there for one or two portals', () => {
    show({ rows: [LIVE, DRAFT] });
    expect(document.querySelector('.portals__filter')).toBeNull();
  });
});

it('offers no filter that would show the same list twice', () => {
  show({ rows: [LIVE, row({ id: 'p4' }), row({ id: 'p5' })] });
  expect(document.querySelector('.portals__filter')).toBeNull();
});
