/**
 * Entitlement + enrollment WRITE seam (Codex-2pryk · WP-6).
 *
 * The write side of the greenfield access core: on a completed course/content
 * acquisition these functions INSERT the `entitlements` grant row that the WP-2
 * resolver (`@codex/access` `entitlements-resolver.ts`) READS, closing the
 * buy → grant-written → resolver-grants round-trip.
 *
 * Placement: `@codex/purchase` is upstream of `@codex/subscription` (which
 * depends on it) and of `@codex/access`, so BOTH the one-off purchase path
 * (`PurchaseService`) and the course-subscription path (`CourseSubscriptionService`)
 * reuse ONE grant writer without a dependency cycle — `PurchaseService` cannot
 * import `@codex/access`, and duplicating money-adjacent inserts would drift.
 *
 * ## Idempotency
 * Every INSERT is `ON CONFLICT DO NOTHING` against the partial unique indexes
 * `uq_entitlement_live_content` / `uq_entitlement_live_course` (one LIVE grant
 * per user × resource × source). A Stripe webhook redelivery is therefore a
 * no-op, never a duplicate grant. The indexes are scoped to `revokedAt IS NULL`,
 * so a lawful re-purchase AFTER revocation still writes a fresh grant.
 *
 * ## Auto-enrollment (D-G)
 * A course grant also creates a `course_enrollments` side-record (idempotent via
 * `uq_course_enrollment_user_course`). Enrollment is NOT a gate — `canEnterCourse`
 * gates on the entitlement — it is the library/progress shelf, so it is written
 * best-effort alongside the grant, in the SAME transaction where one is passed.
 */

import type { DatabaseClient } from '@codex/database';
import { courseEnrollments, entitlements } from '@codex/database/schema';
import type { StoredEntitlementSource } from '@codex/shared-types';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';

/**
 * A write-capable query client. Both the base `DatabaseClient` and a transaction
 * client expose `.insert` / `.update`, so a grant write runs identically under
 * either without an `as any` cast (mirrors the resolver's `AccessQueryClient`).
 */
type Tx = Parameters<Parameters<DatabaseClient['transaction']>[0]>[0];
export type EntitlementWriteClient = DatabaseClient | Tx;

/**
 * Grant a CONTENT entitlement for a completed one-off purchase (SPEC §6.2,
 * `source='content_purchase'`). Additive to the authoritative `contentAccess`
 * row + `verifyPurchase` — the resolver unions the two, so this is the
 * forward-compatible grant the resolver reads directly.
 *
 * `organizationId` is `null` for an orgless (bi-party) sale: a creator selling
 * their own content outside any organisation. It still writes its entitlement
 * (migration 0108 made the column nullable, Codex-2hxff.21).
 */
export async function writeContentPurchaseEntitlement(
  client: EntitlementWriteClient,
  params: {
    userId: string;
    organizationId: string | null;
    contentId: string;
    purchaseId: string;
  }
): Promise<void> {
  await client
    .insert(entitlements)
    .values({
      userId: params.userId,
      organizationId: params.organizationId,
      contentId: params.contentId,
      source: 'content_purchase',
      sourceRef: params.purchaseId,
    })
    .onConflictDoNothing();
}

/**
 * Grant a COURSE entitlement for a completed one-off course purchase (permanent,
 * `source='course_purchase'`) and auto-enroll (D-G).
 */
export async function writeCoursePurchaseEntitlement(
  client: EntitlementWriteClient,
  params: {
    userId: string;
    organizationId: string;
    courseId: string;
    purchaseId: string;
  }
): Promise<void> {
  await client
    .insert(entitlements)
    .values({
      userId: params.userId,
      organizationId: params.organizationId,
      courseId: params.courseId,
      source: 'course_purchase',
      sourceRef: params.purchaseId,
    })
    .onConflictDoNothing();
  await autoEnroll(client, {
    userId: params.userId,
    courseId: params.courseId,
    source: 'course_purchase',
  });
}

/**
 * Grant a COURSE entitlement for a course-specific subscription that grants
 * access (`source='course_subscription'`), or extend the one it holds, and
 * auto-enroll (D-G). Keyed by the subscription (`sourceRef`, Codex-2hxff.15):
 *
 * - Its live grant is extended to `expiresAt`, never shortened: Stripe does
 *   not order events, and a stale one carries an earlier period end.
 * - With none (a first activation, or an `unpaid` subscription paid again), a
 *   fresh grant is written. A live grant another of the buyer's subscriptions
 *   to the course left behind is revoked first: only one is live at a time and
 *   a duplicate never holds a grant, so that one has ended. Left in place, it
 *   would block this insert (one live grant per buyer, course and source) and
 *   take this buyer's access with it when its own late deletion arrives.
 *
 * `expiresAt` is the subscription's `currentPeriodEnd`: the stored grant is
 * fail-closed — if a renewal is missed the grant lapses on its own (the resolver
 * filters `expiresAt > now`), even before a `customer.subscription.deleted`
 * webhook lands.
 */
