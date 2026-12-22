/**
 * What a press on For you holds (Codex-4mxee.10.18 step 4): For you, drawn
 * from the org's sets as the page draws it. Read with For you's held page
 * (`for-you-held-page.ts`), apart from the other holds' (`hold-of.ts`), so a
 * place that cannot open For you never reads For you's view of the sets
 * (step 7).
 */
import { forYouOf } from '$lib/for-you/for-you-of';
import { picksMemoryIn } from '$lib/for-you/picks';
import type { FrameSets } from '$lib/org-copy/place-sets';
import { cookieIn } from '$lib/org-copy/sets';
import { plain } from './hold-of';
import type { Press } from './peek';
import type { ForYouHeld } from './piece-hold.svelte';

/** The frame's data For you is drawn from: the org, who you are, its sets. */
export interface ForYouFrame extends FrameSets {
  org: { id: string; slug: string; name: string };
  user: { name: string | null } | null;
}

/**
 * A plain press on a link to the org's address, from another place: For
 * you, drawn from the org's sets as the page draws it (`forYouOf`, with the
 * picks memory the browser's cookie carries, as the request does), or null
 * when the copy cannot draw it yet (the catalogue not held): then the move is
 * a plain one, and nothing is guessed. Its box is the place's, as it lies
 * with the page at its top (the router scrolls there when it lands).
 */
export function forYouHoldOf(
  link: Element,
  here: URL,
  press: Press,
  frame: ForYouFrame | null,
  place: Element | null,
  now: number
): ForYouHeld | null {
  if (
    !(link instanceof HTMLAnchorElement) ||
    !plain(press) ||
    !frame ||
    !place
  ) {
    return null;
  }
  const to = new URL(link.href, here);
  if (
    to.origin !== here.origin ||
    to.pathname !== '/' ||
    here.pathname === '/'
  ) {
    return null;
  }
  const view = forYouOf(frame.org, frame, {
    now: new Date().toISOString(),
    picksMemory: picksMemoryIn(cookieIn(document.cookie)),
  });
  if (!view) return null;
  const box = place.getBoundingClientRect();
  return {
    page: 'for-you',
    href: `${to.pathname}${to.search}`,
    view,
    org: frame.org,
    user: frame.user,
    box: { top: box.top + window.scrollY, left: box.left, width: box.width },
    at: now,
  };
}
