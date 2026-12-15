/**
 * The org's own web app manifest (Codex-4mxee.10.5): Add to Home Screen on an
 * org's address installs the org, with its name, its brand colours and (when
 * its logo can serve as one) its icon. The platform keeps static/manifest.json.
 */
import { CACHE_PRESETS } from '@codex/constants';
import { dev } from '$app/environment';
import { orgManifest } from '$lib/org-app/app-icon';
import { createServerApi } from '$lib/server/api';
import { readOrgAppIcon } from '$lib/server/org-app-icon';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({
  params,
  platform,
  cookies,
  fetch,
}) => {
  const api = createServerApi(platform, cookies);
  const org = await api.org.getPublicInfo(params.slug).catch(() => null);
  if (!org) return new Response('Not found', { status: 404 });

  const icon = await readOrgAppIcon(org.logoUrl, {
    platform,
    fetch,
    local: dev,
  });
  const manifest = orgManifest(
    org,
    icon && { width: icon.width, height: icon.height }
  );
  return new Response(JSON.stringify(manifest), {
    headers: {
      'Content-Type': 'application/manifest+json',
      'Cache-Control': CACHE_PRESETS.static,
    },
  });
};
