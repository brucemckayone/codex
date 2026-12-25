/**
 * The org's look, read before the frame draws: today's frame needs nothing
 * (null), a look its stylesheets. Everything else is the server load's,
 * handed on untouched.
 */
import { drawnFrame } from '$lib/look/pages';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async (event) => ({
  ...event.data,
  look: await drawnFrame(event, event.data.org),
});
