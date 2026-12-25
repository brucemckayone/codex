/**
 * Which move this is, and what travels in it: from the two routes, what was
 * pressed and what the two pages say about themselves. No page is touched
 * here.
 */
import type { Moving } from '$lib/motion/own-moves';

// ── Is it ours, and which way ─────────────────────────────────────────

/** Every page of the space. Not the studio, and not its previews. */
const SPACE = /^\/_org\/\[slug\]\/\(space\)(?!\/brand-preview)(?:\/|$)/;

export interface Which {
  back: boolean;
  /** A step within one page (a portal, from its home to a practice), so what is on both is the same thing. */
  within: boolean;
  /** The browser has moved the page itself (a swipe back on an iPhone). */
  seen: boolean;
}

/** Null when an end of it is not a page of the space: not ours. */
export function whichMove(
  navigation: Pick<Moving, 'from' | 'to' | 'type' | 'delta' | 'event'>
): Which | null {
  const { from, to, type, delta = 0, event } = navigation;
  // Optional chains: a first load and a hot update hand over less than the types say.
  if (!SPACE.test(from?.route?.id ?? '') || !SPACE.test(to?.route?.id ?? '')) {
    return null;
  }
  const popped = type === 'popstate';
  return {
    back: popped && delta < 0,
    within: !!from && !!to && pathOf(from.url) === pathOf(to.url),
    seen:
      popped &&
      (event as { hasUAVisualTransition?: boolean } | undefined)
        ?.hasUAVisualTransition === true,
  };
}

// ── What travels ──────────────────────────────────────────────────────

/**
 * What a page says about a thing on it that can travel:
 *
 *   data-travels="picture:piece/<id>"   a picture: cut to the other's shape on the way
 *   data-travels="words:piece/<id>"     words: the same words, at the other's size
 *   data-travels="drawing:portal/<id>"  a drawing (rings): only its size changes
 *
 * Two pages that carry the same mark have the same thing, and it goes from
 * the one to the other. That is all a page has to do: this file knows no page.
 */
export type How = 'picture' | 'words' | 'drawing';

export function howOf(mark: string | null | undefined): How | null {
  const how = /^(picture|words|drawing):./.exec(mark ?? '')?.[1];
  return (how as How | undefined) ?? null;
}

/** The first of each mark on either side, where both have it. */
export function pairs<A extends { mark: string }, B extends { mark: string }>(
  leaving: readonly A[],
  arriving: readonly B[]
): [A, B][] {
  const out: [A, B][] = [];
  const done = new Set<string>();
  for (const a of leaving) {
    if (done.has(a.mark)) continue;
    const b = arriving.find((one) => one.mark === a.mark);
    if (!b) continue;
    done.add(a.mark);
    out.push([a, b]);
  }
  return out;
}

/** An address as the ways to it are compared: its path, without a last slash. */
export const pathOf = (url: Pick<URL, 'pathname'>): string =>
  url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : url.pathname;

/** Within one page the query tells its places apart. */
export const placeOf = (url: Pick<URL, 'pathname' | 'search'>): string =>
  pathOf(url) + url.search;

/**
 * The same page can be opened from three rows. Which way in was pressed is
 * remembered by its place among them, so Back goes home to that one; if it is
 * not on the screen, to the first that is.
 */
export function wayBack<T>(
  ways: readonly T[],
  pressed: number | undefined,
  onScreen: (way: T) => boolean
): T | null {
  const same = pressed === undefined ? undefined : ways[pressed];
  if (same !== undefined && onScreen(same)) return same;
  return ways.find(onScreen) ?? null;
}

/** Words as they are compared: spacing, a last stop and capitals say nothing. */
export const plain = (words: string): string =>
  words
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,:]$/, '')
    .toLowerCase();
