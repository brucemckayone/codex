/**
 * The org's home-screen icon (Codex-4mxee.10.5): its logo's PNG when the logo
 * can serve as an icon, otherwise the platform's touch icon. iOS reads this
 * (through the org layout's apple-touch-icon link), not the manifest's icons.
 *
 * The answer is cached as `static` only when it is one: a failed read of the
 * org or its logo stands the platform's icon in uncached (`fresh`), so the
 * org's own comes back on the next ask.
 *
 * Tracked with `git add -f`: the root .gitignore's `*.png` matches this folder.
 */
import { CACHE_PRESETS } from '@codex/constants';
import { redirect } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { createServerApi } from '$lib/server/api';
import { readOrgAppIconOutcome } from '$lib/server/org-app-icon';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, platform, cookies, fetch, setHeaders }) => {
  const api = createServerApi(platform, cookies);
  let failed = false;
  const org = await api.org.getPublicInfo(params.slug).catch(() => {
    failed = true;
    return null;
  });
  const read = org
    ? await readOrgAppIconOutcome(org.logoUrl, { platform, fetch, local: dev })
    : null;
  setHeaders({
    'Cache-Control': failed || read?.failed ? CACHE_PRESETS.fresh : CACHE_PRESETS.static,
  });
  if (!read?.icon) redirect(302, '/apple-touch-icon.png');
  return new Response(read.icon.bytes, { headers: { 'Content-Type': 'image/png' } });
};
