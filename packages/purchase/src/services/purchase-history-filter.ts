/**
 * The filters of a buyer's purchase history (`GET /purchases`), always
 * scoped to the buyer first. Its own module: purchase-service.ts is pinned
 * at its size (docs/architecture/rules.md#size).
 */

import { purchases } from '@codex/database/schema';
import type { PurchaseQueryInput } from '@codex/validation';
import { eq, type SQL } from 'drizzle-orm';

/**
 * The buyer's own purchases, narrowed by status, content and organisation
 * (Your membership's receipts, Codex-4mxee.10.7) when asked.
 */
export function purchaseHistoryConditions(
  customerId: string,
  filters: Pick<PurchaseQueryInput, 'status' | 'contentId' | 'organizationId'>
): SQL[] {
  return [
    eq(purchases.customerId, customerId),
    ...(filters.status ? [eq(purchases.status, filters.status)] : []),
    ...(filters.contentId ? [eq(purchases.contentId, filters.contentId)] : []),
    ...(filters.organizationId
      ? [eq(purchases.organizationId, filters.organizationId)]
      : []),
  ];
}
