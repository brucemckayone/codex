/**
 * The page as the org's look draws it, when it has one (`$lib/look/pages`):
 * read with the load, so the server draws it whole. Everything else is the
 * server load's, handed on untouched.
 */
import { drawnPage } from '$lib/look/pages';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
  const { data } = event;
  if (data.view === 'for-you') {
    const drawn = await drawnPage(
      event,
      () => import('$lib/look/drawn/pages/ForYou.svelte')
    );
    return { ...data, drawn };
  }
  const drawn = await drawnPage(
    event,
    () => import('$lib/look/drawn/pages/Front.svelte')
  );
  // The drawn front page is whole as it is sent, so it can be read with no
  // script, and the drawing is laid out once: the two lists today's page
  // streams are waited for. Both began with the reads it waited for anyway.
  const whole = drawn && {
    topics: await data.topics.catch(() => null),
    people: await data.people.catch(() => null),
  };
  return { ...data, drawn, whole };
};
