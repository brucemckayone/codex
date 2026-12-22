/**
 * The org's own web app manifest (Codex-4mxee.10.5): Add to Home Screen on an
 * org's address installs the org, with its name, its brand colours and (when
 * its logo can serve as one) its icon. The platform keeps static/manifest.json.
 *
 * Cached as `static` only when it is the answer: an org that could not be read
 * is a 503, never a 404 for an org that exists, and a manifest whose icon read
 * failed goes uncached (`fresh`), so the icon comes back on the next ask.
 */
import { CACHE_PRESETS } from '@codex/constants';
import { dev } from '$app/environment';
import { orgManifest } from '$lib/org-app/app-icon';
import { createServerApi } from '$lib/server/api';
import { readOrgAppIconOutcome } from '$lib/server/org-app-icon';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({
  params,
  platform,
  cookies,
  fetch,
}) => {
  const api = createServerApi(platform, cookies);
  let failed = false;
  const org = await api.org.getPublicInfo(params.slug).catch(() => {
    failed = true;
    return null;
  });
  if (failed) {
    return new Response('Unavailable', {
      status: 503,
      headers: { 'Cache-Control': CACHE_PRESETS.fresh },
    });
  }
  if (!org) return new Response('Not found', { status: 404 });

  const { icon, failed: iconFailed } = await readOrgAppIconOutcome(
    org.logoUrl,
    { platform, fetch, local: dev }
  );
  const manifest = orgManifest(
    org,
    icon && { width: icon.width, height: icon.height }
  );
  return new Response(JSON.stringify(manifest), {
    headers: {
      'Content-Type': 'application/manifest+json',
      'Cache-Control': iconFailed ? CACHE_PRESETS.fresh : CACHE_PRESETS.static,
    },
  });
};
