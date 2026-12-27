/**
 * Back from the checkout, inside the app: the way in they had picked on the
 * drawn page is picked again. The page is a new one then, and the browser puts
 * nothing back in it.
 */
import type { ComponentProps } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { drawnSalesPage } from '$lib/components/portal-page/drawn';
import { samplePage } from '$lib/page-builder/kit/model/sample';
import { PORTALS } from '$lib/portals/sales/__fixtures__/portals';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const app = vi.hoisted(() => ({ navigating: { type: null as string | null } }));
vi.mock('$app/state', () => ({
  navigating: app.navigating,
  page: {
    url: new URL('http://of-blood-and-bones.lvh.me:3010/journeys/the-descent'),
  },
}));
vi.mock('$lib/remote/journeys.remote', () => ({ requestCourseFilm: vi.fn() }));
vi.mock('$lib/components/ui/IntroVideoModal/IntroVideoModal.svelte', () => ({
  default: () => {},
}));
const drawing = { refresh() {}, destroy() {} };
vi.mock('$lib/components/portal-page/drawn/touch/touch', () => ({
  startTouch: () => drawing,
}));

const { default: Page } = await import('../+page.svelte');
const drawn = await drawnSalesPage(
  {
    depends: () => {},
    params: { slug: 'of-blood-and-bones' },
    parent: async () => ({
      org: {
        slug: 'of-blood-and-bones',
        brandFineTune: {
          tokenOverrides: JSON.stringify({ 'org-look': 'drawn' }),
        },
      },
    }),
  },
  { page: 'touch' }
);

let page: ReturnType<typeof mount> | null = null;
function open(over: Record<string, unknown> = {}) {
  const { full } = PORTALS;
  const data = {
    coursePage: {
      page: { id: 'page-1', slug: 'the-descent', sections: [] },
      course: { id: 'course-1', slug: 'the-descent', ...full.course },
      stages: full.stages,
      testimonials: [],
    },
    kitPage: { ...samplePage('bold', ['hero', 'pricing']) },
    offer: full.offer,
    enrolled: false,
    disputeHold: null,
    draftPreview: false,
    pageMeta: { description: '' },
    org: { id: 'org-1', name: 'MARROW' },
    user: null,
    sellPreview: Promise.resolve(null),
    // Vitest gives every stylesheet the same address: none.
    drawn: drawn && { ...drawn, sheets: [] },
    ...over,
  };
  page = mount(Page, {
    target: document.body,
    props: { data } as unknown as ComponentProps<typeof Page>,
  });
  flushSync();
  return page as unknown as {
    snapshot: {
      capture(): string | null;
      restore(way: string | null): void;
    };
  };
}
function leave(): void {
  if (page) unmount(page);
  page = null;
}
const picked = () => {
  flushSync();
  return {
    marked: document.querySelector<HTMLInputElement>('[name=offer]:checked')
      ?.value,
    button: document.querySelector('.dp form [type=submit]')?.textContent,
  };
};
const pick = (way: string) =>
  document.querySelector<HTMLInputElement>(`[value="${way}"]`)?.click();
const first = { marked: 'tier:t1', button: 'Join for £4.99 a month' };
const theirs = { marked: 'purchase', button: 'Begin for £898' };

beforeEach(() => {
  app.navigating.type = null;
});
afterEach(leave);

it('has the same way in picked when they come back to it', () => {
  const before = open();
  expect(picked()).toEqual(first);
  pick('purchase');
  const kept = before.snapshot.capture();
  leave();
  const after = open();
  expect(picked()).toEqual(first);
  app.navigating.type = 'popstate';
  after.snapshot.restore(kept);
  expect(picked()).toEqual(theirs);
});

it('leaves a page that is loaded again to the browser: what is pressed there is newer', () => {
  const { snapshot } = open();
  pick('purchase');
  snapshot.restore('subscription-annual');
  expect(picked()).toEqual(theirs);
});

it('picks nothing that is no longer offered, and nothing on a page that has no ways in', () => {
  app.navigating.type = 'popstate';
  open().snapshot.restore('tier:gone');
  expect(picked()).toEqual(first);
  leave();
  const today = open({ drawn: null });
  expect(today.snapshot.capture()).toBeNull();
  expect(() => today.snapshot.restore('purchase')).not.toThrow();
});
