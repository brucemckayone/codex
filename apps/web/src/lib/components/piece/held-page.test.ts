/**
 * The held page's own `holdOf` (Codex-4mxee.10.18 steps 4 and 7): each
 * kind's held page is read apart, only once a link that opens it is wanted
 * (`wantFor`, or a press), so a press is held only once its kind is in.
 * Before, the press is today's move, and For you's hold is not asked. And a
 * hold starts the world move (step 5), whose end the page the router reads
 * waits for while the held page is drawn.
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
    // each kind's held page, as it is read
    reads: [] as string[],
    hold: null as unknown,
    moves: [] as unknown[][],
    listening: 0,
    // the move under way's end, as `moveLeft` gives it, and the router's waits
    left: undefined as Promise<void> | undefined,
    waits: [] as ((navigation: { type: string }) => unknown)[],
  };
});

// The kind a link opens is its own (`hold-of.test.ts`); here, the link says it.
vi.mock('$lib/piece/hold-of', () => ({
  heldPageOf: (link: HTMLElement) => link.dataset.opens ?? null,
  holdOf: () => seen.hold,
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
vi.mock('$lib/components/for-you/for-you-held-page', async () => {
  seen.reads.push('for-you');
  await seen.read;
  return {
    ForYouHeld: () => undefined,
    forYouHoldOf: (
      _link: unknown,
      _here: unknown,
      _press: unknown,
      frame: unknown
    ) => {
      seen.frames.push(frame);
      return seen.hold;
    },
  };
});
vi.mock('$lib/components/portal-inside/InsideHeld.svelte', () => {
  seen.reads.push('inside');
  return { default: () => undefined };
});
vi.mock('$lib/components/portal-page/SalesHeld.svelte', () => {
  seen.reads.push('sales');
  return { default: () => undefined };
});
vi.mock('$lib/components/piece/PieceHeld.svelte', () => {
  seen.reads.push('piece');
  return { default: () => undefined };
});

describe('HeldPage holdOf', () => {
  const frame = {
    org: { id: 'o1', slug: 'of-blood-and-bones', name: 'Of Blood & Bones' },
    user: { name: 'Sam Viewer' },
    sets: null,
    setsLater: null,
  };
  const HERE = new URL('http://of-blood-and-bones.lvh.me/watch');
  const linkTo = (opens: string | null) => {
    const link = document.createElement('a');
    link.href = '/';
    if (opens) link.dataset.opens = opens;
    return link;
  };
  const press = (opens = 'for-you') =>
    [
      linkTo(opens),
      HERE,
      new MouseEvent('click'),
      { place: null, wide: true, portals: [], frame, now: 0 },
    ] as const;

  it('reads no kind’s page until a link that opens it is wanted, and only those', async () => {
    const { wantFor } = await import('./held-page.svelte');
    expect(seen.reads).toEqual([]);
    wantFor([linkTo('sales'), linkTo(null), linkTo('sales')], HERE, true);
    await vi.waitFor(() => expect(seen.reads).toEqual(['sales']));
  });

  it('reads what the page links to, then what is drawn after it, and nothing a held page draws', async () => {
    const { wantOn } = await import('./held-page.svelte');
    const picture = document.createElement('div');
    picture.setAttribute('inert', '');
    picture.appendChild(linkTo('piece'));
    document.body.appendChild(picture);
    wantOn(document, 'a', () => ({ here: HERE, wide: true }));
    // drawn later: a part streamed in, and a held page over it
    const part = document.createElement('section');
    part.appendChild(linkTo('inside'));
    document.body.appendChild(part);
    const held = document.createElement('div');
    held.setAttribute('inert', '');
    held.appendChild(linkTo('piece'));
    document.body.appendChild(held);
    await vi.waitFor(() => expect(seen.reads).toContain('inside'));
    expect(seen.reads).not.toContain('piece');
    picture.remove();
    part.remove();
    held.remove();
  });

  it('holds no For you until its page is read, asking nothing of it before, then hands the frame on', async () => {
    const { holdOf } = await import('./held-page.svelte');
    seen.hold = { page: 'for-you', href: '/', at: 0 };
    // the press reads it, and is a plain move
    expect(holdOf(...press())).toBeNull();
    await vi.waitFor(() => expect(seen.reads).toContain('for-you'));
    expect(holdOf(...press())).toBeNull();
    expect(seen.frames).toEqual([]);

    seen.readIn();
    await vi.waitFor(() => {
      expect(holdOf(...press())).toBe(seen.hold);
      expect(seen.frames.at(-1)).toBe(frame);
    });
    seen.hold = null;
  });

  it('starts the world move for a press it holds, with the gate that hides the held page, and none for one it does not', async () => {
    const { holdOf, wantFor } = await import('./held-page.svelte');
    expect(seen.listening).toBe(1);
    const held = { page: 'sales', href: '/journeys/bone-deep', at: 0 };
    seen.hold = held;
    wantFor([linkTo('sales')], HERE, true);
    await vi.waitFor(() => expect(holdOf(...press('sales'))).toBe(held));
    seen.moves.length = 0;
    seen.hold = null;
    holdOf(...press('sales'));
    expect(seen.moves).toEqual([]);

    seen.hold = held;
    const args = press('sales');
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
