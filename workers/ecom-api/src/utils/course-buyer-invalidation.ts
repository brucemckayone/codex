/**
 * The cache bumps after a course subscription event (Codex-2pryk WP-6,
 * Codex-4mxee.10.7). Fire-and-forget: a KV failure is logged, never thrown.
 */

import {
  CacheType,
  invalidateUserLibrary,
  type VersionedCache,
} from '@codex/cache';
import type { ObservabilityClient } from '@codex/observability';
import type { HonoEnv } from '@codex/shared-types';
import type { CourseSubscriptionWebhookResult } from '@codex/subscription';

/**
 * The buyer's library version (their entitlement and enrolment changed), and
 * their subscription version at the course's organisation, as a membership
 * event bumps it: the web's subscription collection holds that org's
 * course-plan statuses for the payment dot and refreshes on this key, so the
 * dot goes when a retry is paid (Codex-4mxee.10.7). No result, or no
 * CACHE_KV: nothing.
 */
export function bumpCourseBuyerCaches(args: {
  kv: HonoEnv['Bindings']['CACHE_KV'];
  cache: VersionedCache | undefined;
  waitUntil: (promise: Promise<unknown>) => void;
  result: CourseSubscriptionWebhookResult | undefined;
  obs?: ObservabilityClient;
}): void {
  const { kv, cache, waitUntil, result, obs } = args;
  if (!result?.userId) return;
  const { userId, organizationId } = result;
  invalidateUserLibrary({ kv, waitUntil, userId, logger: obs });
  if (!cache || !organizationId) return;
  waitUntil(
    cache
      .invalidate(
        CacheType.COLLECTION_USER_SUBSCRIPTION(userId, organizationId)
      )
      .catch((error: unknown) => {
        obs?.warn('subscription-webhook: course subscription bump failed', {
          userId,
          organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
      })
  );
}
