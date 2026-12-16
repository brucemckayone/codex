/**
 * Purchase Routes
 *
 * Handles purchase listing and retrieval for authenticated customers.
 *
 * Endpoints:
 * - GET /purchases - List customer's purchases with pagination/filters
 * - GET /purchases/:id/receipt - Where its Stripe receipt is
 * - GET /purchases/:id - Get single purchase by ID
 *
 * Security:
 * - Requires authentication (user must be logged in)
 * - Scoped to customer's own purchases only
 * - Rate limited via standard API preset (100 req/min)
 *
 * Integration:
 * - PurchaseService - Queries purchases from database
 */

import type { BuyerPurchase } from '@codex/purchase';
import type { HonoEnv, PurchaseReceipt } from '@codex/shared-types';
import {
  createIdParamsSchema,
  purchaseQuerySchema,
  purchaseReceiptQuerySchema,
} from '@codex/validation';
import { PaginatedResult, procedure } from '@codex/worker-utils';
import { Hono } from 'hono';

// ============================================================================
// Routes
// ============================================================================

const purchases = new Hono<HonoEnv>();

/**
 * GET /purchases
 *
 * List customer's purchases with pagination and filters
 *
 * Query Parameters:
 * - page: Page number (default: 1)
 * - limit: Items per page (default: 20, max: 100)
 * - status: Filter by status (completed, refunded, failed)
 * - contentId: Filter by content ID
 * - organizationId: Filter to one organisation's (Codex-4mxee.10.7)
 *
 * Response (200):
 * {
 *   "items": [...purchases with content],
 *   "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
 * }
 *
 * Security:
 * - Requires authentication
 * - Only returns customer's own purchases
 *
 * Example:
 * GET /purchases?page=1&limit=20&status=completed
 */
purchases.get(
  '/',
  procedure({
    policy: { auth: 'required' },
    input: { query: purchaseQuerySchema },
    handler: async (ctx) => {
      const raw = await ctx.services.purchase.getPurchaseHistory(
        ctx.user.id,
        ctx.input.query
      );
      const result = ctx.services.purchase.formatPurchasesForClient(raw);
      return new PaginatedResult(result.items, result.pagination);
    },
  })
);

/**
 * GET /purchases/:id/receipt?organizationId=
 *
 * Where the purchase's Stripe receipt is (Your membership's receipts,
 * Codex-4mxee.10.7): `{ data: { receiptUrl } }`, the charge's own
 * `receipt_url`. The web redirects to it: `procedure()` answers in its
 * envelope, never with a redirect, and the browser never calls this worker
 * itself.
 *
 * Error Responses:
 * - 401: Not authenticated
 * - 404: Not the caller's, not that organisation's, no such purchase, or
 *   nothing was charged. One answer for all four: an id read from a URL
 *   never confirms that someone else's purchase exists.
 */
purchases.get(
  '/:id/receipt',
  procedure({
    // A Stripe read per call.
    policy: { auth: 'required', rateLimit: 'api' },
    input: {
      params: createIdParamsSchema(),
      query: purchaseReceiptQuerySchema,
    },
    handler: async (ctx): Promise<PurchaseReceipt> => {
      return await ctx.services.membershipBilling.getPurchaseReceipt(
        ctx.input.params.id,
        ctx.user.id,
        ctx.input.query.organizationId
      );
    },
  })
);

/**
 * GET /purchases/:id
 *
 * Get single purchase by ID
 *
 * Path Parameters:
 * - id: Purchase UUID
 *
 * Response (200):
 * {
 *   "data": { ...purchase }
 * }
 * The purchase as its buyer reads it: never the fee split, the agreements it
 * was paid under, `duplicateOfPurchaseId` or the dispute's Stripe id and
 * reason (Codex-kn94e; `BuyerPurchase`).
 *
 * Error Responses:
 * - 401 Unauthorized: Not authenticated
 * - 404 Not Found: Purchase doesn't exist, or belongs to another customer
 *
 * Security:
 * - Requires authentication
 * - Verifies purchase belongs to authenticated user
 *
 * Example:
 * GET /purchases/550e8400-e29b-41d4-a716-446655440000
 */
purchases.get(
  '/:id',
  procedure({
    policy: { auth: 'required' },
    input: { params: createIdParamsSchema() },
    handler: async (ctx): Promise<BuyerPurchase> => {
      return await ctx.services.purchase.getPurchase(
        ctx.input.params.id,
        ctx.user.id
      );
    },
  })
);

export default purchases;
