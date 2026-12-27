/**
 * Explore's own part of its load: where the org's look draws this page, that
 * page (`drawn`: the org's layout links its stylesheet by that name), and
 * whose it is (`shows`), so the page can give each what it asks for. For
 * somebody inside it is made from the org's sets; for somebody who has not
 * joined, from what the server read once (`visitor`, null for everybody else).
 * Signed in and not joined, on a move, the server does not know them for a
 * visitor, and this does: it asks for the same.
 * Everybody else has what the server load read, as before.
 *
 * Today's Explore asks its questions in its own words (`?type=`,
 * `?category=`, `?creator=`), and links to it are everywhere. A visitor keeps
 * them. Somebody inside is sent on, once, to the address that shows the same.
 */
import { error, redirect } from '@sveltejs/kit';
import { drawnPage } from '$lib/look/pages';
import { placeSets } from '$lib/org-copy/place-sets';
import * as m from '$paraglide/messages';
import type { PageLoad } from './$types';

/** Null when it could not be asked: the page then opens its address afresh. */
async function readAsVisitor(event: Parameters<PageLoad>[0]) {
  const { org } = await event.parent();
  const { readVisitorNow } = await import('./visitor.remote');
  return readVisitorNow({ id: org.id, slug: org.slug }).catch(() => null);
}

export const load: PageLoad = async (event) => {
  const { data } = event;
  const params = event.url.searchParams;
  // Nothing was read for a visitor on a move by somebody signed in.
  const asks = data.notRead && !data.visitor && !(await event.parent()).inside;
  const visits = asks || !!data.visitor;

  if (visits) {
    const drawn = await drawnPage(
      event,
      () => import('$lib/look/drawn/pages/ExploreVisit.svelte')
    );
    const visitor = data.visitor ?? (drawn ? await readAsVisitor(event) : null);
    if (drawn && visitor) {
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

  const drawn = visits
    ? null
    : await drawnPage(
        event,
        () => import('$lib/look/drawn/pages/Explore.svelte')
      );
  // Nothing was read for today's page (`notRead`), and this tab draws it: the
  // page opens its address afresh. Not here: a load also runs for a link that
  // somebody only passes over.
  if (!drawn) {
    // The brand page tries today's look on: its lists came beside the drawn page's.
    const beside = await data.today;
    if (data.today && !beside) error(503, m.drawn_pieces_failed());
    return {
      ...data,
      ...beside,
      shows: 'today' as const,
      drawn: null,
      visitor: null,
    };
  }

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
