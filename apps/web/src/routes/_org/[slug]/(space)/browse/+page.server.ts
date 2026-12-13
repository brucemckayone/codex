/**
 * Browse (Codex-4mxee.6.1): the sidebar's and the dock's place opens the
 * kind view you were last in, or the first kind that has pieces. A visitor
 * gets Explore. Only ever a redirect.
 */
import { redirect } from '@sveltejs/kit';
import { createServerApi } from '$lib/server/api';
import { browseTarget, LAST_KIND_COOKIE } from '$lib/server/kind-view';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent, platform, cookies }) => {
  const { org, inside } = await parent();
  redirect(
    303,
    await browseTarget({
      api: createServerApi(platform, cookies),
      org: { id: org.id, slug: org.slug },
      inside,
      lastKind: cookies.get(LAST_KIND_COOKIE),
    })
  );
};
