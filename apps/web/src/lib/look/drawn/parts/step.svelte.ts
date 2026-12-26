/**
 * ONE STEP IN THE BROWSER'S HISTORY for whatever is raised over a page: a
 * sheet, a card's menu, a drawer, the whole screen. Back puts it away before
 * it leaves the page, one Back for each.
 *
 *   step(() => open, () => (open = false));     while the component is made
 *
 * That is all of it. However it is put away (its Close, Escape, a press
 * outside, a pull, a wider window, its page gone, twice at once), the step is
 * taken back once. Whoever closes it says nothing of history.
 *
 * GOING SOMEWHERE from what is raised: every step is taken back first, and the
 * page goes on top of the one they are on, so no Back does nothing. Links and
 * `goto` are caught (`watchSteps`, in the frames). What is still up then, such
 * as a filter whose choices are links, has its step again on the new page.
 * A move that is neither (Kit's own `pushState`) goes through `onceBack`.
 *
 * A SCROLL as it is put away goes through `onceStill`: a step taken back puts
 * the page where it stood, and ends a scroll that is under way.
 *
 * It keeps its own count, and reads the browser's entry and not `page.state`:
 * Kit empties that when a load runs again behind the page.
 */
import { onMount, untrack } from 'svelte';
import {
  afterNavigate,
  beforeNavigate,
  goto,
  pushState,
} from '$app/navigation';
import { navigating, page } from '$app/state';
import { entry } from './entry';
import { fellThrough } from './quick-press';

interface Raised {
  close: () => void;
}

/**
 * A browser that never says it went back: they go on all the same. One that is
 * only slow is waited for: going on over it would lay a page on a step.
 */
const LATE_MS = 400;
const LATE_TIMES = 4;

/** What is up now, the lowest first. */
const raised = new Set<Raised>();
/** What has an entry in the history, the lowest first. */
const standing: Raised[] = [];
/** The browser was asked back, and has not said so yet: how many of ours go with that. */
let asked: number | null = null;
let late: ReturnType<typeof setTimeout> | undefined;
/** Where they go once every step is off, and that it is being done. */
let next: (() => unknown) | null = null;
/** What waits until the history is still. */
const then: (() => void)[] = [];
let moving = false;
/** The page we take them to ourselves: Kit asks us about that one too. */
let ours: string | null = null;
/** A page that is to take the place of the one they are on: `goto` says so to Kit alone. */
let takesPlace: string | null = null;
/**
 * They are off to another site. Whatever is asked of the history now could keep
 * them here. A browser says the same of a press that leaves nothing, on a
 * `mailto:` or a download; no time tells the two apart, for the other site may
 * be slow. Being seen here again, or doing something here, does (`listen`).
 */
let leaving = false;

/** How many steps the browser's entry says it has under it. */
const depth = (): number => entry().raised ?? 0;

function back(steps: number, off: number): void {
  asked = off;
  const goal = standing.length - off;
  let times = 0;
  const wait = () => {
    late = setTimeout(() => {
      if (depth() > goal && ++times < LATE_TIMES) wait();
      else went();
    }, LATE_MS);
  };
  wait();
  history.go(-steps);
}

/** The browser has gone back as it was asked. */
function went(): void {
  clearTimeout(late);
  standing.length -= Math.min(asked ?? 0, standing.length);
  asked = null;
  settle();
}

/**
 * Brings the history to what is up. Once at a time: each answer calls it
 * again. While Kit is on its way to a page nothing is written: that page would
 * come to lie on a step, or take one's place, and Kit counts those as one page.
 */
function settle(): void {
  if (asked !== null || moving || leaving || navigating.to) return;
  if (next) {
    if (standing.length > 0) {
      back(standing.length, standing.length);
      return;
    }
    const go = next;
    next = null;
    moving = true;
    void (async () => {
      try {
        await go();
      } finally {
        moving = false;
        settle();
      }
    })();
    return;
  }
  // One put away with another still over it waits for that one.
  let spent = 0;
  for (const one of [...standing].reverse()) {
    if (raised.has(one)) break;
    spent++;
  }
  if (spent > 0) {
    back(spent, spent);
    return;
  }
  for (const one of raised) {
    if (standing.includes(one)) continue;
    listen();
    standing.push(one);
    pushState('', { ...page.state, raised: standing.length });
  }
  for (const run of then.splice(0)) run();
}

