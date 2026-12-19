/**
 * The move when the world changes (Codex-4mxee.10.18 step 5, idea 4): which
 * move a hold makes, the parts it names, and when. The card's box opens into
 * the held portal page and the page's world closes back into its card; the
 * held page is drawn only once the old screen is pictured; every name is
 * gone when the move ends; and its edges: Reduce Motion, a let-go, a press
 * during a move, and a held portal page's Back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ForYouPage } from '$lib/for-you/for-you-of';
import type {
  ForYouHeld,
  InsideHeld,
  SalesHeld,
} from '$lib/piece/piece-hold.svelte';
import { pieceHold } from '$lib/piece/piece-hold.svelte';

const nav = vi.hoisted(() => ({ goto: vi.fn(async () => {}) }));
vi.mock('$app/navigation', () => ({ goto: nav.goto }));

const {
  listenForPresses,
  moveLeft,
  startWorldMove,
  wayBackOf,
  wayInOf,
  worldMoveOf,
  worldPartsOf,
} = await import('./world-move');

const INSIDE: InsideHeld = {
  page: 'inside',
  href: '/journeys/bone-deep/dashboard',
  title: 'Bone Deep',
  done: 2,
  total: 4,
  home: false,
  at: 0,
};
const SALES: SalesHeld = {
  page: 'sales',
  href: '/journeys/tending-the-grief',
  at: 0,
};
const FOR_YOU: ForYouHeld = {
  page: 'for-you',
  href: '/',
  // what For you draws is the held page's; the move reads only where it goes
  view: { data: {}, remember: null } as unknown as ForYouPage,
  org: { id: 'o1', slug: 'of-blood-and-bones', name: 'Of Blood & Bones' },
  user: { name: 'Sam Viewer' },
  box: { top: 0, left: 0, width: 1024 },
  at: 0,
};

// The presses are listened for once a visit, as the held page asks.
const flush = vi.fn();
listenForPresses(flush);

/** An element of `tag.class`, appended to `parent`, at `rect` (on the screen unless said). */
function el(
  parent: Element,
  spec: string,
  rect: [number, number, number, number] = [0, 0, 100, 100]
) {
  const [tag = 'div', ...classes] = spec.split('.');
  const node = document.createElement(tag);
  node.className = classes.join(' ');
  parent.appendChild(node);
  vi.spyOn(node, 'getBoundingClientRect').mockReturnValue(new DOMRect(...rect));
  return node;
}

const OFF: [number, number, number, number] = [0, 2000, 100, 100];

/** For you's Your portal card, its link to the inside. */
function yourPortal(parent: Element = document.body) {
  const card = el(parent, 'article.pp', [40, 120, 600, 300]);
  const link = el(card, 'a.pp__head', [40, 120, 600, 60]);
  link.setAttribute('href', INSIDE.href);
  return { card, link };
}

/** A portal's inside, drawn or held (inert), with its world, bar, words. */
function inside(held: boolean) {
  const page = el(document.body, 'section.ins', [0, 0, 1024, 768]);
  if (held) page.setAttribute('inert', '');
  const glow = el(page, 'div.ins-glow', [0, 0, 1024, 768]);
  const light = el(page, 'canvas.ins-light', [0, 0, 1024, 768]);
  const top = el(page, 'header.ins-top', [0, 0, 1024, 56]);
  const body = el(page, 'div.ins-body', [0, 56, 1024, 712]);
  const back = el(body, 'a.ins-back', [16, 72, 80, 32]);
  back.setAttribute('href', '/');
  const home = el(body, 'a.ins-home', [16, 120, 240, 80]);
  home.setAttribute('href', INSIDE.href);
  return { page, glow, light, top, body, back, home };
}

const named = (node: Element) =>
  node instanceof HTMLElement ? node.style.viewTransitionName : '';

type Run = {
  update: () => void | Promise<void>;
  skip: ReturnType<typeof vi.fn>;
  end: () => void;
};
let runs: Run[] = [];
let frames: FrameRequestCallback[] = [];

function transitions() {
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value: vi.fn((update: () => void | Promise<void>) => {
      let end = () => {};
      const finished = new Promise<void>((resolve) => {
        end = resolve;
      });
      const run: Run = { update, skip: vi.fn(() => end()), end };
      runs.push(run);
      return {
        finished,
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
        skipTransition: run.skip,
      };
    }),
  });
}

const gate = () => ({ hide: vi.fn(), show: vi.fn(async () => {}) });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  runs = [];
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
    frames.push(cb)
  );
  transitions();
  history.replaceState(null, '', '/');
});

afterEach(async () => {
  for (const run of runs) run.end();
  await settle();
  pieceHold.current = null;
  Reflect.deleteProperty(document, 'startViewTransition');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  nav.goto.mockClear();
  flush.mockClear();
  document.body.innerHTML = '';
});

