/**
 * What the held page reads and holds (`HeldPage.svelte`, which draws it):
 * each kind's held page, read apart and only where a place can open it
 * (`wantFor`, `wantOn`), and what a press on a link holds (`holdOf`). A
 * module of its own so its callers, and its tests, read it as typed code.
 */
import { flushSync, settled } from 'svelte';
import { listenForPresses, startWorldMove } from '$lib/motion/world-move';
import type { ForYouFrame } from '$lib/piece/for-you-hold';
import { heldPageOf, holdOf as holdFrom } from '$lib/piece/hold-of';
import type { Press } from '$lib/piece/peek';
import type { Held } from '$lib/piece/piece-hold.svelte';

/** Each kind's held page, as its module. */
interface Views {
  piece: typeof import('./PieceHeld.svelte');
  inside: typeof import('../portal-inside/InsideHeld.svelte');
  sales: typeof import('../portal-page/SalesHeld.svelte');
  'for-you': typeof import('../for-you/for-you-held-page');
}
type Page = keyof Views;
const READ: { [K in Page]: () => Promise<Views[K]> } = {
  piece: () => import('./PieceHeld.svelte'),
  inside: () => import('../portal-inside/InsideHeld.svelte'),
  sales: () => import('../portal-page/SalesHeld.svelte'),
  'for-you': () => import('../for-you/for-you-held-page'),
};

let views = $state.raw<Partial<Views>>({});
const reading: Partial<Record<Page, Promise<void>>> = {};
/** A kind's held page, read once; a failed read is asked again next time. */
function want<K extends Page>(kind: K) {
  reading[kind] ??= READ[kind]().then(
    (view) => {
      const next = { ...views };
      next[kind] = view;
      views = next;
    },
    () => {
      reading[kind] = undefined;
    }
  );
}

/** Read the held pages a press on these links could open (none in a picture: a held page is inert). */
export function wantFor(links: Iterable<Element>, here: URL, wide: boolean) {
  for (const link of links) {
    if (link.closest('[inert]')) continue;
    const kind = heldPageOf(link, here, wide);
    if (kind) want(kind);
  }
}

const allAsked = () =>
  (Object.keys(READ) as Page[]).every((kind) => reading[kind]);
let drawn: MutationObserver | null = null;
/**
 * Read the held pages the links on the page open (`near`), now and as
 * more are drawn: a part streamed in, a list read after the place, the
 * next place. So a tap, which comes to a link only as it presses it, is
 * held as a click is. Watched until every kind is asked for.
 */
export function wantOn(
  root: Document,
  near: string,
  at: () => { here: URL; wide: boolean }
) {
  const { here, wide } = at();
  wantFor(root.querySelectorAll(near), here, wide);
  if (drawn || allAsked()) return;
  drawn = new MutationObserver((records) => {
    const now = at();
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(near)) wantFor([node], now.here, now.wide);
        wantFor(node.querySelectorAll(near), now.here, now.wide);
      }
    }
    if (allAsked()) {
      drawn?.disconnect();
      drawn = null;
    }
  });
  drawn.observe(root, { childList: true, subtree: true });
}

/** Hidden while a move pictures the screen it leaves. */
let waiting = $state(false);
const gate = {
  hide: () => {
    waiting = true;
  },
  show: () => {
    waiting = false;
    flushSync();
    // what it draws a moment after (For you's parts, from what it holds)
    return settled();
  },
};
listenForPresses(flushSync);

/** What the held page draws: each kind's page read in so far, and whether a move hides it. */
export const heldPage = {
  get views(): Partial<Views> {
    return views;
  },
  get waiting(): boolean {
    return waiting;
  },
};

/** What a press on this link holds, once its kind's held page is in, or null: a plain move. */
export function holdOf(
  link: Element,
  here: URL,
  press: Press,
  on: Parameters<typeof holdFrom>[3] & {
    /** The frame For you is drawn from, or null outside an org's space. */
    frame: ForYouFrame | null;
  }
): Held | null {
  const kind = heldPageOf(link, here, on.wide);
  if (!kind) return null;
  const view = views[kind];
  if (!view) {
    want(kind);
    return null;
  }
  const held =
    'forYouHoldOf' in view
      ? view.forYouHoldOf(link, here, press, on.frame, on.place, on.now)
      : holdFrom(link, here, press, on);
  if (held) startWorldMove(held, link, gate);
  return held;
}
