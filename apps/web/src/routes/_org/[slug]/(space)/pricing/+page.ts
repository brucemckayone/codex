/**
 * The plans as the org's look draws them, when it has them
 * (`$lib/look/pages`). Everything else is the server load's, untouched.
 */
import { drawnPage } from '$lib/look/pages';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => ({
  ...event.data,
  drawn: await drawnPage(
    event,
    () => import('$lib/look/drawn/pages/Plans.svelte')
  ),
});
