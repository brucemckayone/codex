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
 * `null`: the platform's icon stands in and the You page says less. A caller
 * that caches its answer reads `readOrgAppIconOutcome`, which tells the two
 * apart: only a definite "no icon" may be cached as one.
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
  return (await readOrgAppIconOutcome(logoUrl, options)).icon;
}

/**
 * What reading the logo as an icon came to: the icon; none, for certain (no
 * logo, or one that cannot serve as an icon); or none because the read
 * failed (`failed`), which says nothing about the logo.
 */
export type OrgAppIconOutcome =
  | { icon: OrgAppIconBytes; failed: false }
  | { icon: null; failed: boolean };

export async function readOrgAppIconOutcome(
  logoUrl: string | null | undefined,
  options: ReadOptions
): Promise<OrgAppIconOutcome> {
  const none = { icon: null, failed: false } as const;
  if (!logoUrl) return none;
  try {
    const response = await readLogo(new URL(logoUrl), options);
    if (!response) return none;
    if (!response.ok) return { icon: null, failed: true };
    const bytes = new Uint8Array(await response.arrayBuffer());
    const size = pngSize(bytes);
    return size && servesAsIcon(size)
      ? { icon: { bytes, ...size }, failed: false }
      : none;
  } catch (error) {
    logger.warn('org-app-icon: logo read failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    return { icon: null, failed: true };
  }
}
