/**
 * The portal block's stage row (Codex-4mxee.12; H kit/front.js:410): the lead
 * portal's stages by name, numbered, in their order, under its words. Only the
 * lead portal's, and only when it has names: H's `p.stages ? … : ''`.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, test } from 'vitest';
import type { FrontPortal } from '$lib/front/front-model';
import type { PortalView } from '$lib/front/front-view';
import FrontPortalBlock from './FrontPortal.svelte';

const portal = (over: Partial<FrontPortal> = {}): FrontPortal => ({
  id: 'p1',
  slug: 'ancestral-threads',
  title: 'Ancestral Threads',
  desc: 'Every body is an inheritance.',
  image: null,
  stages: 3,
  stageNames: ['The near ones', 'The far ones', 'The thread forward'],
  practices: 4,
  priceCents: null,
  onPlan: true,
  featured: true,
  ...over,
});

const view = (over: Partial<PortalView> = {}): PortalView => ({
  flagship: portal(),
  layout: 'window',
  price: 'Included with membership',
  others: [],
  shelfTitle: 'Also here',
  head: null,
  all: null,
  ...over,
});

let component: ReturnType<typeof mount> | null = null;
const draw = (v: PortalView) => {
  component = mount(FrontPortalBlock, {
    target: document.body,
    props: {
      portal: v,
      portalHref: () => '/journeys/ancestral-threads',
      rowOf: () => undefined,
      rowHref: () => '/journeys/ancestral-threads',
    },
  });
  flushSync();
};
const stages = () =>
  [...document.querySelectorAll('.fr-stages li')].map((li) =>
    [...li.querySelectorAll('span')].map((s) => s.textContent)
  );

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

test('the lead portal shows its stages by name, numbered, in their order', () => {
  draw(view());
  expect(stages()).toEqual([
    ['1', 'The near ones'],
    ['2', 'The far ones'],
    ['3', 'The thread forward'],
  ]);
  const row = document.querySelector<HTMLElement>('.fr-portal__w .fr-stages');
  expect(row?.style.getPropertyValue('--n')).toBe('3');
  // Under its words, before "Look inside", as H draws it.
  expect(row?.nextElementSibling?.classList.contains('fr-actions')).toBe(true);
});

test('in every layout: the window, the plate and the billboard', () => {
  for (const layout of ['plate', 'billboard'] as const) {
    draw(view({ layout }));
    expect(stages()).toHaveLength(3);
    if (component) unmount(component);
    component = null;
    document.body.innerHTML = '';
  }
});

test('with no names there is no stage row (a portal with none, or an older list)', () => {
  draw(view({ flagship: portal({ stageNames: [] }) }));
  expect(document.querySelector('.fr-stages')).toBeNull();
  if (component) unmount(component);
  draw(view({ flagship: portal({ stageNames: undefined }) }));
  expect(document.querySelector('.fr-stages')).toBeNull();
});

test('with the first screen on the portal the block is its shelf alone: no stages', () => {
  draw(
    view({
      flagship: null,
      head: { title: 'More portals', sub: 'Each one a path of practices.' },
      others: [portal({ id: 'p2', featured: false })],
    })
  );
  expect(document.querySelector('.fr-stages')).toBeNull();
});
