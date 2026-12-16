/**
 * Your membership (Codex-4mxee.10.7; home-you round U1/U2), inside the org:
 * your plan, changing or cancelling it, your card and your receipts, and your
 * portals' own plans, without leaving for the Revelations account pages.
 * Reached from You and from For you's welcome (Switch to yearly arrives with
 * `?change=year`, the yearly plan chosen).
 *
 * Inside only, as You: a visitor goes to the org's plans (`/pricing`). The
 * page is this person's money: never shared-cached, never stored
 * (`private, no-store`), and not for search engines (the page says noindex).
 * The org and who is inside come from this request (Codex-4mxee.10.8), never
 * `parent()`.
 */
import { redirect } from '@sveltejs/kit';
import { CACHE_HEADERS } from '$lib/server/cache';
import { loadMembershipPage } from '$lib/server/membership-page';
import { readPlace } from '$lib/server/org-place';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params,
  parent,
  locals,
  depends,
  platform,
  cookies,
  setHeaders,
  url,
}) => {
  const { api, org, inside, user } = await readPlace({
    params,
    locals,
    platform,
    cookies,
    depends,
    parent,
  });
  if (!inside || !user) redirect(303, '/pricing');
  setHeaders(CACHE_HEADERS.FRESH);
  return {
    ...(await loadMembershipPage(api, org.id)),
    /** For you's Switch to yearly: the yearly plan, chosen on arrival. */
    choose:
      url.searchParams.get('change') === 'year' ? ('year' as const) : null,
  };
};
