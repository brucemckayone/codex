/**
 * A wrong address in a space: only ever "not found", so that the space's own
 * error page says it (`../+error.svelte`) and not the platform's, which has
 * another name on it. Which addresses come here is `params/address`.
 *
 * It has no server load: followed from inside the space, the browser answers
 * by itself.
 */
import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = () => {
  error(404, 'Page not found');
};
