/**
 * When PieceHoldHost lets a held page go (Codex-4mxee.10.18 step 4): once
 * the move ends, a held frame at once; For you's held page, which is all of
 * For you, a painted frame after the page is drawn, so taking it down is a
 * frame of its own and not more of the page's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ForYouPage } from '$lib/for-you/for-you-of';
import { type Held, pieceHold } from '$lib/piece/piece-hold.svelte';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import { navigating } from './__fixtures__/router-state.svelte';
import PieceHoldHost from './PieceHoldHost.svelte';

vi.mock('$app/state', () => import('./__fixtures__/router-state.svelte'));
vi.mock('$app/navigation', () => ({ onNavigate: () => undefined }));
// What a held page draws is its own tests'; here, only when it goes.
vi.mock('./HeldPage.svelte', () => ({
  default: () => undefined,
  holdOf: () => null,
}));

const ORIGIN = 'http://of-blood-and-bones.lvh.me';
const ORG = { id: 'o1', slug: 'of-blood-and-bones', name: 'Of Blood & Bones' };
const VIEW = { data: {}, remember: null } as unknown as ForYouPage;
const FOR_YOU: Held = {
  page: 'for-you',
  href: '/',
  view: VIEW,
  org: ORG,
  user: null,
  box: { top: 64, left: 280, width: 1160 },
  at: 0,
};
const SALES: Held = {
  page: 'sales',
  href: '/journeys/tending-the-grief',
  at: 0,
};

describe('PieceHoldHost letting go', () => {
  let frames: FrameRequestCallback[] = [];
  const nextFrame = () => {
    const now = frames;
    frames = [];
    for (const f of now) f(0);
    flushSync();
  };
  let host: ReturnType<typeof mount> | null = null;

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) =>
      frames.push(f)
    );
    host = mount(PieceHoldHost, {
      target: document.body,
      props: {
        frame: {
          org: ORG,
          user: null,
          sets: null,
          setsLater: null,
          yourPortals: Promise.resolve([]),
        },
      },
    });
    flushSync();
  });

  afterEach(() => {
    if (host) unmount(host);
    host = null;
    navigating.to = null;
    pieceHold.current = null;
    frames = [];
    vi.unstubAllGlobals();
  });

  // The router begins the held move, then ends it.
  const move = (held: Held) => {
    pieceHold.current = held;
    flushSync();
    navigating.to = { url: new URL(`${ORIGIN}${held.href}`) };
    flushSync();
    navigating.to = null;
    flushSync();
  };

  it('lets For you’s held page go a painted frame after the move ends, not in its frame', () => {
    move(FOR_YOU);
    expect(pieceHold.current).toBe(FOR_YOU);
    nextFrame();
    expect(pieceHold.current).toBe(FOR_YOU);
    nextFrame();
    expect(pieceHold.current).toBeNull();
  });

  it('lets any other held page go as the move ends', () => {
    move(SALES);
    expect(pieceHold.current).toBeNull();
  });
});
