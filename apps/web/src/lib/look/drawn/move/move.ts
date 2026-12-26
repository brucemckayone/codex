/**
 * MOVING BETWEEN THE PAGES OF THE SPACE. One family, for every page there is
 * and every page to come:
 *
 *   any page         the new one soaks down through the paper as the old one
 *                    goes, a band at a time from the top, in a quarter of a
 *                    second; Back soaks up again, from the foot
 *   what both have   a thing that says `data-travels` on both pages goes from
 *                    the one to the other: a card's picture to the film's
 *                    place, a topic's name to its title, a portal's rings to
 *                    the portal's own. Back is the same the other way
 *   another ground   from paper to a dark page a hole opens in the paper from
 *                    what was pressed; Back closes the dark onto it
 *
 * Something you pressed is what moves. What is the same on both pages, in the
 * same place, does not move at all. The frame is never part of it.
 *
 * WHEN. The navigation is never held up. `onNavigate` finds the old page
 * still there, so its copy is laid over it (`./still`) and Kit changes the
 * page beneath. Between the new page standing and its scroll being right
 * there can be a painted frame, so the copy covers it until Kit is done
 * (`land`); then the two cross. A read the new page still waits on is not
 * waited for: its waiting shapes come in, as any other part of it.
 *
 * It ends by itself, at a press, a key or a scroll (which are heard), at the
 * next navigation, and, if Kit never gets to the end, after `HOLD_MS`. Every
 * one of these is `end()`, and after it nothing is left. Nothing here can
 * fail a navigation: a move that cannot be drawn is not drawn.
 */
import { describeThrown } from '$lib/client-log';
import {
  type Moving,
  type OwnMoves,
  type TakenMove,
  takeMoves,
} from '$lib/motion/own-moves';
import { logger } from '$lib/observability';
import { intoSheet } from './into-sheet';
import {
  type Box,
  circle,
  EASE,
  PIECE,
  ROUND,
  SOFT,
  soak,
  TRAVEL,
  TURN,
} from './paths';
import { isCovered, type Still, takeStill } from './still';
import {
  type Flying,
  flying,
  holderOf,
  isOnScreen,
  lightOf,
  type Stood,
  stoodIn,
} from './travel';
import {
  pairs,
  pathOf,
  placeOf,
  type Which,
  wayBack,
  whichMove,
} from './which';

/** The old page covers the new one no longer than this, whatever becomes of the navigation. */
const HOLD_MS = 900;
/** Two grounds further apart than this are paper and dark. */
const ANOTHER_GROUND = 60;
/** The phone's top bar stands on its own paper from here down. */
const LIFTED = 12;
const OVER = 'dr-moving';
const BENEATH = `${OVER} dr-moving--under`;
/** One copy over into the other. */
const OVER_MS = 60;
/** Most of the way is done by then. */
const SHRUNK_MS = 90;
const LAYERS = `.dr-was, .${OVER}`;

let now: Move | null = null;
/** Which way into each page was pressed, among the ways to it on its page. */
const pressedWay = new Map<string, number>();

/** End what is moving, at once. */
export const landNow = (): void => now?.end();

const groundOf = (layout: Element) =>
  lightOf(getComputedStyle(layout).backgroundColor);

const pageOf = (main: Element): Element[] =>
  [...main.children].filter((el) => !el.matches(LAYERS));

/** Every link on the page to `address`, in order. */
function waysTo(
  page: Iterable<Element>,
  address: string,
  addressOf: (link: HTMLAnchorElement) => string
): HTMLAnchorElement[] {
  const out: HTMLAnchorElement[] = [];
  for (const root of page) {
    for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      if (link.origin === location.origin && addressOf(link) === address)
        out.push(link);
    }
  }
  return out;
}

/**
 * In a list a name is one of many: it travels when its own line was pressed,
 * or is the one to come home to. Anything else on the page is the page's.
 */
