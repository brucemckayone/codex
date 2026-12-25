/**
 * The page as the org's look draws it, when it has one (`$lib/look/pages`):
 * read with the load, so the server draws it whole. Everything else is the
 * server load's, handed on untouched.
 */
import { drawnPage } from '$lib/look/pages';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => {
  const { data } = event;
  return {
    ...data,
    drawn:
      data.view === 'for-you'
        ? await drawnPage(
            event,
            () => import('$lib/look/drawn/pages/ForYou.svelte')
          )
        : null,
  };
};
