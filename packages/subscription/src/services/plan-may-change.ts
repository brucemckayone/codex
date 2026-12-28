/** When a membership can't be changed, whatever it would be changed to. */
import type { DatabaseClient } from '@codex/database';
import type { Subscription } from '@codex/database/schema';
import { refuseShutSpace } from '@codex/payments';
import { ConflictError } from '../errors';

/**
 * Refuse a tier change, and its preview, before any Stripe call:
 * - while a chargeback on one of the subscription's invoices is open
 *   (`disputedAt` set): its access and billing are paused until the dispute
 *   ends (Codex-2hxff.60). The context is sent to the client: nothing about
 *   the dispute itself;
 * - in a space that is closing, or has closed.
 */
export async function assertMayChange(
  db: Pick<DatabaseClient, 'select'>,
  { disputedAt, organizationId }: Subscription
): Promise<void> {
  if (disputedAt) {
    throw new ConflictError(
      'The plan cannot be changed while a payment dispute on this subscription is open.',
      { code: 'SUBSCRIPTION_DISPUTED', organizationId }
    );
  }
  await refuseShutSpace(db, organizationId);
}
