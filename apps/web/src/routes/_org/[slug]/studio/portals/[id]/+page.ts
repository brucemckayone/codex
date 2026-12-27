import { redirect } from '@sveltejs/kit';
import { portalHref } from '$lib/portal-maker/row-words';
import type { PageLoad } from './$types';

/** A portal opens on its path. */
export const load: PageLoad = ({ params }) =>
  redirect(307, portalHref(params.id));