describe('the move a hold makes', () => {
  it('is in for a portal’s inside or its sales page, out to For you from a portal page drawn, and none else', () => {
    expect(worldMoveOf(INSIDE)).toBe('in');
    expect(worldMoveOf(SALES)).toBe('in');
    expect(worldMoveOf(FOR_YOU)).toBeNull();
    inside(true);
    // a held portal page is a picture, not the page you leave
    expect(worldMoveOf(FOR_YOU)).toBeNull();
    inside(false);
    expect(worldMoveOf(FOR_YOU)).toBe('out');
  });

  it('opens from the pressed link’s card, else the link, only where it is on the screen', () => {
    const { card, link } = yourPortal();
    expect(wayInOf(link)).toBe(card);
    const row = el(document.body, 'a.rail-portal', [0, 200, 240, 40]);
    expect(wayInOf(row)).toBe(row);
    const below = el(document.body, 'a.rail-portal', OFF);
    expect(wayInOf(below)).toBeNull();
  });

  it('moves a portal page’s world (its ground, its canvas once drawn) and its words', () => {
    const ins = inside(true);
    expect(worldPartsOf(ins.page)).toEqual({
      world: ins.glow,
      top: ins.top,
      words: ins.body,
    });
    ins.page.setAttribute('data-canvas', '');
    expect(worldPartsOf(ins.page).world).toBe(ins.light);

    const spp = el(document.body, 'section.spp');
    const glow = el(spp, 'div.pp-glow');
    const top = el(spp, 'header.pp-top');
    const scroll = el(spp, 'div.pp-scroll');
    const cta = el(spp, 'div.pp-cta');
    expect(worldPartsOf(spp)).toEqual({
      world: glow,
      top,
      words: scroll,
      more: cta,
    });
  });

  it('closes back into the held For you’s card for the page being left, if it is on the screen', () => {
    const held = el(document.body, 'div.fy-held');
    const { card } = yourPortal(held);
    expect(wayBackOf('/journeys/bone-deep/dashboard/')).toBe(card);
    expect(wayBackOf('/journeys/tending-the-grief/dashboard')).toBeNull();
    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(...OFF)
    );
    expect(wayBackOf('/journeys/bone-deep/dashboard')).toBeNull();
  });
});

describe('a move into a portal', () => {
  it('names the card and what floats over it, pictures the screen with the held page hidden, then names the held page’s parts', async () => {
    const { card, link } = yourPortal();
    const dock = el(document.body, 'nav.dock', [0, 700, 1024, 68]);
    pieceHold.current = INSIDE;
    const g = gate();
    startWorldMove(INSIDE, link, g);

    expect(g.hide).toHaveBeenCalledOnce();
    expect(g.show).not.toHaveBeenCalled();
    expect(named(card)).toBe('portal-world');
    expect(named(dock)).toBe('world-frame');
    expect(document.documentElement.dataset.worldMove).toBe('in');

    // inside the move: the held page is drawn, the old screen pictured
    const ins = inside(true);
    await runs[0]?.update();
    expect(g.show).toHaveBeenCalledOnce();
    expect(named(card)).toBe('');
    expect(named(dock)).toBe('');
    expect([named(ins.glow), named(ins.top), named(ins.body)]).toEqual([
      'portal-world',
      'world-top',
      'world-words',
    ]);

    runs[0]?.end();
    await settle();
    expect([named(ins.glow), named(ins.top), named(ins.body)]).toEqual([
      '',
      '',
      '',
    ]);
    expect(document.documentElement.dataset.worldMove).toBeUndefined();
  });

  it('keeps the page the router reads waiting until the move is over, and none once it is', async () => {
    const { link } = yourPortal();
    expect(moveLeft()).toBeUndefined();
    pieceHold.current = INSIDE;
    startWorldMove(INSIDE, link, gate());
    let over = false;
    const left = moveLeft()?.then(() => {
      over = true;
    });
    expect(left).toBeInstanceOf(Promise);
    await settle();
    expect(over).toBe(false);
    runs[0]?.end();
    await left;
    expect(over).toBe(true);
    expect(moveLeft()).toBeUndefined();
  });

  it('opens a sales page from a portal card into its own ground: its words and the way on', async () => {
    const card = el(document.body, 'article.sc', [100, 100, 300, 400]);
    const link = el(card, 'a.sc__link', [100, 100, 300, 400]);
    pieceHold.current = SALES;
    startWorldMove(SALES, link, gate());
    expect(named(card)).toBe('portal-world');
    const spp = el(document.body, 'section.spp');
    spp.setAttribute('inert', '');
    const glow = el(spp, 'div.pp-glow');
    const top = el(spp, 'header.pp-top');
    await runs[0]?.update();
    expect([named(glow), named(top)]).toEqual(['portal-world', 'world-top']);
  });
});

