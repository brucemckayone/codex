/**
 * Isolate-local negative cache for slugs that definitively do not resolve.
 *
 * Moved here from the org layout's server load (Codex-4mxee.10.8) so a place
 * that reads its org without `parent()` (`$lib/server/org-place`) consults it
 * too, and a known-missing slug still costs no subrequest.
 *
 * The wildcard subdomain route is open-ended by design — ANY host reaches the
 * org layout — so an unknown slug is not an edge case. Under a subdomain scan
 * it is the majority of traffic: 6,937 Neon `/sql` calls in 24h against 239
 * real visits (Codex-kgrdp.20). Every probe used to walk the whole chain —
 * public info → organization-api → Neon → 404, then the auth fallback → Neon →
 * 404 again — and log at `error` on the way out.
 *
 * WHY MEMORY AND NOT KV. A KV-backed negative cache costs a WRITE per novel
 * slug, and KV's free tier allows 1,000 writes/day billed ACCOUNT-wide. A
 * scanner feeding random slugs would convert a read/DB problem into a
 * write-quota outage that also takes down the session cache and the rate
 * limiter — i.e. it would hand the attacker a cheaper weapon than the one
 * we're disarming. It would also be un-invalidatable: nothing in the
 * org-create path knows to clear a negative marker, so a slug probed a moment
 * before its org was created would keep 404-ing until the marker expired.
 * Module scope costs zero KV operations, zero subrequests and zero DB queries,
 * and a short TTL self-heals.
 *
 * WHAT IT BUYS, HONESTLY. An isolate is not shared across colos, so this
 * absorbs a burst rather than deduplicating globally. That matches the traffic
 * being defended against: a scan lands repeatedly on a small number of
 * isolates, and each pays exactly one probe per slug per TTL window before
 * going free. The first probe per isolate still costs the honest price of
 * answering correctly.
 *
 * It holds slugs only: no person's facts.
 */
import { logger } from '$lib/observability';

const MISSING_SLUG_TTL_MS = 60_000;

/**
 * Hard bound on entries — random-slug scanning would otherwise grow the map
 * without limit inside a long-lived isolate. A negative cache is entirely
 * expendable, so eviction is deliberately crude: prune what has expired, then
 * drop the oldest insertions.
 */
const MISSING_SLUG_MAX_ENTRIES = 256;

/** slug → epoch ms at which its negative entry expires. */
const missingSlugExpiry = new Map<string, number>();

/**
 * Absorbed-probe counter, rolled up rather than logged per request.
 *
 * The old code emitted one `error`-level record per unknown slug, which is why
 * this route is the top source of production errors — a scan does not merely
 * cost subrequests, it costs log volume. One record per
 * {@link MISSING_SLUG_ROLLUP_EVERY} absorbed probes still tells an operator a
 * scan is in progress and being served for free, without reintroducing
 * per-request spam.
 */
const MISSING_SLUG_ROLLUP_EVERY = 100;
let missingSlugHits = 0;

export function isKnownMissingSlug(slug: string): boolean {
  const expiresAt = missingSlugExpiry.get(slug);
  if (expiresAt === undefined) return false;
  if (expiresAt > Date.now()) return true;
  missingSlugExpiry.delete(slug);
  return false;
}

/**
 * The org layout's check: a known-missing slug is counted as an absorbed probe
 * (and rolled up into the log), and answered true so the caller 404s.
 */
export function absorbKnownMissingSlug(slug: string): boolean {
  if (!isKnownMissingSlug(slug)) return false;
  missingSlugHits++;
  if (missingSlugHits % MISSING_SLUG_ROLLUP_EVERY === 0) {
    logger.warn('Org layout: absorbing unknown-slug probes', {
      absorbedProbes: missingSlugHits,
      distinctSlugs: missingSlugExpiry.size,
    });
  }
  return true;
}

export function rememberMissingSlug(slug: string): void {
  const now = Date.now();
  if (missingSlugExpiry.size >= MISSING_SLUG_MAX_ENTRIES) {
    for (const [key, expiresAt] of missingSlugExpiry) {
      if (expiresAt <= now) missingSlugExpiry.delete(key);
    }
    // Map iterates in insertion order, so the first key is the oldest.
    while (missingSlugExpiry.size >= MISSING_SLUG_MAX_ENTRIES) {
      const oldest = missingSlugExpiry.keys().next().value;
      if (oldest === undefined) break;
      missingSlugExpiry.delete(oldest);
    }
  }
  missingSlugExpiry.set(slug, now + MISSING_SLUG_TTL_MS);
}

/** Test seam: the org layout's `_resetMissingOrgSlugCache` calls it. */
export function resetMissingOrgSlugs(): void {
  missingSlugExpiry.clear();
  missingSlugHits = 0;
}
