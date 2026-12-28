/** What a space that is gone must leave behind in no cache. */
import {
  CacheType,
  invalidateOrgPublicCaches,
  VersionedCache,
} from '@codex/cache';
import type { ObservabilityClient } from '@codex/observability';
import type { MemberCacheCtx } from './cache-fanout';
import { invalidateOrgSlugCacheEntry } from './procedure/org-helpers';

/**
 * Clears a closed space's cached lists and its address, in `waitUntil`: its
 * config, stats and creators (by slug); its public content list and topics,
 * which content-api keeps under its id for up to 2 h; and the `slug -> id`
 * entry, whose own 24 h are far too long to rely on, so the freed address stops
 * resolving (Codex-kgrdp.23 defect 1). Never throws. The copy of its Front is
 * cleared apart (`purgeOrgFront`, or `requestFrontPurge` from another worker).
 */
export function forgetClosedSpace(
  ctx: MemberCacheCtx,
  space: { id: string; slug: string },
  obs?: ObservabilityClient
): void {
  const kv = ctx.env.CACHE_KV;
  if (!kv) return;
  const cache = new VersionedCache({
    kv,
    waitUntil: (promise) => ctx.executionCtx.waitUntil(promise),
    obs,
  });
  ctx.executionCtx.waitUntil(
    Promise.all([
      invalidateOrgPublicCaches(cache, space.slug),
      cache.invalidate(CacheType.COLLECTION_ORG_CONTENT(space.id)),
      cache.invalidate(CacheType.CATEGORIES(space.id)),
      invalidateOrgSlugCacheEntry(kv, space.slug),
    ]).catch(() => {})
  );
}
