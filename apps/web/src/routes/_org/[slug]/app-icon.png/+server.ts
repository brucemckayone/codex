/**
 * The org's home-screen icon (Codex-4mxee.10.5): its logo's PNG when the logo
 * can serve as an icon, otherwise the platform's touch icon. iOS reads this
 * (through the org layout's apple-touch-icon link), not the manifest's icons.
 *
 * Tracked with `git add -f`: the root .gitignore's `*.png` matches this folder.
 */
import { CACHE_PRESETS } from '@codex/constants';
import { redirect } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { createServerApi } from '$lib/server/api';
import { readOrgAppIcon } from '$lib/server/org-app-icon';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, platform, cookies, fetch, setHeaders }) => {
  const api = createServerApi(platform, cookies);
  const org = await api.org.getPublicInfo(params.slug).catch(() => null);
  const icon = org && (await readOrgAppIcon(org.logoUrl, { platform, fetch, local: dev }));
  setHeaders({ 'Cache-Control': CACHE_PRESETS.static });
  if (!icon) redirect(302, '/apple-touch-icon.png');
  return new Response(icon.bytes, { headers: { 'Content-Type': 'image/png' } });
};
