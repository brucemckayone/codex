/**
 * Browse (Codex-4mxee.6.1): the sidebar's and the dock's place opens the
 * kind view you were last in, or the first kind that has pieces. A visitor
 * gets Explore. Only ever a redirect.
 *
 * Straight to its place since part 10.9 (Codex-4mxee.10.9). It used to be a
 * server load: a move here asked `/browse/__data.json` for a redirect, then
 * `/watch` for its data, two round trips (0.7 s lost, perf/browser.html).
 * Now the browser answers it from what it holds: the last kind (its cookie,
 * written by the kind view) and which kinds have pieces (the catalogue's
 * copy), and the kind view it opens asks nothing either. On a first page the
 * server answers from the same two things: the cookie, read by the frame, and
 * the sets the frame brought.
 */
import { redirect } from '@sveltejs/kit';
import { browser } from '$app/environment';
import { ensureDrawn } from '$lib/org-copy/ensure-drawn';
import { placeSets } from '$lib/org-copy/place-sets';
import { browsePath, cookieIn, lastKindOf } from '$lib/org-copy/sets';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ parent, route }) => {
  const { org, inside, sets, setsLater, lastKind } = await parent();
  if (!inside) redirect(303, '/explore');
  // The kinds: the copy's, else the frame's, else the frame's stream.
  await ensureDrawn(org, route.id, { sets, setsLater });
  // The page's own cookie first (it moves on every kind visited), then what
  // the frame read on arrival (which also sees the old, httpOnly cookie).
  const last =
    (browser ? lastKindOf(cookieIn(document.cookie)) : undefined) ??
    lastKind ??
    undefined;
  redirect(
    303,
    browsePath(last, placeSets(org, { sets, setsLater }).now('catalogue'))
  );
};
