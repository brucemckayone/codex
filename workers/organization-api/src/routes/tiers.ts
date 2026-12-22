/**
 * Subscription Tier Management Endpoints
 *
 * RESTful API for managing subscription tiers within an organization.
 * Mounted at /api/organizations/:id/tiers
 *
 * Endpoints:
 * - POST   /                       - Create subscription tier (optionally copying another's items)
 * - GET    /                       - List tiers (public, no auth required)
 * - GET    /access-summary         - Per-tier film/course counts + gaps (studio)
 * - GET    /price-changes          - How the tiers' price changes are going (studio)
 * - PATCH  /:tierId                - Update tier
 * - DELETE /:tierId?onlyHere=&moveTo= - Soft-delete tier, saying what happens to items only in it
 * - GET    /:tierId/delete-impact  - What deleting it would leave only there (studio)
 * - GET    /:tierId/items          - The tier checklist's rows (studio)
 * - POST   /:tierId/items          - The tier checklist's delta save (studio)
 * - POST   /reorder                - Reorder tiers (display only)
 *
 * Plan access by ticks: Codex-2hxff.91. The studio reads are uncached: counts,
 * closed items and gaps never go on a public or cached route.
 */

import { CacheType, VersionedCache, type WaitUntilFn } from '@codex/cache';
import type { ObservabilityClient } from '@codex/observability';
import type { HonoEnv } from '@codex/shared-types';
import {
  createTierSchema,
  deleteTierQuerySchema,
  planItemsDeltaSchema,
  planItemsQuerySchema,
  reorderTiersSchema,
  updateTierSchema,
  uuidSchema,
} from '@codex/validation';
import {
  cachedRead,
  invalidateOrgContentCaches,
  PaginatedResult,
  procedure,
  purgeOrgFront,
} from '@codex/worker-utils';
import { Hono } from 'hono';
import { z } from 'zod';

/**
 * Write-through the tier cache after a mutation. AWAITED: the response waits
 * for it (Codex-elg0b).
 *
 * The Studio re-reads the tier list straight after every tier mutation
 * (`invalidateAll()` once the command resolves), and `GET /` serves that
 * re-read from this slot. So the slot must hold the new list BEFORE the
 * response goes out. This used to run fire-and-forget on `waitUntil`, after
 * the response: the re-read could beat the write, hit the old list, and
 * nothing reads again until a reload. The studio tier E2E saw three 201s and
 * a list without the third tier. The `listTiers` inside it also ran outside
 * `ctx.background`, so `procedure()`'s cleanup could end the DB pool under it,
 * and a `.catch(() => {})` hid that the write never happened.
 *
 * `cache.set` puts the freshly-listed tiers straight into the current slot:
 * 1 read + 1 write, where the previous `invalidate()` + `get()` pair cost
 * 2 writes + 2 reads and spent its second write re-fetching from the DB a
 * value this handler was about to hold anyway (Codex-kgrdp.8). On the free
 * tier's account-wide 1,000 writes/day, halving the writes on every
 * create/update/delete/reorder is the point.
 *
 * The org's version is deliberately NOT bumped any more. A tier change does
 * not alter org members or org settings, which share this `id`, so staling
 * them only forced each to spend a write of its own on its next read.
 *
 * The PLANS' OWN version is bumped instead (Codex-4mxee.10.9):
 * `COLLECTION_ORG_TIERS(orgId)`, a signal key with no data under it, one
 * write. Without it nothing told a reader the plans had changed: the browser's
 * copy of the org's sets checks it on a tab return, and re-reads the frame's
 * plans when it moved. Bumped even when the list could not be re-read: the
 * write committed, so the plans did change.
 *
 * Never throws. The mutation has already committed, so a failed refresh must
 * not fail it: it is logged, and the slot keeps the old list until its TTL.
 * `set` catches and logs its own KV failure; the `listTiers` read is caught
 * here.
 *
 * The cache still gets a `waitUntil` sink although `set` awaits its own put:
 * the data-access contract (rule 7) requires one on every construction, since
 * a later read through this cache would otherwise drop its un-awaited write.
 */
