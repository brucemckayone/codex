/**
 * A person's own standing at one org, cached (Codex-4mxee.10.18 step 12).
 *
 * WHY. Every full load of an org's pages asks who the viewer is there before
 * its first byte (the web's inside gate): whether they follow the org and
 * whether they are a member. Both were read fresh from the database each
 * time, about 0.5 s on the local stack, while the org's public reads beside
 * them were KV hits.
 *
 * WHERE IT IS KEPT. Under the person's own version,
 * `COLLECTION_USER_LIBRARY(userId)`, with the org in the type
 * (`CacheType.PERSON_FOLLOWING(orgId)`, `PERSON_MEMBERSHIP(orgId)`): the user
 * id is in every key and the org id in its type, so one person's answer, or
 * one org's, is never another's. That version is the one the browser already
 * checks its copy of the person's standing against (web `orgVersionKeys`), so
 * the server's copy and the browser's go stale together.
 *
 * EVERY INPUT, WITH ITS WRITE. Each bumps the person's version once it has
 * committed, through `waitUntil`:
 *
 * - following, the person's `organization_followers` row at the org:
 *   - follow and unfollow: organization-api `POST`/`DELETE /followers`,
 *     awaited before they answer ({@link bumpPersonStanding}), as the
 *     follower's own page reads it again at once;
 *   - a new live subscription follows its org
 *     (`SubscriptionService.ensureSubscriptionDataPresent`): its callers end
 *     in `invalidateIfConfigured`, which bumps it (`invalidateForUser`).
 * - membership, the person's ACTIVE `organization_memberships` row at the
 *   org, its role and when it began:
 *   - invite, role change, removal: organization-api `members.ts`, the
 *     member's (`invalidateUserLibraryShared`);
 *   - an accepted ownership offer, and support reassigning an owner: both
 *     people (`invalidateMemberCaches`);
 *   - a subscriber's row, begun and ended (`upsertSubscriberMembership`,
 *     `endSubscription`): `invalidateForUser`;
 *   - an org's creation: a new org id, which nobody can have read before, so
 *     there is nothing to bump. Its owner's row is WRITTEN THROUGH instead
 *     ({@link writeCreatorMembership}): a read in the first moments after the
 *     commit has missed the row (web `membership-retry.ts`, Codex-jko8i), and
 *     cached, that miss would make the new owner a visitor until the TTL;
 *   - account deletion: the person's sessions go with it, so nothing reads
 *     their slots again.
 *
 * NOT CACHED. The ownership offer beside the membership: it turns on the
 * time and on the offerer's name, so `getMyMembership` reads it live whenever
 * there is a membership. Nor anything that decides access: a worker's policy
 * reads its own membership check (`checkOrganizationMembership`), never this.
 *
 * The TTL bounds a lost bump; it is never the invalidation.
 */
import { CacheType, VersionedCache } from '@codex/cache';
import type { ActiveMembership } from '@codex/organization';
import { type CachedReadContext, cachedRead } from './procedure/cached-read';

/** How long a person's standing is kept if a bump were ever lost: a bound, never the invalidation. */
export const PERSON_STANDING_TTL_S = 10 * 60;

/** A request's context, with the person it reads for. */
export interface PersonStandingContext extends CachedReadContext {
  user: { id: string };
}

/**
 * A slot's value is always an object: a stored `null` reads as "absent" and
 * would miss forever (`VersionedCache`), and most people are no member.
 */
interface FollowingSlot {
  following: boolean;
}
interface MembershipSlot {
  membership: ActiveMembership | null;
}

/** The version every slot of the person's is read under. */
function personVersion(userId: string): string {
  return CacheType.COLLECTION_USER_LIBRARY(userId);
}

/**
 * Whether the person follows the org, cache-aside. A failed cache read or
 * write falls back to `fetch`; a failed `fetch` caches nothing and its error
 * reaches the caller as it is.
 */
export async function readFollowing(
  ctx: PersonStandingContext,
  orgId: string,
  fetch: () => Promise<boolean>
): Promise<boolean> {
  const slot = await cachedRead<FollowingSlot>(
    ctx,
    personVersion(ctx.user.id),
    CacheType.PERSON_FOLLOWING(orgId),
    async () => ({ following: await fetch() }),
    { ttl: PERSON_STANDING_TTL_S }
  );
  return slot.following;
}

/** The person's active membership row at the org, or null, cache-aside as {@link readFollowing}. */
export async function readActiveMembership(
  ctx: PersonStandingContext,
  orgId: string,
  fetch: () => Promise<ActiveMembership | null>
): Promise<ActiveMembership | null> {
  const slot = await cachedRead<MembershipSlot>(
    ctx,
    personVersion(ctx.user.id),
    CacheType.PERSON_MEMBERSHIP(orgId),
    async () => ({ membership: await fetch() }),
    { ttl: PERSON_STANDING_TTL_S }
  );
  return slot.membership;
}

/**
 * Bump the person's version and WAIT until it is written: for a write the
 * person's own next request reads at once. The Front's follow re-runs the
 * page's load the moment the follow answers (`invalidate('app:auth')`), and a
 * bump still in flight then lets that load read the old slot, so the new
 * follower stays a visitor. Never throws (`VersionedCache.invalidate` logs a
 * failure), and the put is handed to `waitUntil` as well.
 */
export async function bumpPersonStanding(
  ctx: Pick<PersonStandingContext, 'env' | 'executionCtx' | 'obs'>,
  userId: string
): Promise<void> {
  const kv = ctx.env.CACHE_KV;
  if (!kv) return;
  await buildCache(ctx, kv).invalidate(personVersion(userId));
}

/**
 * Put a new org's owner row into its creator's slot, once the org has
 * committed and before its creation answers, so the creator's first read of
 * it is this and never the database's first moments (see the file's note).
 * Never throws: a failed write leaves the slot empty, and the first read
 * then fills it from the database as before.
 */
export async function writeCreatorMembership(
  ctx: PersonStandingContext,
  orgId: string,
  membership: ActiveMembership
): Promise<void> {
  const kv = ctx.env.CACHE_KV;
  if (!kv) return;
  const slot: MembershipSlot = { membership };
  await buildCache(ctx, kv).set(
    personVersion(ctx.user.id),
    CacheType.PERSON_MEMBERSHIP(orgId),
    slot,
    { ttl: PERSON_STANDING_TTL_S }
  );
}

/** A cache whose writes outlive the response, and whose failures are logged. */
function buildCache(
  ctx: Pick<PersonStandingContext, 'executionCtx' | 'obs'>,
  kv: NonNullable<PersonStandingContext['env']['CACHE_KV']>
): VersionedCache {
  const executionCtx = ctx.executionCtx;
  return new VersionedCache({
    kv,
    waitUntil: executionCtx
      ? (promise: Promise<unknown>) => executionCtx.waitUntil(promise)
      : undefined,
    obs: ctx.obs,
  });
}
