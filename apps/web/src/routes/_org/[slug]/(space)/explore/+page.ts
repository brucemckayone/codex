/**
 * Explore's own part of its load: where the org's look draws this page, that
 * page (`drawn`: the org's layout links its stylesheet by that name), and
 * whose it is (`shows`), so the page can give each what it asks for. For
 * somebody inside it is made from the org's sets; for somebody who has not
 * joined, from what the server read once (`visitor`, null for everybody else).
 * Everybody else has what the server load read, as before.
 *
 * Today's Explore asks its questions in its own words (`?type=`,
 * `?category=`, `?creator=`), and links to it are everywhere. A visitor keeps
 * them. Somebody inside is sent on, once, to the address that shows the same.
 */
import { redirect } from '@sveltejs/kit';
import { drawnPage } from '$lib/look/pages';
import { placeSets } from '$lib/org-copy/place-sets';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
  const { data } = event;
  const { visitor } = data;
  const params = event.url.searchParams;

  if (visitor) {
    const drawn = await drawnPage(
      event,
      () => import('$lib/look/drawn/pages/ExploreVisit.svelte')
    );
    if (drawn) {
      const { headOf } = await import('$lib/look/drawn/explore/visitor');
      const { total, creator, filters } = headOf(
        visitor.shelves,
        visitor.about,
        params
      );
      return {
        ...data,
        shows: 'visitor' as const,
        drawn,
        visitor,
        content: { ...data.content, total },
        creator,
        filters,
      };
    }
  }

  const drawn = visitor
    ? null
    : await drawnPage(
        event,
        () => import('$lib/look/drawn/pages/Explore.svelte')
      );
  // Nothing was read for today's page (`notRead`), and this tab draws it: the
  // page opens its address afresh. Not here: a load also runs for a link that
  // somebody only passes over.
  if (!drawn)
    return { ...data, shows: 'today' as const, drawn: null, visitor: null };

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
  return { ...data, shows: 'inside' as const, drawn };
};
