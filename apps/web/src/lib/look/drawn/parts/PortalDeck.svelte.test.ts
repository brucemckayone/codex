/**
 * More than one portal of theirs: come Back to, the one that was in view is in
 * view again; come to anew, the first is. How the slide and the pen line go
 * together is seen in a browser.
 */
import { tick } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ForYouPortal } from '$lib/for-you/types';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://of-blood-and-bones.lvh.me:3000/'), state: {} },
}));
vi.mock('$app/navigation', () => ({
  goto: vi.fn(),
  afterNavigate: vi.fn(),
  beforeNavigate: vi.fn(),
}));
vi.mock('$lib/collections', () => ({
  progressCollection: {},
  useLiveQuery: () => ({ data: [] }),
}));
vi.mock('$lib/components/player/global-player.svelte', () => ({
  hasPlayerHost: () => false,
  player: { piece: null },
}));

import { HistorySteps } from './__fixtures__/history-steps';
import PortalDeck from './PortalDeck.svelte';

const card = (pageId: string) =>
  ({
    pageId,
    slug: pageId,
    title: `Portal ${pageId}`,
    courseId: `course-${pageId}`,
    status: 'not-started',
    practiceCount: 4,
    stageCount: 2,
    completedPractices: 0,
    totalPractices: 4,
    path: null,
    coverImageUrl: null,
  }) as unknown as ForYouPortal;

const WIDE = 300;
const steps = new HistorySteps();
let component: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  vi.stubGlobal('navigation', steps);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(WIDE);
  HTMLElement.prototype.scrollTo = function (this: HTMLElement, to) {
    this.scrollLeft = (to as ScrollToOptions).left ?? 0;
  } as typeof HTMLElement.prototype.scrollTo;
});
afterEach(() => {
  shut();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function shut() {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
}

async function draw(ids: string[]) {
  component = mount(PortalDeck, {
    target: document.body,
    props: {
      cards: ids.map(card),
      hrefOf: ({ slug }: ForYouPortal) => `/portals/${slug}`,
      atOf: () => 0,
      closedOf: () => null,
    } as never,
  });
  flushSync();
  await tick();
  flushSync();
}
const names = () => [...document.querySelectorAll<HTMLElement>('[role="tab"]')];
const chosen = () =>
  names().find((name) => name.getAttribute('aria-selected') === 'true')
    ?.textContent;
const slide = () => document.querySelector<HTMLElement>('.pd__s');

it('shows the one that was in view, on Back, wherever it is among them now', async () => {
  steps.go('/');
  await draw(['a', 'b', 'c', 'd']);
  expect(chosen()).toContain('Portal a');
  names()[2].click();
  await tick();
  await tick();
  flushSync();
  expect(chosen()).toContain('Portal c');
  steps.go('/portals/c');
  shut();

  steps.back();
  await draw(['c0', 'a', 'b', 'c', 'd']);
  expect(chosen()).toContain('Portal c');
  expect(slide()?.scrollLeft).toBe(3 * WIDE);
  // Its band is drawn, and what is in view can be used.
  const panel = document.querySelector('[role="tabpanel"]:not([inert])');
  expect(panel?.textContent).toContain('Portal c');
});

it('shows the first on a page come to anew, and where that one is gone', async () => {
  steps.go('/');
  await draw(['a', 'b', 'c']);
  names()[1].click();
  await tick();
  await tick();
  flushSync();
  steps.go('/library');
  shut();
  steps.back();
  await draw(['a', 'c']);
  expect(chosen()).toContain('Portal a');
  shut();
  steps.go('/');
  await draw(['a', 'b', 'c']);
  expect(chosen()).toContain('Portal a');
  expect(slide()?.scrollLeft).toBe(0);
});
