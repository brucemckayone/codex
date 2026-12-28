/**
 * A creator and a space that agreed on a share: who may see what of it.
 *
 * That the next sale is split by the share they agreed on is held by
 * `agreed-share.integration.test.ts` in @codex/purchase, and that money which
 * waited goes out by `connect-release.test.ts` in ecom-api.
 */

import { closeDbPool, dbHttp, schema } from '@codex/database';
import {
  authFixture,
  expectSuccessResponse,
  httpClient,
  unwrapApiResponse,
} from '@codex/test-utils/e2e';
import { afterAll, describe, expect, test } from 'vitest';
import { createScopedTestContext } from '../helpers/test-isolation';
import { WORKER_URLS } from '../helpers/worker-urls';

describe('Tri-party (in-org agreement) payout flows', () => {
  afterAll(async () => {
    await closeDbPool();
  });

  test('GET /agreements/me returns active agreement for creator', async () => {
    const ctx = createScopedTestContext();

    const { cookie: ownerCookie, user: owner } = await authFixture.registerUser(
      {
        email: ctx.email('owner-me'),
        password: 'SecurePassword123!',
        name: ctx.name('Owner Me'),
        role: 'creator',
      }
    );

    const orgResponse = await httpClient.post(
      `${WORKER_URLS.organization}/api/organizations`,
      {
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
          Origin: WORKER_URLS.organization,
        },
        data: {
          name: ctx.name('Me-Org'),
          slug: ctx.slug(`me-org-${Date.now()}`),
          description: 'Agreement /me test org',
        },
      }
    );
    await expectSuccessResponse(orgResponse, 201);
    const organization = unwrapApiResponse(await orgResponse.json());

    const { cookie: creatorCookie, user: creator } =
      await authFixture.registerUser({
        email: ctx.email('creator-me'),
        password: 'SecurePassword123!',
        name: ctx.name('Creator Me'),
        role: 'creator',
      });

    await dbHttp.insert(schema.organizationMemberships).values({
      organizationId: organization.id,
      userId: creator.id,
      role: 'creator',
      status: 'active',
      invitedBy: owner.id,
    });

    // Propose + accept agreement
    const proposeResponse = await httpClient.post(
      `${WORKER_URLS.ecom}/agreements/propose?organizationId=${organization.id}`,
      {
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
          Origin: WORKER_URLS.ecom,
        },
        data: {
          creatorId: creator.id,
          revenueType: 'content_purchase',
          sharePercent: 6000,
          termMonths: 12,
          note: 'E2E /me test',
        },
      }
    );
    await expectSuccessResponse(proposeResponse, 201);
    const proposalId = unwrapApiResponse(await proposeResponse.json()).id;

    await httpClient.post(
      `${WORKER_URLS.ecom}/agreements/${proposalId}/accept`,
      {
        headers: {
          Cookie: creatorCookie,
          'Content-Type': 'application/json',
          Origin: WORKER_URLS.ecom,
        },
        data: {},
      }
    );

    // GET /agreements/me — creator should see their own agreement
    const meResponse = await httpClient.get(
      `${WORKER_URLS.ecom}/agreements/me`,
      {
        headers: {
          Cookie: creatorCookie,
          Origin: WORKER_URLS.ecom,
        },
      }
    );
    await expectSuccessResponse(meResponse);
    const meData = await meResponse.json();

    // Assert the response envelope shape explicitly before normalising.
    // The /agreements/me route follows the standard list envelope: { items: [...] }.
    // If the shape is wrong we want a loud failure, not silent empty-array behaviour.
    if (!meData.items && !meData.data) {
      throw new Error(
        `/agreements/me returned unexpected shape: ${JSON.stringify(meData)}`
      );
    }
    // Normalise: list endpoint returns { items: [...] }, single-item returns { data: {...} }
    const agreements = Array.isArray(meData.items)
      ? (meData.items as unknown[])
      : meData.data
        ? [meData.data]
        : [];
    expect(Array.isArray(agreements)).toBe(true);

    const myAgreement = agreements.find(
      (a: unknown) =>
        (a as { organizationId?: string }).organizationId === organization.id
    );
    expect(myAgreement).toBeDefined();
  }, 120_000);

  test('creator cannot see org-scoped /subscriptions/payouts (auth guard)', async () => {
    const ctx = createScopedTestContext();

    const { cookie: ownerCookie } = await authFixture.registerUser({
      email: ctx.email('owner-guard'),
      password: 'SecurePassword123!',
      name: ctx.name('Owner Guard'),
      role: 'creator',
    });

    const orgResponse = await httpClient.post(
      `${WORKER_URLS.organization}/api/organizations`,
      {
        headers: {
          Cookie: ownerCookie,
          'Content-Type': 'application/json',
          Origin: WORKER_URLS.organization,
        },
        data: {
          name: ctx.name('Guard Org'),
          slug: ctx.slug(`guard-org-${Date.now()}`),
          description: 'Auth guard test org',
        },
      }
    );
    await expectSuccessResponse(orgResponse, 201);
    const organization = unwrapApiResponse(await orgResponse.json());

    // A different user (not org owner/admin) tries to see org payouts
    const { cookie: outsiderCookie } = await authFixture.registerUser({
      email: ctx.email('outsider'),
      password: 'SecurePassword123!',
      name: ctx.name('Outsider'),
      role: 'creator',
    });

    const guardResponse = await httpClient.get(
      `${WORKER_URLS.ecom}/subscriptions/payouts?organizationId=${organization.id}`,
      {
        headers: {
          Cookie: outsiderCookie,
          Origin: WORKER_URLS.ecom,
        },
      }
    );
    // Outsider should be rejected: 403 (not org manager) or 400 (org context)
    expect([400, 403]).toContain(guardResponse.status);
  }, 60_000);
});
