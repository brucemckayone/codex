/**
 * The cache bumps after a course subscription event (Codex-2pryk WP-6,
 * Codex-4mxee.10.7). Fire-and-forget: a KV failure is logged, never thrown.
 */

import type { VersionedCache } from '@codex/cache';
import type { ObservabilityClient } from '@codex/observability';
import type { HonoEnv } from '@codex/shared-types';
import {
  type CourseSubscriptionWebhookResult,
  invalidateForUser,
} from '@codex/subscription';

/**
 * The buyer's library version (their entitlement and enrolment changed), and
 * their subscription version at the course's organisation, as a membership
 * event bumps it (`invalidateForUser`): the web's subscription collection
 * holds that org's course-plan statuses for the payment dot and refreshes on
 * this key, so the dot goes when a retry is paid (Codex-4mxee.10.7). No
 * result, or no CACHE_KV: nothing.
 */
export function bumpCourseBuyerCaches(args: {
  kv: HonoEnv['Bindings']['CACHE_KV'];
  cache: VersionedCache | undefined;
  waitUntil: (promise: Promise<unknown>) => void;
  result: CourseSubscriptionWebhookResult | undefined;
  obs?: ObservabilityClient;
}): void {
  const { kv, cache, waitUntil, result, obs } = args;
  if (!kv || !cache || !result?.userId) return;
  invalidateForUser(
    cache,
    waitUntil,
    {
      userId: result.userId,
      orgId: result.organizationId || undefined,
      reason: 'course_subscription',
    },
    { logger: obs }
  );
}
