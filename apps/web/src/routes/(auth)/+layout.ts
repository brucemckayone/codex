/**
 * Whether the space whose address this is draws these pages itself (its
 * look, `$lib/look/joining`). Null everywhere else, and then nothing of a
 * look is downloaded.
 */
import { joiningHere } from '$lib/look/joining';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ data, depends }) => ({
  ...data,
  joining: await joiningHere({ depends }, data.branding),
});
