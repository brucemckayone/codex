/**
 * An org's logo, read as its home-screen icon (Codex-4mxee.10.5).
 *
 * The logo is read only where the platform itself keeps it: the public CDN,
 * through its R2 binding (in production the web worker's own route shadows
 * those hosts, so a network fetch would loop back here), or the dev CDN on
 * localhost in dev. No other address is ever fetched, so a logo URL can never
 * make the server call somewhere it chose.
 *
 * A logo that cannot be an icon (see `servesAsIcon`), or any failed read, is
 * `null`: the platform's icon stands in and the You page says less.
 */
import { DOMAINS } from '@codex/constants';
import type { RequestEvent } from '@sveltejs/kit';
import { logger } from '$lib/observability';
import { pngSize, servesAsIcon } from '$lib/org-app/app-icon';
import { isPublicCdnHost, tryServeCdnAsset } from './cdn-proxy';

export interface OrgAppIconBytes {
  bytes: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
}

interface ReadOptions {
  platform: RequestEvent['platform'];
  fetch: typeof globalThis.fetch;
  /** True only in dev: the dev CDN on localhost may be fetched. */
  local: boolean;
}

async function readLogo(
  url: URL,
  { platform, fetch, local }: ReadOptions
): Promise<Response | null> {
  if (isPublicCdnHost(url.hostname)) {
    return tryServeCdnAsset({ url, request: new Request(url), platform });
  }
  if (local && url.hostname === DOMAINS.LOCAL) return fetch(url);
  return null;
}

export async function readOrgAppIcon(
  logoUrl: string | null | undefined,
  options: ReadOptions
): Promise<OrgAppIconBytes | null> {
  if (!logoUrl) return null;
  try {
    const response = await readLogo(new URL(logoUrl), options);
    if (!response?.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const size = pngSize(bytes);
    return size && servesAsIcon(size) ? { bytes, ...size } : null;
  } catch (error) {
    logger.warn('org-app-icon: logo read failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
