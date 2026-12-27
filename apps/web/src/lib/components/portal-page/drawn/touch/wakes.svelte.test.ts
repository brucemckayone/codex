/**
 * The page asks for no frames where nothing lives, so whatever comes late has
 * to ask for its own: a photograph that arrived while the page was at rest
 * would otherwise be seen at the next scroll, or never.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PORTALS } from '$lib/portals/sales/__fixtures__/portals';
import { portalDocumentOf } from '$lib/portals/sales/document';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import { MARROW } from '../brand';
import type { Picture, TouchView } from './view';

/** Every picture that was asked for, and how to say that it has come. */
const came = new Map<string, () => void>();
let draws = 0;
vi.mock('./inside', () => ({
  makeInside: (): TouchView => ({
    size() {},
    forget() {},
    grow: () => Promise.resolve(),
    get(url, tell): Picture {
      const picture = { ready: false, shape: 1.5, since: 0 };
      if (!came.has(url))
        came.set(url, () => {
          Object.assign(picture, { ready: true, since: performance.now() });
          tell();
        });
      return picture;
    },
    lie: () => [0, 0, 100, 100],
    course() {},
    shift() {},
    ahead: () => 0,
    draw() {
      draws++;
      return 0;
    },
    face: () => Promise.resolve(''),
    destroy() {},
  }),
}));
const { default: Touch } = await import('./Touch.svelte');

let asked: FrameRequestCallback[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  draws = 0;
  came.clear();
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
    asked.push(frame)
  );
  vi.stubGlobal('cancelAnimationFrame', () => {
    asked = [];
  });
  // Less motion: nothing drifts, so nothing but the picture can ask for a frame.
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener() {},
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  // jsdom lays nothing out, and has no word for where letters are.
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve() },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Lets every frame come that is asked for, until none is. */
function rest(): void {
  for (let i = 0; i < 400 && asked.length; i++) {
    const now = asked;
    asked = [];
    for (const frame of now) frame(performance.now());
  }
  expect(asked).toHaveLength(0);
}

it('draws a photograph that comes while the page is at rest', async () => {
  const guide = 'https://cdn.example/guide/lg.webp';
  const page = mount(Touch, {
    target: document.body,
    props: {
      doc: portalDocumentOf(PORTALS.full),
      brand: MARROW,
      signedIn: false,
      links: { home: '/', signIn: '/', you: '/', portals: '/', checkout: '/' },
      guideImage: guide,
      film: null,
    },
  });
  flushSync();
  await vi.advanceTimersByTimeAsync(3000);
  rest();
  await vi.advanceTimersByTimeAsync(3000);
  expect(asked).toHaveLength(0);
  const before = draws;

  const tell = came.get(guide);
  expect(tell).toBeDefined();
  tell?.();
  expect(asked).toHaveLength(1);
  rest();
  expect(draws).toBeGreaterThan(before);
  unmount(page);
});
