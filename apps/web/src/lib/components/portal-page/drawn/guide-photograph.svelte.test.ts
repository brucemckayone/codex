/**
 * Which photograph of the guide a drawn page is given: the one that was chosen
 * for them, else a frame of a film of theirs. It comes after the page.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PORTALS } from '$lib/portals/sales/__fixtures__/portals';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$lib/components/ui/IntroVideoModal/IntroVideoModal.svelte', () => ({
  default: () => {},
}));
const drawing = vi.hoisted(() => ({ refresh: vi.fn(), destroy: vi.fn() }));
vi.mock('./touch/touch', () => ({ startTouch: () => drawing }));

const { default: SalesPage } = await import('./SalesPage.svelte');
const { default: Touch } = await import('./touch/Touch.svelte');

const CDN = 'https://cdn.example/g';
const chosen = `${CDN}/chosen/md.webp`;
const frame = `${CDN}/frame/md.webp`;
let page: ReturnType<typeof mount> | null = null;
beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  if (page) unmount(page);
  page = null;
});

it.each([
  [
    'the chosen one',
    { guidePictureUrl: chosen, guidePortraitUrl: frame },
    'chosen',
  ],
  [
    'a frame of their film',
    { guidePictureUrl: null, guidePortraitUrl: frame },
    'frame',
  ],
  ['a frame, from an older server', { guidePortraitUrl: frame }, 'frame'],
  ['none', { guidePictureUrl: null, guidePortraitUrl: null }, null],
])('shows %s', async (_, own, name) => {
  page = mount(SalesPage, {
    target: document.body,
    props: {
      drawn: { id: 'touch', Shell: SalesPage, Page: Touch, sheets: [] },
      input: PORTALS.full,
      signedIn: false,
      checkout: '/c',
      sellPreview: Promise.resolve({ intro: null, reel: null, ...own }),
      builder: null,
      path: '/x',
    },
  });
  // It has come, and been read, before anything is asked.
  await new Promise((done) => setTimeout(done, 0));
  await vi.waitFor(() => {
    flushSync();
    const shown = document.querySelector('img.portrait');
    expect(shown?.getAttribute('src') ?? null).toBe(
      name && `${CDN}/${name}/lg.webp`
    );
    expect(document.querySelector('#guide')).not.toBeNull();
  });
});
