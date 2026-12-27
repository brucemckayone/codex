/**
 * CINEMA, AND THE WHOLE SCREEN. They are two different things:
 *
 *   cinema   a film, on a computer: still the page, gone dark. The film is as
 *            wide as there is room for, with its title and what comes after
 *            under it, and the page scrolls.
 *   full     the film and nothing else, on the whole display; for a
 *            recording, the spiral.
 *
 * The stage fills the window by itself (`styles/player.css` goes by
 * `<html data-room>`), so a recording has it on an iPhone too. Where the
 * browser has a full screen of its own, that comes on top.
 *
 * When Up next moves on to its page, the next stage takes over the same room.
 */
import { flushSync } from 'svelte';
import { reducedMotion } from '$lib/motion/view-transition';
import { isUnder } from './over';

export type Room = 'cinema' | 'full';

interface Standing {
  el: HTMLElement;
  /** A film grows from where it is; the spiral moves by itself. */
  film: boolean;
}

/** How long an empty room waits for the page of the next piece, at most. */
const HOLD_MS = 10_000;
const GROW_MS = 420;

let is: Room | null = null;
/**
 * The same, for what draws by it. Everything here goes by the plain one: a
 * stage stands in an effect, which would otherwise begin again with each
 * change of room, and in its end Svelte says what a state was BEFORE.
 */
let shown = $state<Room | null>(null);
let stage: Standing | null = null;
/** The page of the next piece, once Up next has said which: the room is for that one. */
let awaited: string | null = null;
/** The room is empty, and waits for this page. */
let waits = $state<string | null>(null);
/** Ends the waiting. */
let ends: AbortController | null = null;
/** Puts the page as it was. */
const undo: (() => void)[] = [];

const root = () => document.documentElement;
const layoutOf = (el: Element) => el.closest<HTMLElement>('.org-layout');

/** Everything beside the stage steps back, at every level up to the layout. */
function alone(el: HTMLElement): void {
  const layout = layoutOf(el);
  for (
    let at: HTMLElement | null = el;
    at && at !== layout;
    at = at.parentElement
  ) {
    for (const beside of at.parentElement?.children ?? []) {
      if (beside === at || !(beside instanceof HTMLElement) || beside.inert) {
        continue;
      }
      // Up next stands open beside it, on the whole screen too.
      if (beside.dataset.overRoom !== undefined) continue;
      beside.inert = true;
      undo.push(() => {
        beside.inert = false;
      });
    }
  }
}

function dress(): void {
  for (const one of undo.splice(0)) one();
  if (is) root().dataset.room = is;
  else delete root().dataset.room;
  // In cinema the page's own ground is dark: `../lands.ts` asks `room.is`.
  if (stage && is === 'full') alone(stage.el);
}

/** The browser's own full screen, asked for in the press. */
async function whole(film: boolean): Promise<void> {
  try {
    if (is === 'full') {
      if (document.fullscreenElement) return;
      await root().requestFullscreen?.({ navigationUI: 'hide' });
      // A film is wide: a phone that can turns by itself.
      const turn = screen.orientation as
        | (ScreenOrientation & { lock?: (way: string) => Promise<void> })
        | undefined;
      if (film) await turn?.lock?.('landscape');
    } else if (document.fullscreenElement) await document.exitFullscreen();
  } catch {
    // Not allowed here: it fills the window all the same.
  }
}

/**
 * An iPhone gives its full screen to a film alone, and draws it itself: that
 * turns with the phone and hides the browser, which filling the window cannot.
 */
function phonesOwn(el: HTMLElement): boolean {
  if (document.fullscreenEnabled || 'requestFullscreen' in root()) return false;
  const film = el.querySelector('video') as
    | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
    | null;
  if (!film?.webkitEnterFullscreen) return false;
  film.webkitEnterFullscreen();
  return true;
}

/** How wide a film's picture is in a box: whole in it, in its middle. */
const across = (box: DOMRect, shape: number) =>
  Math.min(box.width, box.height * shape);

