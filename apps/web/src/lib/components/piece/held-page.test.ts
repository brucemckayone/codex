/**
 * The held page's own `holdOf` (Codex-4mxee.10.18 step 4): For you's held
 * page is read after the held page, so a press on For you is held only once
 * it is in. Before, the press is today's move (no frame, so no For you).
 * And a hold starts the world move (step 5), whose end the page the router
 * reads waits for while the held page is drawn.
 */
import { describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => {
  let readIn = (): void => undefined;
  const read = new Promise<void>((resolve) => {
    readIn = resolve;
  });
  return {
    frames: [] as unknown[],
    read,
    readIn: () => readIn(),
    hold: null as unknown,
    moves: [] as unknown[][],
    listening: 0,
    // the move under way's end, as `moveLeft` gives it, and the router's waits
    left: undefined as Promise<void> | undefined,
    waits: [] as ((navigation: { type: string }) => unknown)[],
  };
});

vi.mock('$lib/piece/hold-of', () => ({
  holdOf: (
    _link: unknown,
    _here: unknown,
    _press: unknown,
    on: { frame: unknown }
  ) => {
    seen.frames.push(on.frame);
    return seen.hold;
  },
}));
// The world move is its own (`world-move.test.ts`); here, only that a hold starts it.
vi.mock('$lib/motion/world-move', () => ({
  startWorldMove: (...args: unknown[]) => {
    seen.moves.push(args);
  },
  listenForPresses: () => {
    seen.listening++;
  },
  moveLeft: () => seen.left,
}));
vi.mock('$app/navigation', () => ({
  onNavigate: (wait: (navigation: { type: string }) => unknown) => {
    seen.waits.push(wait);
  },
}));
vi.mock(
  '$app/state',
  () => import('$lib/components/studio/__fixtures__/app-state.svelte')
);
vi.mock('$lib/components/for-you/ForYouHeld.svelte', async () => {
  await seen.read;
  return { default: () => undefined };
});
vi.mock('$lib/components/portal-inside/InsideHeld.svelte', () => ({
  default: () => undefined,
}));
vi.mock('$lib/components/portal-page/SalesHeld.svelte', () => ({
  default: () => undefined,
}));
vi.mock('$lib/components/piece/PieceHeld.svelte', () => ({
  default: () => undefined,
}));

describe('HeldPage holdOf', () => {
  const frame = {
    org: { id: 'o1', slug: 'of-blood-and-bones', name: 'Of Blood & Bones' },
    user: { name: 'Sam Viewer' },
    sets: null,
    setsLater: null,
  };
  const press = () => {
    const link = document.createElement('a');
    link.href = '/';
    return [
      link,
      new URL('http://of-blood-and-bones.lvh.me/watch'),
      new MouseEvent('click'),
      { place: null, wide: true, portals: [], frame, now: 0 },
    ] as const;
  };

  it('holds no For you until For you’s held page is read, then hands the frame on', async () => {
    // Read here, not at the top: a held page that waits on For you's to be
    // read (the gate below) then fails this test on time, not the file.
    const { holdOf } = await import('./HeldPage.svelte');
    holdOf(...press());
    expect(seen.frames).toEqual([null]);

    seen.readIn();
    await vi.waitFor(() => {
      holdOf(...press());
      expect(seen.frames.at(-1)).toBe(frame);
    });
  });

  it('starts the world move for a press it holds, with the gate that hides the held page, and none for one it does not', async () => {
    const { holdOf } = await import('./HeldPage.svelte');
    expect(seen.listening).toBe(1);
    seen.moves.length = 0;
    seen.hold = null;
    holdOf(...press());
    expect(seen.moves).toEqual([]);

    const held = { page: 'sales', href: '/journeys/bone-deep', at: 0 };
    seen.hold = held;
    const args = press();
    expect(holdOf(...args)).toBe(held);
    expect(seen.moves).toEqual([
      [
        held,
        args[0],
        { hide: expect.any(Function), show: expect.any(Function) },
      ],
    ]);
  });

  it('keeps the page the router reads waiting for the move under way, while it is drawn', async () => {
    const { mount, unmount } = await import('svelte');
    const { default: HeldPage } = await import('./HeldPage.svelte');
    const page = mount(HeldPage, {
      target: document.body,
      props: { held: { page: 'sales', href: '/journeys/bone-deep', at: 0 } },
    });
    expect(seen.waits).toHaveLength(1);
    let over = (): void => undefined;
    seen.left = new Promise<void>((resolve) => {
      over = resolve;
    });
    let done = false;
    const wait = Promise.resolve(seen.waits[0]?.({ type: 'link' })).then(() => {
      done = true;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    over();
    await wait;
    expect(done).toBe(true);
    seen.left = undefined;
    unmount(page);
  });

  it('opens a new page at the top as the router draws it, and leaves Back to the router', async () => {
    const { flushSync, mount, unmount } = await import('svelte');
    const { nav } = await import(
      '$lib/components/studio/__fixtures__/app-state.svelte'
    );
    const { default: HeldPage } = await import('./HeldPage.svelte');
    const scrolls: unknown[] = [];
    const scrollTo = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation((to?: unknown) => {
        scrolls.push(to);
      });
    seen.waits.length = 0;
    const page = mount(HeldPage, {
      target: document.body,
      props: { held: { page: 'sales', href: '/journeys/bone-deep', at: 0 } },
    });
    // the router's wait: nothing moves while the page being left is drawn
    await seen.waits[0]?.({ type: 'link' });
    flushSync();
    expect(scrolls).toEqual([]);
    // the router draws the new page: it is at the top in that flush
    nav.url = new URL('https://studio.test/journeys/bone-deep');
    flushSync();
    expect(scrolls).toEqual([{ top: 0, left: 0, behavior: 'instant' }]);
    // once only, and never on Back
    nav.url = new URL('https://studio.test/journeys/bone-deep?again');
    flushSync();
    await seen.waits[0]?.({ type: 'popstate' });
    nav.url = new URL('https://studio.test/');
    flushSync();
    expect(scrolls).toHaveLength(1);
    scrollTo.mockRestore();
    unmount(page);
  });
});
