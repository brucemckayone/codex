/**
 * The inside of a portal as the org's look draws it, when it has one
 * (`$lib/look/pages`). Everything else is the server load's, untouched.
 */
import { drawnPage } from '$lib/look/pages';
import type { PageLoad } from './$types';

export const load: PageLoad = async (event) => ({
  ...event.data,
  drawn: await drawnPage(
    event,
    () => import('$lib/look/drawn/pages/Portal.svelte')
  ),
});
