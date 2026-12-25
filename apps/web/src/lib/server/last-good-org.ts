/**
 * The last good public details of each space, in this isolate's memory, for
 * when they cannot be read (Codex-r2i13).
 *
 * WHY. Every page of a space begins with this one read. When it failed or
 * took over ten seconds, the org layout went on with a leaner answer that has
 * no brand, no settings and no look; and when that failed as well, or nobody
 * was signed in to ask for it, the whole space answered 503. Its name and its
 * colours were known here a moment before.
 *
 * WHAT. An answer that is whole is kept. A read that fails, or that says a
 * part of it is missing (`partial`), is answered by the kept one, for up to an
 * hour, and says `partial` itself: no copy of that page is kept anywhere
 * (`front-copy`). "There is no such space" is an answer and no failure: it is
 * passed on, and what was kept goes.
 *
 * It is the opposite of `missing-org-slugs`, in memory for the same reasons,
 * and holds only what anybody may read: nobody's own facts.
 */
import { logger } from '$lib/observability';
import type { OrganizationData } from '$lib/types';
import { ApiError } from './errors';

export const KEEP_MS = 60 * 60 * 1000;
/** Spaces kept at once: an isolate lives long, and any host may ask for one. */
export const MOST = 100;

const kept = new Map<string, { org: OrganizationData; at: number }>();

function keep(slug: string, org: OrganizationData): void {
  // Put in anew, so the first in the map is always the one read longest ago.
  kept.delete(slug);
  kept.set(slug, { org: structuredClone(org), at: Date.now() });
  if (kept.size <= MOST) return;
  const oldest = kept.keys().next().value;
  if (oldest !== undefined) kept.delete(oldest);
}

function lastGood(slug: string): OrganizationData | null {
  const held = kept.get(slug);
  if (!held) return null;
  if (Date.now() - held.at > KEEP_MS) {
    kept.delete(slug);
    return null;
  }
  return { ...structuredClone(held.org), partial: true };
}

/** The worker ran and said so; a bare 404 is only a route that is not there. */
const isNoSuchOrg = (error: unknown): boolean =>
  ApiError.isApiError(error) &&
  error.status === 404 &&
  error.code === 'NOT_FOUND';

/** Read a space's public details, or stand on the last good ones. */
export async function orLastGoodOrg(
  slug: string,
  read: () => Promise<OrganizationData>
): Promise<OrganizationData> {
  try {
    const org = await read();
    if (org?.partial) return lastGood(slug) ?? org;
    if (org?.id) keep(slug, org);
    return org;
  } catch (error) {
    if (isNoSuchOrg(error)) kept.delete(slug);
    const org = lastGood(slug);
    if (!org) throw error;
    logger.warn('Org public info not read: the last good answer stands in', {
      slug,
      status: ApiError.isApiError(error) ? error.status : undefined,
      error: error instanceof Error ? error.message : String(error),
    });
    return org;
  }
}

/** Test seam: drop everything that was kept. */
export function forgetGoodOrgs(): void {
  kept.clear();
}
