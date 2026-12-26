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

/** How long an empty room waits for the page of the next piece. */
const HOLD_MS = 2600;
const GROW_MS = 420;

let is: Room | null = null;
/**
 * The same, for what draws by it. Everything here goes by the plain one: a
 * stage stands in an effect, which would otherwise begin again with each
 * change of room, and in its end Svelte says what a state was BEFORE.
 */
let shown = $state<Room | null>(null);
let stage: Standing | null = null;
let heldUntil = 0;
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
  dress();
  void whole(stage?.film ?? false);
  if (next === 'cinema') scrollTo({ top: 0, behavior: 'instant' });
  flushSync();
  if (stage && from) grow(stage, from);
}

export const room = {
  get is(): Room | null {
    return shown;
  },
  set,
  toggle(what: Room): void {
    set(is === what ? null : what);
  },
  /** A stage is on the page. Returns how it goes. */
  stand(el: HTMLElement, film: boolean): () => void {
    const mine: Standing = { el, film };
    stage = mine;
    // It has come: the room waits for nobody any more.
    heldUntil = 0;
    // The room of the one before it: a recording has no cinema.
    if (is === 'cinema' && !film) set(null);
    else if (is) dress();

    const off = new AbortController();
    const on = { signal: off.signal };
    // Up next takes the page along (`global-player.svelte.ts`).
    addEventListener(
      'player:follow',
      () => {
        heldUntil = performance.now() + HOLD_MS;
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
      const left = heldUntil - performance.now();
      if (left <= 0) set(null);
      else setTimeout(() => !stage && set(null), left);
    };
  },
};