export async function writeCourseSubscriptionEntitlement(
  client: EntitlementWriteClient,
  params: {
    userId: string;
    organizationId: string | null;
    courseId: string;
    courseSubscriptionId: string;
    expiresAt: Date;
  }
): Promise<void> {
  const [extended] = await client
    .update(entitlements)
    .set({
      expiresAt: sql`GREATEST(${entitlements.expiresAt}, ${params.expiresAt.toISOString()}::timestamptz)`,
    })
    .where(
      and(
        eq(entitlements.source, 'course_subscription'),
        eq(entitlements.sourceRef, params.courseSubscriptionId),
        isNull(entitlements.revokedAt)
      )
    )
    .returning();
  if (!extended) {
    await client
      .update(entitlements)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(entitlements.userId, params.userId),
          eq(entitlements.courseId, params.courseId),
          eq(entitlements.source, 'course_subscription'),
          isNull(entitlements.revokedAt),
          sql`${entitlements.sourceRef} IS DISTINCT FROM ${params.courseSubscriptionId}`
        )
      );
    await client
      .insert(entitlements)
      .values({
        userId: params.userId,
        organizationId: params.organizationId,
        courseId: params.courseId,
        source: 'course_subscription',
        sourceRef: params.courseSubscriptionId,
        expiresAt: params.expiresAt,
      })
      .onConflictDoNothing();
  }
  await autoEnroll(client, {
    userId: params.userId,
    courseId: params.courseId,
    source: 'course_subscription',
  });
}

/**
 * Move the buyer's live course-subscription grant on to `expiresAt` (a won
 * dispute, whose paused billing voided the renewals that would have). No-op
 * when no live grant exists. Idempotent. The webhooks write or extend through
 * {@link writeCourseSubscriptionEntitlement}, keyed by the subscription.
 */
export async function refreshCourseSubscriptionEntitlementExpiry(
  client: EntitlementWriteClient,
  params: { userId: string; courseId: string; expiresAt: Date }
): Promise<void> {
  await client
    .update(entitlements)
    .set({ expiresAt: params.expiresAt })
    .where(
      and(
        eq(entitlements.userId, params.userId),
        eq(entitlements.courseId, params.courseId),
        eq(entitlements.source, 'course_subscription'),
        isNull(entitlements.revokedAt)
      )
    );
}

/**
 * Revoke a course subscription's live grant immediately (subscription deleted /
 * unpaid). Sets `revokedAt` so the resolver stops granting on the next read —
 * this is the hard cut-off for an access-reducing lifecycle event, distinct from
 * the soft `expiresAt` lapse used for missed renewals. Idempotent.
 *
 * Keyed by the subscription (`sourceRef`), not the buyer and course
 * (Codex-2hxff.15): a late deletion of an old subscription must leave the
 * grant of the buyer's new one alone.
 */
export async function revokeCourseSubscriptionEntitlement(
  client: EntitlementWriteClient,
  params: { courseSubscriptionId: string }
): Promise<void> {
  await client
    .update(entitlements)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(entitlements.source, 'course_subscription'),
        eq(entitlements.sourceRef, params.courseSubscriptionId),
        isNull(entitlements.revokedAt)
      )
    );
}

/**
 * Auto-create the `course_enrollments` side-record for a course grant (D-G).
 * Idempotent via `uq_course_enrollment_user_course`. Enrollment is the
 * library/progress shelf, NOT the access gate.
 *
 * Somebody may be recorded in it already, and the record then says the
 * strongest way in they have had: the member pages read `source` to know a
 * portal was bought.
 * - Bought wins over everything, a plan of the portal's own included, and
 *   nothing is ever said over it.
 * - Anything else is said only over `first_access`: a membership opened it,
 *   and they had been in (content-api).
 */
export async function autoEnroll(
  client: EntitlementWriteClient,
  params: {
    userId: string;
    courseId: string;
    source: StoredEntitlementSource;
  }
): Promise<void> {
  await client
    .insert(courseEnrollments)
    .values({
      userId: params.userId,
      courseId: params.courseId,
      source: params.source,
    })
    .onConflictDoUpdate({
      target: [courseEnrollments.userId, courseEnrollments.courseId],
      set: { source: params.source, updatedAt: new Date() },
      setWhere:
        params.source === 'course_purchase'
          ? ne(courseEnrollments.source, 'course_purchase')
          : eq(courseEnrollments.source, 'first_access'),
    });
}
