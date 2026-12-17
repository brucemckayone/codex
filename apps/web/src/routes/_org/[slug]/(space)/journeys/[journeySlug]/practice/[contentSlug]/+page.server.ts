/**
 * The old in-course practice address leads into the inside of its portal, at
 * that practice (Codex-4mxee.11.1). The page it showed (a playlist rail and a
 * working pane) is gone: the inside is the portal's one page now, with its
 * own path down the side. Nothing is read here; the inside's own load runs
 * every gate (entry, the stream's view check, a disputed practice's notice).
 *
 * The address it leads to keeps any other query (a shared link's own), with
 * `at` set to this practice.
 */
import { redirect } from '@sveltejs/kit';
import { insideHref } from '$lib/portals/inside/address';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
  const to = new URL(insideHref(params.journeySlug, params.contentSlug), url);
  for (const [key, value] of url.searchParams) {
    if (key !== 'at') to.searchParams.append(key, value);
  }
  redirect(303, `${to.pathname}${to.search}`);
};
