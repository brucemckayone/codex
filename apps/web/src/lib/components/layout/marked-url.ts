/**
 * The address the frame marks (Codex-4mxee.10.18; prototype H, M1 "Input
 * never waits"): where the person is going, from the moment they press and
 * before the next place has loaded, else where they are. So the tab they
 * pressed lights, and the dock's marker sets off, in the frame after the
 * press. The studio's sidebar marks the place it is loading the same way
 * (`StudioSidebar.isLoading`).
 *
 * Read it inside a `$derived`: both are `$app/state`'s reactive getters. A
 * press that goes nowhere (cancelled, or superseded) hands the mark back,
 * because `navigating.to` is cleared.
 */
import { navigating, page } from '$app/state';

/** Where a press is going while it loads, or null. */
export function pressedUrl(): URL | null {
  return navigating.to?.url ?? null;
}

export function markedUrl(): URL {
  return pressedUrl() ?? page.url;
}

/** Whether a link's `href` leads where `url` is (its path and its query). */
export function leadsTo(href: string, url: URL): boolean {
  const to = new URL(href, url);
  return to.pathname === url.pathname && to.search === url.search;
}
