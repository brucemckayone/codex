/**
 * A portal's monthly and yearly price, beside the service that writes it: who
 * may write it, how a half-made change is undone at Stripe, and that nobody is
 * sent to pay it for a portal that was deleted just then.
 */
import {
  type DatabaseClient,
  isTheMakers,
  isTheMakersNow,
} from '@codex/database';
import { courses } from '@codex/database/schema';
import { NotFoundError, PortalInMakerError } from '@codex/service-errors';
import { and, eq, isNull } from 'drizzle-orm';
import type { WaitDeps } from './course-billing-wait';
import { platformWriteMetadata } from './pending-price-change';

type Tx = Parameters<Parameters<DatabaseClient['transaction']>[0]>[0];

/**
 * A portal published from the portal maker has its prices written there. Asked
 * before anything is made in Stripe.
 *
 * @throws {PortalInMakerError}
 */
export async function builderSetsPrices(
  db: DatabaseClient,
  organizationId: string,
  courseId: string
): Promise<void> {
  if (await isTheMakers(db, organizationId, courseId))
    throw new PortalInMakerError(courseId);
}

/** And again where the row is written: a first publish may have come between. */
export async function builderWritesPrices(
  tx: Tx,
  organizationId: string,
  courseId: string
): Promise<void> {
  if (await isTheMakersNow(tx, organizationId, courseId))
    throw new PortalInMakerError(courseId);
}

/**
 * After a checkout is reserved and before its page is made. A portal isn't
 * deleted while one is reserved (`removePortal`, @codex/access), so it is this
 * one, deleted before the reservation was written, that is looked for.
 *
 * @throws {NotFoundError}
 */
export async function stillThere(
  db: DatabaseClient,
  courseId: string
): Promise<void> {
  const [course] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), isNull(courses.deletedAt)))
    .limit(1);
  if (!course) throw new NotFoundError('Course not found', { courseId });
}

/**
 * Best-effort undo of a Stripe price swap after the DB write failed: archive
 * what we created, un-archive what we archived.
 *
 * Deliberately swallows its own failures — it runs on an error path where the
 * caller is about to rethrow the real cause, and a cleanup failure must not
 * mask it. Each failure is logged individually so a genuinely diverged plan is
 * still discoverable, and one bad call does not abort the rest of the undo.
 */
export async function undoPlanPrices(
  on: Pick<WaitDeps, 'stripe' | 'obs'>,
  {
    courseId,
    created,
    archived,
  }: {
    courseId: string;
    created: readonly string[];
    archived: readonly string[];
  }
): Promise<void> {
  const put = (id: string, active: boolean, failed: string) =>
    on.stripe.prices
      .update(id, { active, metadata: platformWriteMetadata() })
      .catch((err) =>
        on.obs.error(failed, {
          courseId,
          stripePriceId: id,
          error: err instanceof Error ? err.message : String(err),
        })
      );
  await Promise.all([
    ...created.map((id) =>
      put(id, false, 'Failed to archive new course price during rollback')
    ),
    ...archived.map((id) =>
      put(id, true, 'Failed to restore archived course price during rollback')
    ),
  ]);
}
