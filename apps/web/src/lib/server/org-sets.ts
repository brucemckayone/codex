/**
 * The org's sets, read on the server (Org Home part 10.9, Codex-4mxee.10.9):
 * THE ONE PLACE in the web app that asks for the catalogue and for your
 * standing here (the lead's decision on the design's fourth open point: one
 * place in the web app, no new endpoint).
 *
 * Two callers, one reading:
 * - the org layout, on arrival: the sets ride along with the frame, so the
 *   first page is drawn complete and every move after it is drawn from the
 *   browser's copy (`$lib/org-copy`);
 * - the refresh (`$lib/remote/org-sets.remote`), when a version moved: only
 *   the set that moved is read again.
 *
 * Every read goes through the request's memoised api (`request-reads`,
 * part 10.8), so the standing shares the frame's own reads of who you are
 * (the subscription, the membership and the follow the inside check asks)
 * instead of asking again. The catalogue is the public list's own KV-cached
 * pages, the same slots every visitor reads.
 *
 * And the versions the browser checks its copy against: the KV version keys
 * the workers move when the data under them changes.
 */
import type { KVNamespace } from '@cloudflare/workers-types';
import { CacheType, VersionedCache } from '@codex/cache';
import type { PieceType } from '$lib/kinds/filters';
import { KIND_ROUTES } from '$lib/kinds/view';
import { logger } from '$lib/observability';
import type {
  OrgCatalogue,
  OrgSetName,
  OrgSets,
  PiecesRead,
} from '$lib/org-copy/sets';
import type { createServerApi } from './api';
import { readAccess, readEveryPiece, readTopics } from './kind-view';

type Api = ReturnType<typeof createServerApi>;

const TYPES = Object.values(KIND_ROUTES) as PieceType[];

/** One kind's every piece, up to the kind view's cap; a failure is that kind's alone. */
function readKind(
  api: Api,
  orgId: string,
  type: PieceType
): Promise<PiecesRead> {
  return readEveryPiece(api, { orgId, contentType: type }).then(
    (value): PiecesRead => ({ ok: true, ...value }),
    (error: unknown): PiecesRead => {
      logger.warn('Org sets: a kind was not read', {
        orgId,
        type,
        error: error instanceof Error ? error.message : String(error),
      });
      return { ok: false };
    }
  );
}

/** The catalogue: the three kinds and the topics, in parallel. */
export async function readCatalogue(
  api: Api,
  orgId: string
): Promise<OrgCatalogue> {
  const [kinds, topics] = await Promise.all([
    Promise.all(TYPES.map((type) => readKind(api, orgId, type))),
    readTopics(api, orgId),
  ]);
  return {
    kinds: Object.fromEntries(
      TYPES.map((type, i) => [type, kinds[i]])
    ) as Record<PieceType, PiecesRead>,
    topics,
  };
}

/** The sets asked for (both by default), each read once, with the time they were read. */
export async function readOrgSets(
  api: Api,
  orgId: string,
  parts: readonly OrgSetName[] = ['catalogue', 'standing']
): Promise<Partial<OrgSets> & Pick<OrgSets, 'orgId' | 'at'>> {
  const at = Date.now();
  const [catalogue, standing] = await Promise.all([
    parts.includes('catalogue') ? readCatalogue(api, orgId) : undefined,
    parts.includes('standing') ? readAccess(api, orgId) : undefined,
  ]);
  return {
    orgId,
    at,
    ...(catalogue ? { catalogue } : {}),
    ...(standing ? { standing } : {}),
  };
}

/**
 * The version keys the browser's copy and the frame are checked against, by
 * what each moves. Built from the same `CacheType` builders the workers
 * invalidate, so a key here is exactly the key a writer bumps.
 */
export function orgVersionKeys(
  org: { id: string; slug: string },
  userId?: string
): Record<string, string> {
  return {
    pieces: CacheType.COLLECTION_ORG_CONTENT(org.id),
    topics: CacheType.CATEGORIES(org.id),
    portals: CacheType.COLLECTION_ORG_JOURNEYS(org.id),
    people: CacheType.COLLECTION_ORG_CREATORS(org.slug),
    // The plans' own signal: a tier write puts the list into its slot without
    // moving the org's version, so it bumps this (Codex-4mxee.10.9).
    plans: CacheType.COLLECTION_ORG_TIERS(org.id),
    // The org's public info (its brand, its settings) is cached by slug.
    config: org.slug,
    ...(userId
      ? {
          library: CacheType.COLLECTION_USER_LIBRARY(userId),
          subscription: CacheType.COLLECTION_USER_SUBSCRIPTION(userId, org.id),
        }
      : {}),
  };
}

/**
 * Read the versions from KV, keyed by the version key itself (the browser's
 * manifest stores them so). `{}` when KV is unavailable: no staleness check.
 * Moved here from the org layout (part 10.9), so the frame on arrival and the
 * tab-return check read the same keys.
 *
 * Never `org:config:{orgId}` (Codex-kgrdp.6): nothing ever bumps it. The org
 * worker caches the public info by SLUG, so its version is `{slug}`, which
 * `orgVersionKeys` reads as `config`.
 */
export async function readOrgVersions(
  platform: App.Platform | undefined,
  org: { id: string; slug: string },
  userId?: string
): Promise<Record<string, string | null>> {
  const versions: Record<string, string | null> = {};
  if (!platform?.env?.CACHE_KV) return versions;
  try {
    const cache = new VersionedCache({
      kv: platform.env.CACHE_KV as KVNamespace,
      waitUntil: platform.context
        ? (promise: Promise<unknown>) => platform.context.waitUntil(promise)
        : undefined,
    });
    const keys = Object.values(orgVersionKeys(org, userId));
    const results = await Promise.all(keys.map((k) => cache.getVersion(k)));
    keys.forEach((key, i) => {
      versions[key] = results[i] ?? null;
    });
  } catch {
    // Graceful degradation: versions stay empty, no staleness detection.
  }
  return versions;
}