async function warmTierCache(
  ctx: {
    env: HonoEnv['Bindings'];
    executionCtx: { waitUntil: WaitUntilFn };
    obs?: ObservabilityClient;
    services: { tier: { listTiers(orgId: string): Promise<unknown> } };
  },
  orgId: string
): Promise<void> {
  try {
    if (!ctx.env.CACHE_KV) return;
    const cache = new VersionedCache({
      kv: ctx.env.CACHE_KV,
      waitUntil: (promise) => ctx.executionCtx.waitUntil(promise),
      obs: ctx.obs,
    });
    let tiers: unknown;
    try {
      tiers = await ctx.services.tier.listTiers(orgId);
    } catch (error) {
      ctx.obs?.error('Tier cache refresh failed: the cached list is stale', {
        organizationId: orgId,
        error: error instanceof Error ? error.message : String(error),
      });
      await cache.invalidate(CacheType.COLLECTION_ORG_TIERS(orgId));
      return;
    }
    await cache.set(orgId, CacheType.ORG_TIERS, tiers, { ttl: 86400 });
    await cache.invalidate(CacheType.COLLECTION_ORG_TIERS(orgId));
  } finally {
    // The Front shows the plans and their prices (Codex-4mxee.13.3): its
    // copy is purged once the cached list is fresh, in waitUntil.
    purgeOrgFront(ctx, orgId, ctx.obs);
  }
}

const app = new Hono<HonoEnv>();

const orgIdParamSchema = z.object({ id: uuidSchema });
const orgTierParamSchema = z.object({ id: uuidSchema, tierId: uuidSchema });

/**
 * POST /api/organizations/:id/tiers
 * Create a subscription tier for the org.
 * Requires org management permission (owner/admin).
 */
app.post(
  '/',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { body: createTierSchema },
    successStatus: 201,
    handler: async (ctx) => {
      const orgId = ctx.organizationId;
      // On settle, not on success (warmTierCache never throws): a write can
      // commit and still reject, as `setTierItems` below.
      const tier = await ctx.services.tier
        .createTier(orgId, ctx.input.body)
        .finally(() => warmTierCache(ctx, orgId));
      if (ctx.input.body.copyAccessFromTierId) {
        // The copy changed which tiers the org's items are in (the public
        // list carries them). A new tier has no subscribers: catalogue only.
        await ctx.services.planAccess.afterTierAccessChange(orgId, []);
      }
      return tier;
    },
  })
);

/**
 * GET /api/organizations/:id/tiers/access-summary
 * Per-tier film and course counts, the guidance-note gaps and the org's
 * eligible / closed / ineligible film counts. Registered before every
 * `/:tierId` route (Hono matches in registration order).
 */
app.get(
  '/access-summary',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { params: orgIdParamSchema },
    handler: async (ctx) =>
      ctx.services.planAccess.getAccessSummary(ctx.organizationId),
  })
);

/**
 * GET /api/organizations/:id/tiers/price-changes
 * How the org's tier price changes are going (Codex-2hxff.86, data design
 * §2.6): the Studio note's counts of who has been emailed, moved and held,
 * with the next run and a finish estimate. Owner/admin only and uncached
 * (`private`): never on the public tier list. The counts change only when
 * the hourly step runs, so the page reads once per visit and has Check
 * again (the cost rule). Registered before every `/:tierId` route.
 */
app.get(
  '/price-changes',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
      cache: 'private',
    },
    input: { params: orgIdParamSchema },
    handler: async (ctx) => {
      const items = await ctx.services.tier.listPriceChangeProgress(
        ctx.organizationId
      );
      // At most 50, newest first: one page, in the list envelope.
      return new PaginatedResult(items, {
        page: 1,
        limit: items.length,
        total: items.length,
        totalPages: 1,
      });
    },
  })
);

/**
 * GET /api/organizations/:id/tiers
 * List active tiers for an org. Public — no auth required.
 * Used by the storefront pricing page.
 */
app.get(
  '/',
  procedure({
    policy: { auth: 'optional' },
    input: { params: orgIdParamSchema },
    handler: async (ctx) => {
      const orgId = ctx.input.params.id;
      return await cachedRead(
        ctx,
        orgId,
        CacheType.ORG_TIERS,
        () => ctx.services.tier.listTiers(orgId),
        { ttl: 86400 }
      );
    },
  })
);

/**
 * PATCH /api/organizations/:id/tiers/:tierId
 * Update a tier's name, description, or prices.
 */