const isIts = (line: Element | null | undefined) => (one: Stood) => {
  const its = one.el.closest('li');
  return !its || its === line;
};

const NEAR = 2;
const isSamePlace = (a: Box, b: Box) =>
  (['left', 'top', 'width', 'height'] as const).every(
    (side) => Math.abs(a[side] - b[side]) < NEAR
  );

/** A link's holder is seen when any of it is. */
const wayIsSeen = (link: Element) =>
  isOnScreen(link) || isOnScreen(holderOf(link));

class Move {
  private readonly still: Still;
  private readonly wasLight: number;
  private readonly from: string;
  private readonly addressOf: (url: Pick<URL, 'pathname' | 'search'>) => string;
  /** What could travel: in what they pressed; going back, or within one page, on all of it. */
  private readonly could: Stood[];
  /** What they pressed, for a circle to open from. */
  private readonly spot: Box | null = null;
  private readonly running: Animation[] = [];
  private readonly hidden = new Map<HTMLElement | SVGElement, string>();
  /** What travels lies in these: over both pages, or between the two. */
  private readonly sheets = new Map<string, HTMLElement>();
  private readonly fresh: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly stop = new AbortController();

  constructor(
    private readonly main: HTMLElement,
    private readonly layout: HTMLElement,
    private readonly which: Which,
    navigation: Moving
  ) {
    // Under the finish of a portal nothing of the page is seen, so nothing of it leaves.
    const page = isCovered() ? [] : pageOf(main);
    this.addressOf = which.within ? placeOf : pathOf;
    this.from = navigation.from ? this.addressOf(navigation.from.url) : '';
    this.wasLight = groundOf(layout);
    const to = navigation.to ? this.addressOf(navigation.to.url) : '';
    const link = which.back ? null : this.pressed(page, navigation, to);
    if (which.within) {
      this.could = stoodIn(page, true).filter(isIts(link?.closest('li')));
    } else if (which.back) {
      this.could = stoodIn(page, true);
    } else {
      // From the frame a copy goes, and the frame keeps its own.
      this.could = link ? stoodIn([holderOf(link)], true) : [];
      this.spot =
        this.could.find((one) => one.how !== 'words')?.box ??
        link?.getBoundingClientRect() ??
        null;
    }
    this.still = takeStill(main, layout);
    // Its own paper would leave the bar at once, with the old page behind its words.
    if (scrollY > LIFTED) layout.setAttribute('data-was', '');
    this.hold();
    navigation.complete.catch(() => this.end());
    const on = { capture: true, passive: true, signal: this.stop.signal };
    for (const name of ['pointerdown', 'keydown', 'wheel']) {
      addEventListener(name, () => this.end(), on);
    }
    // A phone's own bar coming back changes the height, and is not a new size.
    const wide = innerWidth;
    addEventListener('resize', () => innerWidth !== wide && this.end(), on);
  }

