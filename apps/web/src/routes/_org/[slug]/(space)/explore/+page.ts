/**
 * Explore's own part of its load: where the org's look draws this page for
 * somebody inside, that page (`drawn`), over the org's sets. Everybody else
 * has what the server load read, as before.
 *
 * Today's Explore asks its questions in other words (`?type=`, `?category=`,
 * `?creator=`), and links to it are everywhere. There they are sent on, once,
 * to the address that shows the same.
 */
import { redirect } from '@sveltejs/kit';
import { browser } from '$app/environment';
import { drawnPage } from '$lib/look/pages';
import { placeSets } from '$lib/org-copy/place-sets';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
  const drawn = await drawnPage(
    event,
    () => import('$lib/look/drawn/pages/Explore.svelte')
  );
  if (!drawn) {
    // The server took it that the look draws this page, and this tab does
    // not: the look was saved while it stood open, or today's is being tried
    // on in the brand page. A whole document has everything today's page reads.
    if (event.data.notRead && browser) {
      location.assign(event.url.href);
      return new Promise<never>(() => {});
    }
    return { ...event.data, drawn };
  }

  const params = event.url.searchParams;
  const { fromToday } = await import('$lib/look/drawn/explore/choose');
  if (fromToday(params) !== null) {
    // A maker's name in the address is only known with the people.
    const { org, sets, setsLater } = await event.parent();
    const people = params.get('creator')
      ? (await placeSets(org, { sets, setsLater }).later('catalogue'))?.people
      : undefined;
    const to = fromToday(params, people?.ok ? people.value : []);
    if (to !== null) redirect(307, to);
  }
  return { ...event.data, drawn };
};
