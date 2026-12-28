/**
 * A space whose owner is closing it, or has closed it, sells nothing any more
 * (docs/payments/closing-a-space.md). Every door asks here: the plan checkouts,
 * a change of plan, taking one up again, and buying once.
 */
import { type DatabaseClient, shutSpace } from '@codex/database';
import { SpaceClosingError } from '@codex/service-errors';

/**
 * Throws `SPACE_CLOSING` when nothing may be joined, bought or changed there.
 * `'closing'` alone: the caller refuses what is closed by a rule of its own.
 */
export async function refuseShutSpace(
  db: Pick<DatabaseClient, 'select'>,
  organizationId: string | null,
  only?: 'closing'
): Promise<void> {
  const shut = await shutSpace(db, organizationId);
  if (shut && !(only && shut.closedAt)) throw new SpaceClosingError(shut);
}