app.patch(
  '/:tierId',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: orgTierParamSchema,
      body: updateTierSchema,
    },
    handler: async (ctx) => {
      const orgId = ctx.organizationId;
      const { tierId } = ctx.input.params;
      // A changed price records who is due in the save's transaction, with
      // the owner who saved it (Codex-2hxff.86); no waitUntil fan-out.
      try {
        return await ctx.services.tier.updateTier(
          tierId,
          orgId,
          ctx.input.body,
          ctx.user.id
        );
      } finally {
        await warmTierCache(ctx, orgId);
      }
    },
  })
);

/**
 * DELETE /api/organizations/:id/tiers/:tierId
 * Soft-delete a tier. Fails if active subscribers exist.
 */
app.delete(
  '/:tierId',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: orgTierParamSchema,
      query: deleteTierQuerySchema,
    },
    successStatus: 204,
    handler: async (ctx) => {
      const orgId = ctx.organizationId;
      const { tierId } = ctx.input.params;
      const choice = ctx.input.query;
      // On settle (both never throw): the delete commits, then archives the
      // Stripe product, which can fail after the commit.
      try {
        await ctx.services.tier.deleteTier(tierId, orgId, choice);
      } finally {
        await warmTierCache(ctx, orgId);
        // The deleted tier's ticks are gone and, on a move, its only-here
        // items are in `moveTo`: bump the catalogue and those subscribers.
        await ctx.services.planAccess.afterTierAccessChange(
          orgId,
          choice.onlyHere === 'move' ? (choice.moveTo ?? []) : []
        );
      }
      return null;
    },
  })
);

/**
 * GET /api/organizations/:id/tiers/:tierId/delete-impact
 * The delete dialog's preview. The delete recomputes in its transaction.
 */
app.get(
  '/:tierId/delete-impact',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { params: orgTierParamSchema },
    handler: async (ctx) =>
      ctx.services.planAccess.getDeleteImpact(
        ctx.organizationId,
        ctx.input.params.tierId
      ),
  })
);

/**
 * GET /api/organizations/:id/tiers/:tierId/items
 * One page of the tier checklist ("What's in {tier}").
 */
app.get(
  '/:tierId/items',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { params: orgTierParamSchema, query: planItemsQuerySchema },
    handler: async (ctx) => {
      const result = await ctx.services.planAccess.listTierItems(
        ctx.organizationId,
        ctx.input.params.tierId,
        ctx.input.query
      );
      return new PaginatedResult(result.items, result.pagination);
    },
  })
);

/**
 * POST /api/organizations/:id/tiers/:tierId/items
 * The tier checklist's save: a capped, idempotent delta of adds and removes.
 * The default `api` rate limit, which this worker binds.
 *
 * It turns a paid film members-only, or closes one it left in no tier
 * (`setTierItems`), so it changes the org's content and portals as every
 * cached list and the kept Front show them (Codex-4mxee.13): the caches are
 * bumped, and the Front purged once they are fresh, in `waitUntil`. On
 * settle, not on success: a save can commit and still reject.
 */
app.post(
  '/:tierId/items',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { params: orgTierParamSchema, body: planItemsDeltaSchema },
    handler: async (ctx) => {
      const orgId = ctx.organizationId;
      try {
        return await ctx.services.planAccess.setTierItems(
          orgId,
          ctx.input.params.tierId,
          ctx.input.body
        );
      } finally {
        ctx.executionCtx.waitUntil(
          invalidateOrgContentCaches(
            ctx.env,
            ctx.executionCtx,
            orgId,
            ctx.obs
          ).then(() => purgeOrgFront(ctx, orgId, ctx.obs))
        );
      }
    },
  })
);

/**
 * POST /api/organizations/:id/tiers/reorder
 * Reorder tiers. Accepts ordered array of tier IDs.
 */
app.post(
  '/reorder',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { body: reorderTiersSchema },
    successStatus: 204,
    handler: async (ctx) => {
      const orgId = ctx.organizationId;
      try {
        await ctx.services.tier.reorderTiers(orgId, ctx.input.body.tierIds);
      } finally {
        await warmTierCache(ctx, orgId);
      }
      return null;
    },
  })
);

export default app;
