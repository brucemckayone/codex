/**
 * A creator who sells in no space, and their pay: what they may see of it.
 *
 * How such a sale is split, waits for bank details and goes out is held by
 * `connect-release.test.ts` in ecom-api, on a real sale. A refund on real
 * Stripe payments is `12-purchase-refund-round-trip.test.ts`.
 */

import { closeDbPool, dbHttp, schema } from '@codex/database';
import {
  authFixture,
  expectSuccessResponse,
  httpClient,
  unwrapApiResponse,
} from '@codex/test-utils/e2e';
import { and, eq } from 'drizzle-orm';
import { afterAll, describe, expect, test } from 'vitest';
import { createScopedTestContext } from '../helpers/test-isolation';
import { WORKER_URLS } from '../helpers/worker-urls';

describe('Bi-party (orgless) payout flows', () => {
  afterAll(async () => {
    await closeDbPool();
  });

  test('creator /connect/me/status returns 200 with isConnected field', async () => {
    const ctx = createScopedTestContext();

    const { cookie: creatorCookie } = await authFixture.registerUser({
      email: ctx.email('creator-status'),
      password: 'SecurePassword123!',
      name: ctx.name('Creator Status'),
      role: 'creator',
    });

    // GET /connect/me/status — no Connect account yet → isConnected=false
    const statusResponse = await httpClient.get(
      `${WORKER_URLS.ecom}/connect/me/status`,
      {
        headers: {
          Cookie: creatorCookie,
          Origin: WORKER_URLS.ecom,
        },
      }
    );
    await expectSuccessResponse(statusResponse);
    const statusData = await statusResponse.json();
    const status = unwrapApiResponse(statusData);

    // Shape contract: must have isConnected boolean
    expect(typeof status.isConnected).toBe('boolean');
    // Fresh creator has no Connect account → not connected
    expect(status.isConnected).toBe(false);
  }, 60_000);

  test('creator cannot read another creator payouts via /me/payouts (IDOR prevention)', async () => {
    const ctx = createScopedTestContext();

    const { cookie: creatorACookie, user: creatorA } =
      await authFixture.registerUser({
        email: ctx.email('creator-a'),
        password: 'SecurePassword123!',
        name: ctx.name('Creator A'),
        role: 'creator',
      });
    const { user: creatorB } = await authFixture.registerUser({
      email: ctx.email('creator-b'),
      password: 'SecurePassword123!',
      name: ctx.name('Creator B'),
      role: 'creator',
    });

    // Seed a real payout row for creator B so there is concrete data to
    // potentially leak. Uses status='pending' (no stripeTransferId or
    // stripeChargeId required by the DB CHECK constraint for pending rows).
    await dbHttp.insert(schema.payouts).values({
      userId: creatorB.id,
      organizationId: null,
      purchaseId: null,
      amountCents: 500,
      payoutType: 'creator_payout',
      status: 'pending',
      reason: 'connect_not_ready',
      sourceType: 'purchase',
    });

    // Fetch creator B's seeded payout row ID so we can assert A doesn't see it
    const [bPayoutRow] = await dbHttp
      .select({ id: schema.payouts.id, userId: schema.payouts.userId })
      .from(schema.payouts)
      .where(
        and(
          eq(schema.payouts.userId, creatorB.id),
          eq(schema.payouts.amountCents, 500)
        )
      )
      .limit(1);
    expect(bPayoutRow).toBeDefined();
    expect(bPayoutRow?.userId).toBe(creatorB.id);

    // Creator A fetches /me/payouts — must NOT contain creator B's row
    const aResponse = await httpClient.get(
      `${WORKER_URLS.ecom}/subscriptions/me/payouts`,
      {
        headers: {
          Cookie: creatorACookie,
          Origin: WORKER_URLS.ecom,
        },
      }
    );
    await expectSuccessResponse(aResponse);
    const aData = await aResponse.json();
    expect(aData.items).toBeDefined();
    expect(Array.isArray(aData.items)).toBe(true);

    // IDOR assertion: creator A must not see creator B's payout row
    const leak = aData.items.find(
      (p: { id?: string; userId?: string }) =>
        p.id === bPayoutRow?.id || p.userId === creatorB.id
    );
    expect(leak).toBeUndefined();

    // All items returned to creator A must belong to creator A
    for (const item of aData.items as Array<{ userId?: string }>) {
      expect(item.userId).toBe(creatorA.id);
    }

    // Unauthenticated request must be rejected
    const unauthResponse = await httpClient.get(
      `${WORKER_URLS.ecom}/subscriptions/me/payouts`,
      {
        headers: {
          Origin: WORKER_URLS.ecom,
        },
      }
    );
    expect(unauthResponse.status).toBe(401);
  }, 60_000);
});