  /**
   * Over after this long, if nothing else ends it first. In two halves: a
   * browser that was busy with the next page for a whole second has waited
   * for nothing yet, and Kit is about to say that the page is there.
   */
  private hold(halves = 2): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => (halves > 1 ? this.hold(halves - 1) : this.end()),
      HOLD_MS / 2
    );
  }

  /** The link that was pressed; with the browser's Forward, the one that leads there. */
  private pressed(
    page: Element[],
    { event, type }: Moving,
    to: string
  ): Element | null {
    const ways = waysTo(page, to, this.addressOf);
    if (type === 'popstate') {
      return wayBack(ways, pressedWay.get(to), wayIsSeen);
    }
    const link =
      event?.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link?.isConnected) return null;
    const n = ways.indexOf(link as HTMLAnchorElement);
    if (n >= 0) pressedWay.set(to, n);
    else pressedWay.delete(to);
    return link;
  }

  /** The new page is there, at its own scroll. */
  land(): void {
    if (now !== this) return;
    if (!this.main.isConnected || document.hidden) {
      this.end();
      return;
    }
    const page = pageOf(this.main);
    const { back } = this.which;

    // Going back they are looked for in the way into the page that was left.
    // With none on the page, it is the frame's own.
    const waysIn = (roots: Element[]) =>
      waysTo(roots, this.from, this.addressOf);
    const home = back
      ? (wayBack(waysIn(page), pressedWay.get(this.from), wayIsSeen) ??
        wayBack(waysIn(this.frame()), undefined, isOnScreen))
      : null;
    let has: Stood[] = [];
    if (this.which.within) {
      has = stoodIn(page, false).filter(isIts(home?.closest('li')));
    } else if (back) has = home ? stoodIn([holderOf(home)], false) : [];
    else if (this.could.length > 0) has = stoodIn(page, false);
    const turns =
      Math.abs(groundOf(this.layout) - this.wasLight) > ANOTHER_GROUND;
    let travels = TRAVEL;
    let onto: Box | null = null;
    for (const [from, to] of pairs(this.could, has)) {
      // Not on its way anywhere: it is one of the page's own parts.
      if (isSamePlace(from.box, to.box)) continue;
      // Words in the ink of the next ground would be pale on this one: they go
      // under the page that leaves, which keeps its own, and are seen where it
      // has opened.
      const beneath = turns && !back && from.how === 'words';
      const one = flying(from, to, {
        back,
        sheet: this.sheet(beneath ? BENEATH : OVER),
        stays: beneath,
      });
      if (!one) continue;
      const ms = from.how === 'picture' ? PIECE : TRAVEL;
      travels = Math.max(travels, ms);
      if (from.how !== 'words') onto ??= to.box;
      this.send(one, beneath ? null : from, to, ms);
    }
    if (turns) {
      const at = back ? (onto ?? home?.getBoundingClientRect()) : this.spot;
      this.turn(at ?? null, travels);
    } else {
      this.still.open();
      this.cross(this.still.parts(), page);
    }
    this.begin();
  }

  /** What stands round the page: the panel, the bars. */
  private frame(): Element[] {
    return [...this.layout.children].filter((el) => !el.contains(this.main));
  }

  private sheet(name: string): HTMLElement {
    const made = this.sheets.get(name);
    if (made) return made;
    const sheet = document.createElement('div');
    sheet.className = name;
    sheet.setAttribute('aria-hidden', 'true');
    this.main.appendChild(sheet);
    this.sheets.set(name, sheet);
    return sheet;
  }

  /** One thing on its way: both ends of it (or the one there is) are unseen while its copy goes. */
  private send(one: Flying, from: Stood | null, to: Stood, ms: number): void {
    this.go(one.copy, one.frames, ms, { easing: EASE });
    if (one.again) this.fresh.push(one.again);
    if (one.was) {
      // Quickly, for two at once are one too many: the new one comes in under
      // the old, and then that goes.
      const delay = one.grows ? 0 : SHRUNK_MS;
      this.go(one.was.copy, one.was.frames, ms, { easing: EASE });
      this.go(one.copy, { opacity: [0, 1] }, OVER_MS, { delay, easing: SOFT });
      this.go(one.was.copy, { opacity: [1, 0] }, OVER_MS, {
        delay: delay + OVER_MS * 0.6,
        easing: SOFT,
      });
    }
    const old = from && this.still.twin(from.el);
    if (old) this.hide(old);
    if (one.yields) {
      this.go(to.el, { opacity: [0, 1] }, ms * 0.25, {
        delay: ms * 0.38,
        easing: SOFT,
      });
      this.go(one.copy, { opacity: [1, 0] }, ms * 0.4, {
        delay: ms * 0.6,
        easing: SOFT,
      });
    } else if (
      this.main.contains(to.el) &&
      (to.el instanceof HTMLElement || to.el instanceof SVGElement)
    ) {
      this.hide(to.el);
    }
  }

  /** From one ground to another. */
  private turn(at: Box | null, ms: number): void {
    const { el } = this.still;
    if (!at) {
      this.go(el, { opacity: [1, 0] }, TURN, { easing: SOFT });
      return;
    }
    const page = el.getBoundingClientRect();
    this.go(el, circle(at, page, !this.which.back), ms, { easing: ROUND });
    if (this.which.back) {
      this.go(el, { opacity: [1, 1, 0] }, ms, { easing: 'linear' });
    }
  }

  /** On one ground: the old goes and the new comes, a band at a time. */
  private cross(leaving: Element[], arriving: Element[]): void {
    const under = !!this.sheets.get(OVER)?.firstChild;
    const { back } = this.which;
    const old = blocksOf(leaving);
    const fresh = blocksOf(arriving);
    // What is the same on both, in the same place or nearly, stays, and glides the little way there may be.
    const stays = new Set<Element>();
    const had = new Map(old.map((one) => [one.key, one]));
    for (const one of fresh) {
      const was = one.key ? had.get(one.key) : undefined;
      if (!was) continue;
      const by = was.top - one.top;
      if (Math.abs(by) > 60) continue;
      stays.add(one.el).add(was.el);
      this.hide(was.el);
      if (this.still.dim < 1) {
        this.go(one.el, { opacity: [this.still.dim, 1] }, TURN, {
          easing: SOFT,
        });
      }
      if (Math.abs(by) > 0.5) {
        this.go(
          one.el,
          { transform: [`translateY(${by.toFixed(1)}px)`, 'none'] },
          TURN,
          { easing: EASE }
        );
      }
    }
    for (const leaves of [true, false]) {
      for (const { el, top } of leaves ? old : fresh) {
        if (stays.has(el)) continue;
        const { delay, duration } = soak(top / innerHeight, {
          leaves,
          back,
          under,
        });
        this.go(el, { opacity: leaves ? [1, 0] : [0, 1] }, duration, {
          delay,
          easing: SOFT,
        });
      }
    }
  }

  private go(
    el: Element,
    frames: Keyframe[] | PropertyIndexedKeyframes,
    duration: number,
    more: KeyframeEffectOptions
  ): void {
    const one = el.animate(frames, { duration, fill: 'both', ...more });
    one.pause();
    this.running.push(one);
  }

  private hide(el: HTMLElement | SVGElement): void {
    if (this.hidden.has(el)) return;
    this.hidden.set(el, el.style.opacity);
    el.style.opacity = '0';
  }

  /**
   * Nothing starts until the new page's first picture is on the screen: that
   * can take a slow phone a tenth of a second, and that much of the move
   * would never be seen.
   */
  private begin(): void {
    if (this.running.length === 0) {
      this.end();
      return;
    }
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (now !== this) return;
        for (const again of this.fresh) again();
        for (const one of this.running) one.play();
        void Promise.all(this.running.map((one) => one.finished)).then(
          () => this.end(),
          () => {}
        );
      })
    );
    // The whole of it again: Kit may have taken long. A browser that has
    // stopped drawing gets to none of the above.
    this.hold();
  }

  /** Over, whatever had become of it. The page is simply there. */
  end(): void {
    if (this.stop.signal.aborted) return;
    this.stop.abort();
    if (now === this) now = null;
    clearTimeout(this.timer);
    for (const one of this.running) one.cancel();
    for (const [el, was] of this.hidden) el.style.opacity = was;
    this.hidden.clear();
    for (const sheet of this.sheets.values()) sheet.remove();
    this.still.el.remove();
    this.layout.removeAttribute('data-was');
  }
}