describe('a move out of a portal to For you', () => {
  it('names the portal page’s world and words, then the held For you’s card for the page left', async () => {
    history.replaceState(null, '', INSIDE.href);
    const ins = inside(false);
    pieceHold.current = FOR_YOU;
    const g = gate();
    // For you's parts come in a moment after it is shown, from what it holds
    let drawn = () => {};
    g.show.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          drawn = resolve;
        })
    );
    startWorldMove(FOR_YOU, el(document.body, 'a.rail-nav'), g);
    expect([named(ins.glow), named(ins.top), named(ins.body)]).toEqual([
      'portal-world',
      'world-top',
      'world-words',
    ]);
    expect(document.documentElement.dataset.worldMove).toBe('out');

    const held = el(document.body, 'div.fy-held');
    const update = runs[0]?.update();
    expect(named(ins.glow)).toBe('');
    const { card } = yourPortal(held);
    drawn();
    await update;
    expect(named(card)).toBe('portal-world');
  });
});

describe('the move’s edges', () => {
  it('makes no move under Reduce Motion, with no view transitions, or from a card off the screen', () => {
    const real = window.matchMedia;
    const reduce = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation((query) => ({ ...real(query), matches: true }));
    const { card, link } = yourPortal();
    const g = gate();
    startWorldMove(INSIDE, link, g);
    reduce.mockRestore();

    Reflect.deleteProperty(document, 'startViewTransition');
    startWorldMove(INSIDE, link, g);
    transitions();

    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(...OFF)
    );
    startWorldMove(INSIDE, link, g);

    expect(runs).toEqual([]);
    expect(g.hide).not.toHaveBeenCalled();
    expect(named(card)).toBe('');
    expect(document.documentElement.dataset.worldMove).toBeUndefined();
    expect(moveLeft()).toBeUndefined();
  });

  it('names nothing in the held page when the hold is let go before the picture, and lands at once when let go mid-move', async () => {
    const { link } = yourPortal();
    pieceHold.current = INSIDE;
    const g = gate();
    startWorldMove(INSIDE, link, g);
    pieceHold.current = null;
    const ins = inside(true);
    await runs[0]?.update();
    expect(g.show).toHaveBeenCalledOnce();
    expect(named(ins.glow)).toBe('');

    pieceHold.current = INSIDE;
    startWorldMove(INSIDE, link, gate());
    for (const frame of frames.splice(0)) frame(0);
    expect(runs[1]?.skip).not.toHaveBeenCalled();
    pieceHold.current = null;
    for (const frame of frames.splice(0)) frame(0);
    expect(runs[1]?.skip).toHaveBeenCalledOnce();
  });

  it('lands a move at once at the next press, and the next move starts from there', () => {
    const { link } = yourPortal();
    pieceHold.current = INSIDE;
    startWorldMove(INSIDE, link, gate());
    window.dispatchEvent(new PointerEvent('pointerdown'));
    expect(runs[0]?.skip).toHaveBeenCalledOnce();

    startWorldMove(INSIDE, link, gate());
    pieceHold.current = SALES;
    startWorldMove(SALES, link, gate());
    expect(runs[1]?.skip).toHaveBeenCalledOnce();
  });
});

describe('a press on a held portal page', () => {
  const click = (target: Element, x: number, y: number) => {
    const e = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
    });
    target.dispatchEvent(e);
    return e;
  };

  it('goes nowhere, but its Back, which goes back where you were and closes the world into its card', async () => {
    const { card, link } = yourPortal();
    pieceHold.current = INSIDE;
    startWorldMove(INSIDE, link, gate());
    const ins = inside(true);
    await runs[0]?.update();
    runs[0]?.end();
    await settle();

    // the home's link is where it already goes; the window under it is the page you leave
    expect(click(ins.home, 20, 130).defaultPrevented).toBe(true);
    expect(click(card, 50, 130).defaultPrevented).toBe(true);
    expect(runs).toHaveLength(1);
    expect(pieceHold.current).toBe(INSIDE);

    expect(click(ins.back, 20, 80).defaultPrevented).toBe(true);
    expect(named(ins.glow)).toBe('portal-world');
    expect(document.documentElement.dataset.worldMove).toBe('out');
    await runs[1]?.update();
    expect(pieceHold.current).toBeNull();
    expect(nav.goto).toHaveBeenCalledWith(location.href, {
      replaceState: true,
      noScroll: true,
      keepFocus: true,
    });
    expect(flush).toHaveBeenCalledOnce();
    expect(named(ins.glow)).toBe('');
    expect(named(card)).toBe('portal-world');

    runs[1]?.end();
    await settle();
    expect(named(card)).toBe('');
    expect(document.documentElement.dataset.worldMove).toBeUndefined();
  });

  it('goes back at once under Reduce Motion, and leaves every press alone when no portal page is held', () => {
    const real = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...real(query),
      matches: true,
    }));
    pieceHold.current = INSIDE;
    const ins = inside(true);
    click(ins.back, 20, 80);
    expect(runs).toEqual([]);
    expect(pieceHold.current).toBeNull();
    expect(nav.goto).toHaveBeenCalledOnce();

    pieceHold.current = FOR_YOU;
    expect(click(ins.back, 20, 80).defaultPrevented).toBe(false);
    pieceHold.current = null;
    expect(click(ins.back, 20, 80).defaultPrevented).toBe(false);
  });
});