let listens = false;
/** From the first step on, so after Kit's own: it has said by then which entry this is. */
function listen(): void {
  if (listens) return;
  listens = true;
  let x = 0;
  let y = 0;
  addEventListener(
    'popstate',
    () => {
      x = pageXOffset;
      y = pageYOffset;
    },
    { capture: true }
  );
  addEventListener('popstate', () => {
    const own = asked !== null;
    const at = depth();
    if (!own && at === standing.length) return;
    // Kit puts the page where it was as the step was made. Under a menu it can
    // have been scrolled since, and nothing they did asks for it to move.
    scrollTo({ left: x, top: y, behavior: 'instant' });
    if (own) {
      went();
      return;
    }
    if (at > standing.length) {
      // Forward, to a step whose thing is gone: back to where it stood.
      back(at - standing.length, 0);
      return;
    }
    const off = standing.splice(at).reverse();
    const seen = off.filter((one) => raised.has(one));
    if (seen.length === 0) {
      // Its thing was put away before, and nothing on the page has changed:
      // they asked for the page before this one.
      history.back();
      return;
    }
    for (const one of seen) {
      raised.delete(one);
      one.close();
    }
    settle();
  });
  // They are here, whatever the browser said of leaving. `pageshow` is Back
  // from another site, to a page the browser had kept as it was.
  const stayed = () => {
    leaving = false;
  };
  const seenAgain = () => {
    if (document.visibilityState === 'hidden') return;
    stayed();
    settle();
  };
  addEventListener('pointerdown', stayed, { capture: true, passive: true });
  addEventListener('keydown', stayed, { capture: true });
  addEventListener('focus', seenAgain);
  addEventListener('pageshow', seenAgain);
  document.addEventListener('visibilitychange', seenAgain);
}

export function step(open: () => boolean, close: () => void): void {
  const one: Raised = { close };
  const up = $derived(open());
  $effect(() => {
    if (!up) return;
    leaving = false;
    raised.add(one);
    untrack(settle);
    return () => {
      raised.delete(one);
      // In a turn of its own: a link in it to another site has said so by then.
      setTimeout(settle);
    };
  });
}

/** Does it once every step is taken back; at once where there is none. */
export function onceBack(go: () => unknown): void {
  next = go;
  settle();
}

/** Does it once what was put away has its step taken back too. */
export function onceStill(run: () => void): void {
  then.push(run);
  setTimeout(settle);
}

type Leaving = Parameters<Parameters<typeof beforeNavigate>[0]>[0];

type How = { replaceState: boolean; noScroll: boolean; keepFocus: boolean };

/**
 * What each pressed link said of how it goes, read as it was pressed. Kit reads
 * it then too, and asks us a frame later: by that time the press may have
 * changed it (the first choice in a filter's sheet is a step, the next are not).
 */
const pressed = new WeakMap<Event, How>();

function notePress(event: Event): void {
  const link =
    event.target instanceof Element ? event.target.closest('a') : null;
  if (!link) return;
  const says = (what: string): boolean => {
    const name = `data-sveltekit-${what}`;
    const said = link.closest(`[${name}]`)?.getAttribute(name);
    return said === '' || said === 'true';
  };
  pressed.set(event, {
    replaceState: says('replacestate'),
    noScroll: says('noscroll'),
    keepFocus: says('keepfocus'),
  });
}

/** How they were going: as the link said it, and else, on the same page, in place of the address there is. */
function howOf({ from, to, event }: Leaving & { event?: Event }): How {
  const same = to?.url.pathname === from?.url.pathname;
  const how = (event && pressed.get(event)) ?? {
    replaceState: same,
    noScroll: same,
    keepFocus: same,
  };
  return {
    ...how,
    replaceState:
      how.replaceState ||
      to?.url.href === location.href ||
      to?.url.href === takesPlace,
  };
}

/** Once, in whatever stands round every page: it catches the ways out of what is raised. */
export function watchSteps(): void {
  beforeNavigate((navigation) => {
    const { to, type, willUnload, cancel } = navigation;
    if (willUnload || !to) {
      leaving = standing.length > 0;
      return;
    }
    leaving = false;
    if (type === 'popstate') return;
    const { href } = to.url;
    if (ours === href || (standing.length === 0 && asked === null)) return;
    cancel();
    const how = howOf(navigation);
    takesPlace = null;
    onceBack(async () => {
      ours = href;
      try {
        await goto(href, how);
      } finally {
        ours = null;
      }
    });
  });
  // A turn later: Kit says so before it has put its own mark of it away.
  afterNavigate(() => {
    takesPlace = null;
    setTimeout(settle);
  });
  // The page was loaded again, or come back to from another site, at a step
  // whose thing is gone with the old one, the phone's Menu too. Search is
  // opened again on its own (`../search/at`). After Kit's router is up.
  onMount(() => {
    const soon = setTimeout(() => {
      const menu = entry().frame === 'you' && page.state.frame !== 'you';
      const steps = depth() + (menu ? 1 : 0);
      if (steps > 0 && standing.length === 0) history.go(-steps);
    });
    // Up next takes the page along, in its place (`GlobalPlayer`): the same
    // press or the same end of a piece says so here, before Kit asks.
    const follows = (event: Event) => {
      const { detail } = event as CustomEvent<string>;
      takesPlace = detail ? new URL(detail, location.href).href : null;
    };
    addEventListener('player:follow', follows);
    const fell = fellThrough();
    const onclick = (event: MouseEvent) => {
      if (fell(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      } else notePress(event);
    };
    addEventListener('click', onclick, { capture: true });
    return () => {
      clearTimeout(soon);
      removeEventListener('click', onclick, { capture: true });
      removeEventListener('player:follow', follows);
    };
  });
}