/**
 * Picture to picture, not box to box: on a phone the page has the film's own
 * shape and the screen stands upright, and box to box would stretch it.
 */
function grow({ el, film }: Standing, from: DOMRect): void {
  if (!film || !el.animate || reducedMotion()) return;
  const to = el.getBoundingClientRect();
  if (!to.width || !from.width) return;
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  const { videoWidth, videoHeight } = el.querySelector('video') ?? {};
  const shape = videoWidth && videoHeight ? videoWidth / videoHeight : 16 / 9;
  const size = across(from, shape) / across(to, shape);
  // Back on the page it flies over the words; on the screen it is over all.
  const over = is === 'full' ? {} : { zIndex: 2 };
  el.animate(
    [
      { transform: `translate(${x}px, ${y}px) scale(${size})`, ...over },
      { transform: 'none', ...over },
    ],
    { duration: GROW_MS, easing: 'cubic-bezier(.3, .05, .15, 1)' }
  );
}

/** @param pulled Where a finger let it go, on the way out of the whole screen. */
function set(next: Room | null, pulled?: DOMRect): void {
  if (next === is || (next && !stage)) return;
  if (next === 'full' && stage?.film && phonesOwn(stage.el)) return;
  const from = pulled ?? stage?.el.getBoundingClientRect();
  is = shown = next;
  if (!next) taken();
  dress();
  void whole(stage?.film ?? false);
  if (next === 'cinema') scrollTo({ top: 0, behavior: 'instant' });
  flushSync();
  if (stage && from) grow(stage, from);
}

/** Somebody has come, or nobody is waited for any more. */
function taken(): void {
  awaited = waits = null;
  ends?.abort();
}

/**
 * Nobody stands in it, so it hears for itself that they want out, or have gone
 * somewhere else. That the next one will not come, `Next.svelte` says.
 */
function wait(page: string): void {
  waits = page;
  ends = new AbortController();
  const on = { signal: ends.signal };
  const end = () => set(null);
  const late = setTimeout(end, HOLD_MS);
  ends.signal.addEventListener('abort', () => clearTimeout(late));
  addEventListener('keydown', (event) => event.key === 'Escape' && end(), on);
  addEventListener('popstate', () => location.pathname !== page && end(), on);
  document.addEventListener(
    'fullscreenchange',
    () => !document.fullscreenElement && is === 'full' && end(),
    on
  );
}

export const room = {
  get is(): Room | null {
    return shown;
  },
  /** The page it waits for, with nobody in it; null while it does not. */
  get waits(): string | null {
    return waits;
  },
  set,
  toggle(what: Room): void {
    set(is === what ? null : what);
  },
  /** A stage is on the page. Returns how it goes. */
  stand(el: HTMLElement, film: boolean): () => void {
    const mine: Standing = { el, film };
    stage = mine;
    // Another page than the one it waited for: they went there themselves.
    const strange = awaited !== null && awaited !== location.pathname;
    taken();
    if (strange) set(null);
    // The room of the one before it: a recording has no cinema.
    if (is === 'cinema' && !film) set(null);
    else if (is) dress();

    const off = new AbortController();
    const on = { signal: off.signal };
    // Up next takes the page along (`global-player.svelte.ts`).
    addEventListener(
      'player:follow',
      (event) => {
        const { detail } = event as CustomEvent<string>;
        awaited = new URL(detail, location.href).pathname;
      },
      on
    );
    document.addEventListener(
      'fullscreenchange',
      () => {
        if (!document.fullscreenElement && is === 'full') set(null);
      },
      on
    );
    addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || !is || event.defaultPrevented) return;
        // A panel over it closes first.
        if (isUnder(el)) return;
        event.preventDefault();
        set(null);
      },
      on
    );

    return () => {
      off.abort();
      if (stage !== mine) return;
      stage = null;
      for (const one of undo.splice(0)) one();
      // The address is the next page's by now. Is it another, nobody will come.
      if (is && awaited === location.pathname) wait(awaited);
      else set(null);
    };
  },
};