interface Block {
  el: HTMLElement | SVGElement;
  top: number;
  /** What it says and how it stands; empty for a picture. */
  key: string;
}

/** Whole things: these come and go as one, however tall they are. */
const WHOLE = 'svg, canvas, img, video, article, li';
/** Except the one the page itself is. */
const isWhole = (el: Element) => el.matches(WHOLE) && !el.querySelector('h1');
/** Past this many parts nothing more is taken apart: what is left goes whole. */
const MOST = 60;

/** Clear is written in several ways: `rgba(0, 0, 0, 0)`, `oklab(0 0 0 / 0)`. */
const CLEAR = /^$|transparent|[,/]\s*0\)$/;
const EDGES = ['Top', 'Right', 'Bottom', 'Left'] as const;
/** It has something of its own to show: a ground, an edge, a shadow. */
function paints(style: CSSStyleDeclaration): boolean {
  return (
    /url\(|gradient/.test(style.backgroundImage) ||
    !CLEAR.test(style.backgroundColor) ||
    !/^$|none/.test(style.boxShadow) ||
    EDGES.some(
      (edge) =>
        Number.parseFloat(style[`border${edge}Width`]) > 0 &&
        !CLEAR.test(style[`border${edge}Color`])
    )
  );
}
/** The same of what the styles draw before and after it. */
const hasPainted = (el: Element, style: CSSStyleDeclaration): boolean =>
  paints(style) ||
  ['::before', '::after'].some((name) => {
    const part = getComputedStyle(el, name);
    return !/^$|none|normal/.test(part.content ?? '') && paints(part);
  });

/**
 * The parts of a page that are on the screen. Something tall that paints
 * nothing itself is looked into; anything else is one part. What travels is none.
 */
export function blocksOf(roots: Iterable<Element>): Block[] {
  const out: Block[] = [];
  const look = (el: Element) => {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (style.display === 'contents') return [...el.children].forEach(look);
    if (el.style.opacity === '0' || style.visibility === 'hidden') return;
    if (!box.width || !box.height || box.bottom < 0 || box.top > innerHeight)
      return;
    const open =
      out.length < MOST &&
      box.height > innerHeight * 0.34 &&
      el.children.length > 0 &&
      !isWhole(el) &&
      ![...el.childNodes].some(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim()
      ) &&
      !hasPainted(el, style);
    if (open) return [...el.children].forEach(look);
    const says = el.textContent?.trim() ?? '';
    out.push({
      el,
      top: box.top,
      key:
        says && `${[box.left, box.width, box.height].map(Math.round)} ${says}`,
    });
  };
  for (const root of roots) look(root);
  return out;
}

/** A navigation, as `pageTransition` hands it over. Null: not one of the space's own. */
export const draw: OwnMoves = (navigation): TakenMove | null => {
  landNow();
  const which = whichMove(navigation);
  if (!which) return null;
  // Safari does not carry this over to a new entry, and moves the page that
  // is still on the screen as Back is pressed. Kit means it for all of them.
  history.scrollRestoration = 'manual';
  const main = document.getElementById('main-content');
  const layout = main?.closest<HTMLElement>('.org-layout');
  if (!main || !layout || which.seen || document.hidden || !main.animate) {
    return {};
  }
  const safely = (step: () => void) => {
    try {
      step();
    } catch (error) {
      landNow();
      for (const el of main.querySelectorAll(LAYERS)) el.remove();
      layout.removeAttribute('data-was');
      logger.warn('look.move_not_drawn', describeThrown(error));
    }
  };
  safely(() => {
    now = new Move(main, layout, which, navigation);
  });
  const mine = now;
  return mine ? { land: () => safely(() => mine.land()) } : {};
};

/**
 * Reading a colour needs a canvas, which takes a moment to make: the first
 * move of a visit had to wait for it. So it is made while nothing is wanted.
 */
function makeReady(): () => void {
  const ready = () => {
    groundOf(document.documentElement);
  };
  if (!window.requestIdleCallback) {
    const later = setTimeout(ready, 1500);
    return () => clearTimeout(later);
  }
  const later = window.requestIdleCallback(ready);
  return () => window.cancelIdleCallback(later);
}

/** Draw the space's moves from here on. Returns how to stop. */
export function attach(): () => void {
  const ends = [makeReady(), takeMoves(draw), intoSheet()];
  return () => {
    for (const end of ends) end();
  };
}
