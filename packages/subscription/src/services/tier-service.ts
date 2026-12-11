/**
 * Tier Service
 *
 * Manages subscription tier CRUD with Stripe Product/Price sync.
 *
 * Key Responsibilities:
 * - Create, update, delete, list, and reorder subscription tiers
 * - Sync tier definitions to Stripe Products + Prices (monthly + annual)
 * - Validate org ownership and Connect account readiness
 * - Enforce business rules (no delete with active subscribers)
 *
 * Stripe Sync:
 * - On create: stripe.products.create() + 2x stripe.prices.create()
 * - On price change: new Stripe Prices (Prices are immutable), archive old
 * - On delete: archive Stripe Product
 *
 * Stripe Orphan Prevention:
 * - On create: if DB insert fails, archive the Stripe Product (deactivates its Prices)
 * - On update: if DB update fails, archive new Prices and restore old ones
 * - Create keys are built from the dialog's submissionId, so a retry or a
 *   double submit makes one Product and one tier (Codex-2hxff.66)
 * - Clean-up never leaves a live tier's Product archived: it looks again
 *   after archiving, and a create re-lists its Product once its row commits
 * - Cleanup failures are logged but never mask the original error
 *
 * All queries scoped by organizationId. Soft delete only.
 *
 * THE PLAN-ACCESS LOCK ORDER (Codex-2hxff.91). Every writer of tier rows, of
 * the items ticked on them, or of the ticks takes its row locks in this order,
 * so no two can wait on each other in a cycle (a 40P01 that aborts one):
 * 1. `subscription_tiers` rows, by id: FOR UPDATE to delete one, FOR NO KEY
 *    UPDATE to rewrite one (reorder, the recommended flag), FOR SHARE to tick
 *    one. A set in mixed modes is still ONE id order across the set (Postgres
 *    has no mixed-mode statement, so `deleteTier` splits it at its own id);
 * 2. then `content` rows, then `courses` rows, by id, FOR NO KEY UPDATE (a
 *    tick insert's foreign key takes KEY SHARE, which that never blocks);
 * 3. then the tick rows.
 * `SELECT … ORDER BY id … FOR …` locks its rows in that order. The writers:
 * this service (create with copy, the recommended flag, delete, reorder),
 * `PlanAccessService.setTierItems` (@codex/access), the content editor
 * (`ContentService.create`/`update`, @codex/content) and
 * `CourseAccessService.setTierAccess` (@codex/access).
 */

import { CURRENCY, stripeEnvMetadata } from '@codex/constants';
import type { DatabaseWs } from '@codex/database';
import {
  content,
  contentTierAccess,
  courses,
  courseTierAccess,
  subscriptions,
  subscriptionTiers,
} from '@codex/database/schema';
import { resolveOrganisationPayee } from '@codex/payments';
import {
  BaseService,
  InternalServiceError,
  type ServiceConfig,
  ValidationError,
} from '@codex/service-errors';
import type {
  CreateTierInput,
  DeleteTierQueryInput,
  UpdateTierInput,
} from '@codex/validation';
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  type SQL,
  sql,
} from 'drizzle-orm';
import type Stripe from 'stripe';
import {
  assertYearlyNotBelowMonthly,
  ConnectAccountNotReadyError,
  TierHasOnlyItemsError,
  TierHasSubscribersError,
  TierNotFoundError,
} from '../errors';
import {
  type CreateKeySubject,
  createKeyRefusal,
  stripeRefusalDetail,
} from './create-key-refusal';
import {
  platformWriteMetadata,
  recordTierPriceChange,
} from './pending-price-change';
import {
  type PriceChangeProgress,
  readPriceChangeProgress,
} from './price-moves-sweep';
import { type PublicTier, publicTierColumns } from './public-tier-columns';

type SubscriptionTier = typeof subscriptionTiers.$inferSelect;

/** A `dbWs` transaction, as the plan-access writes below take one. */
type TierTransaction = Parameters<Parameters<DatabaseWs['transaction']>[0]>[0];

/**
 * Live films of this org ticked for `tierId` and for NO other live tier, as
 * `content_id`: paid or closed alike (the delete dialog splits them). One
 * query for both the delete's count and its move, so the two cannot drift.
 */
function onlyHereFilmsSql(orgId: string, tierId: string): SQL {
  return sql`
    SELECT ${contentTierAccess.contentId} AS content_id
      FROM ${contentTierAccess}
      INNER JOIN ${content} ON ${content.id} = ${contentTierAccess.contentId}
        AND ${content.deletedAt} IS NULL
     WHERE ${contentTierAccess.tierId} = ${tierId}
       AND ${contentTierAccess.organizationId} = ${orgId}
       AND NOT EXISTS (
         SELECT 1 FROM content_tier_access o
           INNER JOIN subscription_tiers ot ON ot.id = o.tier_id
            AND ot.deleted_at IS NULL
          WHERE o.content_id = ${contentTierAccess.contentId}
            AND o.tier_id <> ${tierId})`;
}

/** {@link onlyHereFilmsSql} for live courses, as `course_id`. */
function onlyHereCoursesSql(orgId: string, tierId: string): SQL {
  return sql`
    SELECT ${courseTierAccess.courseId} AS course_id
      FROM ${courseTierAccess}
      INNER JOIN ${courses} ON ${courses.id} = ${courseTierAccess.courseId}
        AND ${courses.deletedAt} IS NULL
     WHERE ${courseTierAccess.tierId} = ${tierId}
       AND ${courseTierAccess.organizationId} = ${orgId}
       AND NOT EXISTS (
         SELECT 1 FROM course_tier_access o
           INNER JOIN subscription_tiers ot ON ot.id = o.tier_id
            AND ot.deleted_at IS NULL
          WHERE o.course_id = ${courseTierAccess.courseId}
            AND o.tier_id <> ${tierId})`;
}

/** Codes for Stripe's refusals of a tier create (Codex-2hxff.66). */
const TIER_CREATE_KEY: CreateKeySubject = {
  noun: 'tier',
  reusedCode: 'SUBMISSION_ID_REUSED',
  inProgressCode: 'SUBMISSION_IN_PROGRESS',
};

/**
 * Optional extras on `TierService` beyond the base `ServiceConfig`.
 */
interface TierServiceConfig extends ServiceConfig {
  /**
   * WebSocket Drizzle client used by every transaction in this service.
   * Required (X7 — Codex-z9fzv): in production this is the same client
   * `ServiceConfig.db` points at, but ServiceConfig types `db` as the
   * union `Database | DatabaseWs` to keep the BaseService contract
   * compatible with HTTP-only services. Threading `dbWs` separately
   * lets TierService call `dbWs.transaction(...)` without a runtime-
   * unchecked `as typeof dbWs` cast.
   */
  dbWs: DatabaseWs;
}

export class TierService extends BaseService {
  private readonly stripe: Stripe;
  private readonly dbWs: DatabaseWs;

  constructor(config: TierServiceConfig, stripe: Stripe) {
    super(config);
    this.stripe = stripe;
    this.dbWs = config.dbWs;
  }

  /**
   * Lock every live tier of the org FOR NO KEY UPDATE, in id order (step 1
   * of the lock order, file header), before a write that rewrites several of
   * their rows: a reorder, or the recommended flag moving from one tier to
   * another. Row-by-row UPDATEs would lock them in whatever order they ran.
   * NO KEY UPDATE, not UPDATE: neither write changes a key (the sort index is
   * partial), so the KEY SHARE a subscription or tick insert takes on a tier
   * is never blocked.
   */
  private async lockOrgTiers(
    tx: TierTransaction,
    orgId: string
  ): Promise<void> {
    await tx
      .select({ id: subscriptionTiers.id })
      .from(subscriptionTiers)
      .where(
        and(
          eq(subscriptionTiers.organizationId, orgId),
          isNull(subscriptionTiers.deletedAt)
        )
      )
      .orderBy(asc(subscriptionTiers.id))
      .for('no key update');
  }

  /**
   * Ensure only one tier per org is recommended.
   * Clears isRecommended on all other active tiers for the org.
   * Called INSIDE a transaction with the insert/update to prevent race
   * conditions, after {@link lockOrgTiers}: it rewrites another tier's row.
   */
  private async ensureSingleRecommended(
    tx: Parameters<
      Parameters<typeof import('@codex/database')['dbWs']['transaction']>[0]
    >[0],
    orgId: string,
    excludeTierId?: string
  ): Promise<void> {
    const conditions = [
      eq(subscriptionTiers.organizationId, orgId),
      eq(subscriptionTiers.isRecommended, true),
      isNull(subscriptionTiers.deletedAt),
    ];

    if (excludeTierId) {
      conditions.push(sql`${subscriptionTiers.id} != ${excludeTierId}`);
    }

    await tx
      .update(subscriptionTiers)
      .set({ isRecommended: false, updatedAt: new Date() })
      .where(and(...conditions));
  }

  /**
   * Create a subscription tier with Stripe Product + Prices.
   * Validates the org has an active Connect account before proceeding.
   *
   * One tier per `input.submissionId` (Codex-2hxff.66; owner decision
   * 2026-10-25): a repeat with the same id, sequential or concurrent, quietly
   * returns the tier the first attempt made.
   *
   * If the DB insert fails after Stripe resources are created, the Stripe
   * Product is archived (which deactivates its Prices) to prevent orphans,
   * unless a live tier already uses it.
   *
   * "Include everything from…" (Codex-2hxff.91): `copyAccessFromTierId`
   * copies that tier's films and courses in the SAME transaction as the
   * insert, so the tier and its copy commit or roll back together, and a
   * replayed `submissionId` (which returns the tier already made) copies
   * nothing again. A snapshot: later changes to the source don't carry over.
   * No payouts check (owner U7): the items already sit in a tier.
   */
  async createTier(
    orgId: string,
    input: CreateTierInput
  ): Promise<SubscriptionTier> {
    assertYearlyNotBelowMonthly(input);
    // Validate Connect account is ready
    await this.requireActiveConnect(orgId);

    // Fail fast, before any Stripe call: the copy source must be a live tier
    // of THIS org. It is checked again, and locked, inside the transaction.
    const copyFrom = input.copyAccessFromTierId ?? null;
    if (copyFrom) {
      await this.getTierOrThrow(copyFrom, orgId);
    }

    try {
      // Determine next sort order — include soft-deleted rows to avoid
      // unique constraint violation on (organization_id, sort_order)
      const existingTiers = await this.db
        .select({ sortOrder: subscriptionTiers.sortOrder })
        .from(subscriptionTiers)
        .where(eq(subscriptionTiers.organizationId, orgId))
        .orderBy(sql`${subscriptionTiers.sortOrder} DESC`)
        .limit(1);

      const nextSortOrder =
        existingTiers.length > 0 ? (existingTiers[0]?.sortOrder ?? 0) + 1 : 1;

      // Keys that survive a retry (Codex-2hxff.66): the dialog sends one
      // submissionId per create, so a double submit or a retry after a lost
      // response gets back the Product and Prices the first attempt made,
      // and below, the tier it made. A random key per call protected nothing
      // the SDK's own retries do not. The environment is in the keys because
      // production, dev and CI share one Stripe sandbox, and their ids can
      // repeat (a copied database, seeded rows).
      const keyBase = `${this.environment}-${orgId}-${input.submissionId}`;

      // Create Stripe Product
      const product = await this.stripe.products.create(
        {
          name: input.name,
          description: input.description ?? undefined,
          metadata: {
            codex_organization_id: orgId,
            codex_type: 'subscription_tier',
            ...stripeEnvMetadata(this.environment),
          },
        },
        { idempotencyKey: `tier-product-${keyBase}` }
      );

      // Create monthly + annual Stripe Prices
      const [monthlyPrice, annualPrice] = await Promise.all([
        this.stripe.prices.create(
          {
            product: product.id,
            unit_amount: input.priceMonthly,
            currency: CURRENCY.GBP,
            recurring: { interval: 'month' },
            metadata: {
              codex_organization_id: orgId,
              interval: 'month',
              ...stripeEnvMetadata(this.environment),
            },
          },
          { idempotencyKey: `tier-price-monthly-${keyBase}` }
        ),
        this.stripe.prices.create(
          {
            product: product.id,
            unit_amount: input.priceAnnual,
            currency: CURRENCY.GBP,
            recurring: { interval: 'year' },
            metadata: {
              codex_organization_id: orgId,
              interval: 'year',
              ...stripeEnvMetadata(this.environment),
            },
          },
          { idempotencyKey: `tier-price-annual-${keyBase}` }
        ),
      ]);

      // A repeat of a create that already made its tier: Stripe handed back
      // that attempt's Product, so return its tier rather than make a second.
      const made = await this.findLiveTierWithProduct(orgId, product.id);
      if (made) {
        this.obs.info('Repeated tier create returned the tier already made', {
          tierId: made.id,
          organizationId: orgId,
        });
        return made;
      }

      // A retry of an attempt that failed after Stripe gets that attempt's
      // Product back, archived by its clean-up below. Put it on sale, or the
      // tier this call saves could never be billed.
      await this.stripe.products.update(product.id, { active: true });

      // Insert tier record — if this fails, clean up Stripe resources
      let tier: SubscriptionTier | undefined;
      const tierValues = {
        organizationId: orgId,
        name: input.name,
        description: input.description ?? null,
        sortOrder: nextSortOrder,
        priceMonthly: input.priceMonthly,
        priceAnnual: input.priceAnnual,
        stripeProductId: product.id,
        stripePriceMonthlyId: monthlyPrice.id,
        stripePriceAnnualId: annualPrice.id,
        isActive: true,
        isRecommended: input.isRecommended ?? false,
      };

      try {
        // Always one transaction: the source re-check, the recommended flag,
        // the insert and the copy commit or roll back together. A concurrent
        // twin of this submission computes the same sort order, so exactly
        // one insert wins (uq_subscription_tiers_org_sort) and only its copy
        // commits; the loser lands in the catch below and returns the twin.
        await this.dbWs.transaction(async (tx) => {
          // Tier locks first (lock order, file header). The recommended flag
          // rewrites another tier's row, so with it every live tier is locked
          // in id order, the source among them, and the source's FOR SHARE
          // below waits for nothing; without it, the source alone.
          if (input.isRecommended) {
            await this.lockOrgTiers(tx, orgId);
          }
          if (copyFrom) {
            const [source] = await tx
              .select({ id: subscriptionTiers.id })
              .from(subscriptionTiers)
              .where(
                and(
                  eq(subscriptionTiers.id, copyFrom),
                  eq(subscriptionTiers.organizationId, orgId),
                  isNull(subscriptionTiers.deletedAt)
                )
              )
              .for('share');
            if (!source) throw new TierNotFoundError(copyFrom);
          }
          if (input.isRecommended) {
            await this.ensureSingleRecommended(tx, orgId);
          }
          const [inserted] = await tx
            .insert(subscriptionTiers)
            .values(tierValues)
            .returning();
          tier = inserted;
          if (copyFrom && inserted) {
            await this.copyTierAccess(tx, orgId, copyFrom, inserted.id);
          }
        });
      } catch (dbError) {
        // A concurrent twin of this submission inserted first: it computed
        // the same sort order (uq_subscription_tiers_org_sort) and holds the
        // same Product, since the keys match. It is the tier this call was
        // making: return it, and never archive a Product a live tier uses.
        let twin: SubscriptionTier | null;
        try {
          twin = await this.findLiveTierWithProduct(orgId, product.id);
        } catch (lookupError) {
          // Unknown whether a live tier uses it: leave the Product on sale
          // rather than risk archiving one that does. A retry reuses it.
          this.obs.error(
            'Could not check for a live tier on the product; left it on sale',
            {
              stripeProductId: product.id,
              organizationId: orgId,
              error:
                lookupError instanceof Error
                  ? lookupError.message
                  : String(lookupError),
            }
          );
          throw dbError;
        }
        if (twin) return twin;

        // DB insert failed — archive Stripe Product to prevent orphaned resources.
        // Archiving a product deactivates it and all its prices.
        this.obs.warn(
          'DB insert failed during createTier, cleaning up Stripe product',
          {
            organizationId: orgId,
            stripeProductId: product.id,
            dbError:
              dbError instanceof Error ? dbError.message : String(dbError),
          }
        );

        try {
          await this.stripe.products.update(product.id, { active: false });
          this.obs.info('Stripe product archived after DB failure', {
            stripeProductId: product.id,
            organizationId: orgId,
          });
        } catch (cleanupError) {
          // Log cleanup failure but do not mask the original DB error
          this.obs.error('Failed to archive Stripe product during cleanup', {
            stripeProductId: product.id,
            organizationId: orgId,
            cleanupError:
              cleanupError instanceof Error
                ? cleanupError.message
                : String(cleanupError),
          });
          throw dbError;
        }

        // Look again: a twin's insert can commit after the look-up above and
        // before the archive. If one did, put the Product back on sale and
        // return its tier. The twin re-lists after its insert too, so
        // whichever side acts last leaves a live tier's Product on sale.
        let lateTwin: SubscriptionTier | null;
        try {
          lateTwin = await this.findLiveTierWithProduct(orgId, product.id);
        } catch (lookupError) {
          this.obs.error(
            'Archived a tier product, then could not check for a live tier on it',
            {
              errorId: crypto.randomUUID(),
              stripeProductId: product.id,
              organizationId: orgId,
              error:
                lookupError instanceof Error
                  ? lookupError.message
                  : String(lookupError),
            }
          );
          throw dbError;
        }
        if (!lateTwin) throw dbError;
        await this.relistTierProduct(lateTwin.id, orgId, product.id);
        return lateTwin;
      }

      if (!tier) {
        throw new InternalServiceError('Failed to insert tier record');
      }

      // The other half of the clean-up's second look: a twin whose insert
      // failed may have archived the Product since this call put it on sale
      // above. Now this row is committed, put it on sale again.
      await this.relistTierProduct(tier.id, orgId, product.id);

      this.obs.info('Subscription tier created', {
        tierId: tier.id,
        organizationId: orgId,
        sortOrder: nextSortOrder,
      });

      return tier;
    } catch (error) {
      // A refusal under the submission's keys is typed, never a 500: a reused
      // id with other values, one still in flight, or Stripe failing.
      const refusal = createKeyRefusal(error, TIER_CREATE_KEY, {
        organizationId: orgId,
        submissionId: input.submissionId,
      });
      if (refusal) {
        const log = refusal.statusCode >= 500 ? 'error' : 'warn';
        this.obs[log]('Stripe refused a tier create', {
          errorId: crypto.randomUUID(),
          organizationId: orgId,
          code: refusal.context?.code,
          ...stripeRefusalDetail(error),
        });
      }
      this.handleError(refusal ?? error, 'createTier');
    }
  }

  /**
   * Update a tier's name, description, or prices.
   * If prices change, creates new Stripe Prices (Prices are immutable) and archives old ones.
   *
   * If the DB update fails after Stripe state has changed, new Prices are
   * archived and old Prices are restored to prevent Stripe/DB divergence.
   *
   * A changed price reaches existing subscribers through a durable record
   * (Codex-2hxff.85, .86; data design §2.3): in the SAME transaction as the
   * tier's new price ids, each changed interval gets a `price_changes` row
   * (latest wins over a change still going out) and one `due` row per
   * subscriber it has to tell (`recordTierPriceChange`). ecom-api's hourly
   * step then emails each of them and moves them, 30 days from their own
   * email. A failure here fails the save and rolls back the Stripe Prices, so
   * nobody is lost between the save and the step. `actorUserId` is the owner
   * who saved, recorded on the change.
   */
  async updateTier(
    tierId: string,
    orgId: string,
    input: UpdateTierInput,
    actorUserId: string | null = null
  ): Promise<SubscriptionTier> {
    try {
      const existing = await this.getTierOrThrow(tierId, orgId);

      // Check if prices changed — need new Stripe Prices
      const monthlyChanged =
        input.priceMonthly !== undefined &&
        input.priceMonthly !== existing.priceMonthly;
      const annualChanged =
        input.priceAnnual !== undefined &&
        input.priceAnnual !== existing.priceAnnual;

      // A changed price is checked, either alone against the stored other
      // one. An edit that changes no price (a rename, which Edit Tier sends
      // with both prices as they stand) passes even on a tier saved before
      // the rule (review C1 cycle 3 and 4, N3).
      if (monthlyChanged || annualChanged) {
        assertYearlyNotBelowMonthly({
          priceMonthly: input.priceMonthly ?? existing.priceMonthly,
          priceAnnual: input.priceAnnual ?? existing.priceAnnual,
        });
      }

      let newMonthlyPriceId = existing.stripePriceMonthlyId;
      let newAnnualPriceId = existing.stripePriceAnnualId;

      // Track which old prices were archived so we can restore them on DB failure
      let archivedOldMonthlyId: string | null = null;
      let archivedOldAnnualId: string | null = null;
      // Track newly created prices so we can archive them on DB failure
      let createdNewMonthlyId: string | null = null;
      let createdNewAnnualId: string | null = null;

      // Generate idempotency keys for Stripe create calls
      const idempotencyBase = crypto.randomUUID();

      if ((monthlyChanged || annualChanged) && existing.stripeProductId) {
        // Create new Prices (Stripe Prices are immutable)
        if (monthlyChanged && input.priceMonthly !== undefined) {
          const newPrice = await this.stripe.prices.create(
            {
              product: existing.stripeProductId,
              unit_amount: input.priceMonthly,
              currency: CURRENCY.GBP,
              recurring: { interval: 'month' },
              metadata: {
                codex_organization_id: orgId,
                interval: 'month',
                ...stripeEnvMetadata(this.environment),
              },
            },
            { idempotencyKey: `tier-update-price-monthly-${idempotencyBase}` }
          );
          newMonthlyPriceId = newPrice.id;
          createdNewMonthlyId = newPrice.id;

          // Archive old Price
          if (existing.stripePriceMonthlyId) {
            await this.stripe.prices.update(existing.stripePriceMonthlyId, {
              active: false,
              metadata: platformWriteMetadata(),
            });
            archivedOldMonthlyId = existing.stripePriceMonthlyId;
          }
        }

        if (annualChanged && input.priceAnnual !== undefined) {
          const newPrice = await this.stripe.prices.create(
            {
              product: existing.stripeProductId,
              unit_amount: input.priceAnnual,
              currency: CURRENCY.GBP,
              recurring: { interval: 'year' },
              metadata: {
                codex_organization_id: orgId,
                interval: 'year',
                ...stripeEnvMetadata(this.environment),
              },
            },
            { idempotencyKey: `tier-update-price-annual-${idempotencyBase}` }
          );
          newAnnualPriceId = newPrice.id;
          createdNewAnnualId = newPrice.id;

          if (existing.stripePriceAnnualId) {
            await this.stripe.prices.update(existing.stripePriceAnnualId, {
              active: false,
              metadata: platformWriteMetadata(),
            });
            archivedOldAnnualId = existing.stripePriceAnnualId;
          }
        }
      }

      // Update Stripe Product name/description if changed
      if (
        existing.stripeProductId &&
        (input.name !== undefined || input.description !== undefined)
      ) {
        await this.stripe.products.update(existing.stripeProductId, {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.description !== undefined && {
            description: input.description ?? '',
          }),
        });
      }

      // Update DB record — if this fails, roll back Stripe price changes
      let updated: SubscriptionTier | undefined;
      const updateSet = {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.description !== undefined && {
          description: input.description ?? null,
        }),
        ...(input.priceMonthly !== undefined && {
          priceMonthly: input.priceMonthly,
        }),
        ...(input.priceAnnual !== undefined && {
          priceAnnual: input.priceAnnual,
        }),
        ...(input.isRecommended !== undefined && {
          isRecommended: input.isRecommended,
        }),
        stripePriceMonthlyId: newMonthlyPriceId,
        stripePriceAnnualId: newAnnualPriceId,
        updatedAt: new Date(),
      };
      const updateWhere = and(
        eq(subscriptionTiers.id, tierId),
        eq(subscriptionTiers.organizationId, orgId),
        isNull(subscriptionTiers.deletedAt)
      );

      // Each interval whose Price this save minted, as its change records it.
      const changedPrices: Array<{
        interval: 'month' | 'year';
        newStripePriceId: string;
        fromAmountCents: number;
        newAmountCents: number;
      }> = [];
      if (createdNewMonthlyId && input.priceMonthly !== undefined) {
        changedPrices.push({
          interval: 'month',
          newStripePriceId: createdNewMonthlyId,
          fromAmountCents: existing.priceMonthly,
          newAmountCents: input.priceMonthly,
        });
      }
      if (createdNewAnnualId && input.priceAnnual !== undefined) {
        changedPrices.push({
          interval: 'year',
          newStripePriceId: createdNewAnnualId,
          fromAmountCents: existing.priceAnnual,
          newAmountCents: input.priceAnnual,
        });
      }

      try {
        if (input.isRecommended === true || changedPrices.length > 0) {
          await this.dbWs.transaction(async (tx) => {
            if (input.isRecommended === true) {
              // Atomically clear other recommended flags + update this tier.
              // The flag moves between two tier rows, so every live tier is
              // locked first, in id order (lock order, file header): taking
              // the old recommended row and then this one could cycle with a
              // reorder or a delete that holds this one and waits for the
              // other.
              await this.lockOrgTiers(tx, orgId);
              await this.ensureSingleRecommended(tx, orgId, tierId);
            }
            // The tier row first: it serialises two saves of one tier, so
            // the second's latest-wins sees the first's committed change.
            const [result] = await tx
              .update(subscriptionTiers)
              .set(updateSet)
              .where(updateWhere)
              .returning();
            updated = result;
            if (!result) return;
            const now = new Date();
            for (const change of changedPrices) {
              const recorded = await recordTierPriceChange(tx, tierId, {
                organizationId: orgId,
                ...change,
                createdByUserId: actorUserId,
                now,
              });
              this.obs.info('Tier price change recorded', {
                tierId,
                organizationId: orgId,
                interval: change.interval,
                priceChangeId: recorded.changeId,
                supersededId: recorded.supersededId,
                total: recorded.total,
              });
            }
          });
        } else {
          const [result] = await this.db
            .update(subscriptionTiers)
            .set(updateSet)
            .where(updateWhere)
            .returning();
          updated = result;
        }
      } catch (dbError) {
        // DB update failed — roll back Stripe price changes to prevent divergence
        this.obs.warn(
          'DB update failed during updateTier, rolling back Stripe price changes',
          {
            tierId,
            organizationId: orgId,
            dbError:
              dbError instanceof Error ? dbError.message : String(dbError),
          }
        );

        await this.rollbackStripePriceChanges({
          createdNewMonthlyId,
          createdNewAnnualId,
          archivedOldMonthlyId,
          archivedOldAnnualId,
          orgId,
          tierId,
        });

        throw dbError;
      }

      if (!updated) {
        throw new TierNotFoundError(tierId, { organizationId: orgId });
      }

      this.obs.info('Subscription tier updated', {
        tierId,
        organizationId: orgId,
        priceChanged: monthlyChanged || annualChanged,
      });

      return updated;
    } catch (error) {
      this.handleError(error, 'updateTier');
    }
  }

  /**
   * Lock the films, then the courses, ticked on `tierId`, FOR NO KEY UPDATE
   * in id order (step 2 of the lock order, file header). Every other writer
   * of an item's ticks or switch (the editor, the checklist, the course
   * panel, another delete or copy) holds that item's row while it writes
   * them, so the items' ticks read next cannot change under the caller.
   */
  private async lockItemsTickedOn(
    tx: TierTransaction,
    orgId: string,
    tierId: string
  ): Promise<void> {
    await tx
      .select({ id: content.id })
      .from(content)
      .where(
        inArray(
          content.id,
          tx
            .select({ id: contentTierAccess.contentId })
            .from(contentTierAccess)
            .where(
              and(
                eq(contentTierAccess.tierId, tierId),
                eq(contentTierAccess.organizationId, orgId)
              )
            )
        )
      )
      .orderBy(asc(content.id))
      .for('no key update');
    await tx
      .select({ id: courses.id })
      .from(courses)
      .where(
        inArray(
          courses.id,
          tx
            .select({ id: courseTierAccess.courseId })
            .from(courseTierAccess)
            .where(
              and(
                eq(courseTierAccess.tierId, tierId),
                eq(courseTierAccess.organizationId, orgId)
              )
            )
        )
      )
      .orderBy(asc(courses.id))
      .for('no key update');
  }

  /**
   * Copy a tier's films and courses to a new tier (Codex-2hxff.91). Only live
   * items of this org; only gated films (an ungated row's ticks would be
   * dead). The new tier takes the org's highest `sort_order`, so it is never
   * any item's "lowest ticked tier": the legacy column needs no dual-write.
   *
   * The source's items are locked first (review round 2). A tick insert's
   * foreign key takes only KEY SHARE on the film, which an editor save
   * turning the switch off does not block, so unlocked, the copy could read a
   * film as gated, the editor could clear its ticks and commit, and the copy
   * could then tick it on the new tier: switch off with a tick (breaking I1).
   * Locked, a save that came first commits before the INSERT below reads (a
   * new snapshot, which skips the film), and a save that comes second waits,
   * then clears the new tick with the rest. Courses have no switch, but the
   * course panel replaces a course's whole set; holding the course rows keeps
   * a copy from re-adding a course that save just took out of the source.
   */
  private async copyTierAccess(
    tx: TierTransaction,
    orgId: string,
    fromTierId: string,
    toTierId: string
  ): Promise<void> {
    await this.lockItemsTickedOn(tx, orgId, fromTierId);
    await tx.execute(sql`
      INSERT INTO ${contentTierAccess} (content_id, tier_id, organization_id)
      SELECT ${contentTierAccess.contentId}, ${toTierId}::uuid, ${orgId}::uuid
        FROM ${contentTierAccess}
        INNER JOIN ${content} ON ${content.id} = ${contentTierAccess.contentId}
          AND ${content.organizationId} = ${orgId}
          AND ${content.deletedAt} IS NULL
          AND ${content.isTierGated} IS TRUE
       WHERE ${contentTierAccess.tierId} = ${fromTierId}
         AND ${contentTierAccess.organizationId} = ${orgId}
      ON CONFLICT DO NOTHING`);
    await tx.execute(sql`
      INSERT INTO ${courseTierAccess} (course_id, tier_id, organization_id)
      SELECT ${courseTierAccess.courseId}, ${toTierId}::uuid, ${orgId}::uuid
        FROM ${courseTierAccess}
        INNER JOIN ${courses} ON ${courses.id} = ${courseTierAccess.courseId}
          AND ${courses.organizationId} = ${orgId}
          AND ${courses.deletedAt} IS NULL
       WHERE ${courseTierAccess.tierId} = ${fromTierId}
         AND ${courseTierAccess.organizationId} = ${orgId}
      ON CONFLICT DO NOTHING`);
  }

  /**
   * Soft-delete a tier. Fails if live subscribers exist. Archives the Stripe
   * Product.
   *
   * Plan access (Codex-2hxff.91): the tier's ticks are DELETED in the same
   * transaction, for films and courses (a soft delete never fires the FK
   * cascade). Items ONLY in this tier need a choice — `keep` leaves them
   * subscribers-only with no tier (CLOSED, never free), `move` adds them to
   * every tier in `moveTo` first. Without a choice while such items exist,
   * the delete is refused (`TierHasOnlyItemsError`) and nothing changes. It
   * never nulls a gate: that was Codex-2hxff.90, where a deleted tier's films
   * became free to anyone signed in. No payouts check on a move (owner U7).
   *
   * @throws {TierHasSubscribersError} while any subscription isn't cancelled
   * @throws {TierHasOnlyItemsError} items only here and no `onlyHere`
   * @throws {ValidationError} a `moveTo` that is this tier, or not a live
   *   tier of the org
   */
  async deleteTier(
    tierId: string,
    orgId: string,
    choice: DeleteTierQueryInput = {}
  ): Promise<void> {
    try {
      const existing = await this.getTierOrThrow(tierId, orgId);

      // Anyone on the tier, and anyone waiting to move to it at their renewal
      // (Codex-2hxff.16, T5): they would land on a deleted tier. A cancelled
      // mover who could still reactivate counts too, since the move comes
      // back with them (T4). A change of billing alone keeps them on the tier
      // (`pending_tier_id` is the tier itself, Codex-2hxff.97): a subscriber,
      // never a mover too. The same rows `PlanAccessService.getDeleteImpact`
      // counts for the dialog.
      const [counts] = await this.db
        .select({
          subscribers: sql<number>`count(*) FILTER (WHERE ${subscriptions.tierId} = ${tierId})::int`,
          movingIn: sql<number>`count(*) FILTER (WHERE ${subscriptions.pendingTierId} = ${tierId} AND ${subscriptions.tierId} <> ${tierId})::int`,
        })
        .from(subscriptions)
        .where(
          and(
            sql`(${subscriptions.tierId} = ${tierId} OR ${subscriptions.pendingTierId} = ${tierId})`,
            sql`${subscriptions.status} NOT IN ('cancelled')`
          )
        );

      const subscriberCount = counts?.subscribers ?? 0;
      const movingInCount = counts?.movingIn ?? 0;
      if (subscriberCount > 0 || movingInCount > 0) {
        throw new TierHasSubscribersError(
          tierId,
          subscriberCount,
          movingInCount
        );
      }

      const moveTo =
        choice.onlyHere === 'move' ? [...new Set(choice.moveTo ?? [])] : [];
      if (moveTo.includes(tierId)) {
        throw new ValidationError('Move them to a tier other than this one', {
          tierId,
        });
      }

      let onlyHereFilms = 0;
      let onlyHereCourses = 0;
      let sweptFilms = 0;
      await this.dbWs.transaction(async (tx) => {
        // a + b. Lock this tier FOR UPDATE and the move targets (live tiers
        //    of this org) FOR SHARE, as ONE id-ordered set (lock order, file
        //    header). Postgres has no mixed-mode statement, so: the targets
        //    below this tier's id, then the tier, then the targets above it.
        //    Locking the tier first and then a lower target cycles with a
        //    reorder, or a crossed delete-and-move, that holds the lower one
        //    and waits for this one (review round 2). Tick writes take FOR
        //    SHARE on a tier, so they wait for this delete and then refuse
        //    the deleted tier.
        const lockTargets = async (side: SQL): Promise<{ id: string }[]> =>
          moveTo.length === 0
            ? []
            : await tx
                .select({ id: subscriptionTiers.id })
                .from(subscriptionTiers)
                .where(
                  and(
                    inArray(subscriptionTiers.id, moveTo),
                    eq(subscriptionTiers.organizationId, orgId),
                    isNull(subscriptionTiers.deletedAt),
                    side
                  )
                )
                .orderBy(asc(subscriptionTiers.id))
                .for('share');
        const lowerTargets = await lockTargets(
          lt(subscriptionTiers.id, tierId)
        );
        const [locked] = await tx
          .select({ id: subscriptionTiers.id })
          .from(subscriptionTiers)
          .where(
            and(
              eq(subscriptionTiers.id, tierId),
              eq(subscriptionTiers.organizationId, orgId),
              isNull(subscriptionTiers.deletedAt)
            )
          )
          .for('update');
        const upperTargets = await lockTargets(
          gt(subscriptionTiers.id, tierId)
        );
        if (!locked) throw new TierNotFoundError(tierId);
        const targets = [...lowerTargets, ...upperTargets];
        if (targets.length !== moveTo.length) {
          const found = new Set(targets.map((t) => t.id));
          throw new ValidationError(
            'One or more tiers do not exist in this organisation',
            { invalidTierIds: moveTo.filter((id) => !found.has(id)) }
          );
        }

        // b2. Lock the films, then the courses, ticked here, before reading
        //     what is only here or writing any tick. Their other writers hold
        //     an item's row while they write its ticks, so the only-here set
        //     read next cannot change under this delete, for films AND
        //     courses (review round 2: two crossed deletes of a course's two
        //     tiers each saw the other tier still live, and the course ended
        //     in neither with nobody asked; now the second waits, then counts
        //     it). It also keeps the one lock order: the move below writes
        //     ticks before it updates content rows, and without this lock a
        //     checklist save adding the same film to a move target (which
        //     locks the film's row first) would deadlock with it.
        await this.lockItemsTickedOn(tx, orgId, tierId);

        // c. What is ONLY here, computed now (never the dialog's preview).
        const onlyHere = await this.findOnlyHereItems(tx, orgId, tierId);
        onlyHereFilms = onlyHere.contentIds.length;
        onlyHereCourses = onlyHere.courseIds.length;

        // d. No choice while items are only here: refuse, change nothing.
        if (
          (onlyHereFilms > 0 || onlyHereCourses > 0) &&
          choice.onlyHere === undefined
        ) {
          throw new TierHasOnlyItemsError(tierId, {
            filmCount: onlyHereFilms,
            courseCount: onlyHereCourses,
          });
        }

        // e. Move: add every only-here item to every target. One
        //    INSERT … SELECT per kind (review L3): the items are re-derived in
        //    SQL by the same query as step c, so the bind parameters are the
        //    two ids plus the targets (at most 50, the schema's max), however
        //    many items there are. A VALUES list of items × targets × 3 would
        //    pass Postgres's 65,535-parameter limit at ~21,845 pairs.
        //    Each INSERT is skipped when step c found none of its kind. That
        //    is exact because of b2: an item becomes only-here only when its
        //    other tier's tick goes, and every writer that removes one (a
        //    delete of that tier, the checklist, the course panel) waits for
        //    the item rows or this tier held above. Concurrent ADDS can only
        //    shrink the set, which the re-derived SELECT then follows.
        if (moveTo.length > 0) {
          const targets = sql.join(
            moveTo.map((to) => sql`${to}::uuid`),
            sql`, `
          );
          if (onlyHere.contentIds.length > 0) {
            await tx.execute(sql`
              INSERT INTO ${contentTierAccess} (content_id, tier_id, organization_id)
              SELECT here.content_id, target.id, ${orgId}::uuid
                FROM (${onlyHereFilmsSql(orgId, tierId)}) here
                CROSS JOIN unnest(ARRAY[${targets}]) AS target(id)
              ON CONFLICT DO NOTHING`);
          }
          if (onlyHere.courseIds.length > 0) {
            await tx.execute(sql`
              INSERT INTO ${courseTierAccess} (course_id, tier_id, organization_id)
              SELECT here.course_id, target.id, ${orgId}::uuid
                FROM (${onlyHereCoursesSql(orgId, tierId)}) here
                CROSS JOIN unnest(ARRAY[${targets}]) AS target(id)
              ON CONFLICT DO NOTHING`);
          }
        }

        // f. Soft-delete the tier.
        await tx
          .update(subscriptionTiers)
          .set({
            deletedAt: new Date(),
            isActive: false,
            isRecommended: false,
          })
          .where(eq(subscriptionTiers.id, tierId));

        // g. Sweep this tier's ticks, films and courses. Replaces the old
        //    `SET included_in_tier_id = NULL` (Codex-2hxff.90).
        const swept = await tx
          .delete(contentTierAccess)
          .where(
            and(
              eq(contentTierAccess.tierId, tierId),
              eq(contentTierAccess.organizationId, orgId)
            )
          )
          .returning({ contentId: contentTierAccess.contentId });
        sweptFilms = swept.length;
        await tx
          .delete(courseTierAccess)
          .where(
            and(
              eq(courseTierAccess.tierId, tierId),
              eq(courseTierAccess.organizationId, orgId)
            )
          );

        // h. Dual-write the legacy column (phase 1-2) for every film that had
        //    a tick here: the lowest remaining tick, or — for a film now in no
        //    tier — its CURRENT value, never NULL (under old code NULL is free).
        //    Inline (this package cannot reach @codex/content); the same rule
        //    as `syncLegacyIncludedInTierId`.
        const touched = swept.map((r) => r.contentId);
        if (touched.length > 0) {
          await tx
            .update(content)
            .set({
              legacyIncludedInTierId: sql`(SELECT ${contentTierAccess.tierId} FROM ${contentTierAccess} INNER JOIN ${subscriptionTiers} ON ${subscriptionTiers.id} = ${contentTierAccess.tierId} WHERE ${contentTierAccess.contentId} = ${content.id} ORDER BY ${subscriptionTiers.sortOrder} LIMIT 1)`,
            })
            .where(
              and(
                inArray(content.id, touched),
                eq(content.isTierGated, true),
                sql`EXISTS (SELECT 1 FROM ${contentTierAccess} WHERE ${contentTierAccess.contentId} = ${content.id})`
              )
            );
        }
      });

      // Archive Stripe Product after the DB transaction commits so a Stripe
      // 500 doesn't leave us with an orphaned deletedAt in the DB (the
      // service caller can retry the whole delete idempotently).
      if (existing.stripeProductId) {
        await this.stripe.products.update(existing.stripeProductId, {
          active: false,
        });
      }

      this.obs.info('Subscription tier deleted', {
        tierId,
        organizationId: orgId,
        onlyHere: choice.onlyHere ?? 'none',
        onlyHereFilms,
        onlyHereCourses,
        sweptFilms,
        movedToCount: moveTo.length,
      });
    } catch (error) {
      this.handleError(error, 'deleteTier');
    }
  }

  /**
   * Live films and courses of this org ticked for `tierId` and for NO other
   * live tier. Films: any live content row (paid or closed alike — the
   * dialog splits them). Courses: live courses.
   */
  private async findOnlyHereItems(
    tx: TierTransaction,
    orgId: string,
    tierId: string
  ): Promise<{ contentIds: string[]; courseIds: string[] }> {
    const films = await tx.execute<{ content_id: string }>(
      onlyHereFilmsSql(orgId, tierId)
    );
    const courseRows = await tx.execute<{ course_id: string }>(
      onlyHereCoursesSql(orgId, tierId)
    );
    return {
      contentIds: films.rows.map((r) => r.content_id),
      courseIds: courseRows.rows.map((r) => r.course_id),
    };
  }

  /** Active tiers by sortOrder. Public, no auth: the storefront pricing page. */
  async listTiers(orgId: string): Promise<PublicTier[]> {
    return this.db
      .select(publicTierColumns)
      .from(subscriptionTiers)
      .where(
        and(
          eq(subscriptionTiers.organizationId, orgId),
          eq(subscriptionTiers.isActive, true),
          isNull(subscriptionTiers.deletedAt)
        )
      )
      .orderBy(subscriptionTiers.sortOrder);
  }

  /**
   * How the org's tier price changes are going, for the Studio note
   * (Codex-2hxff.86, data design §2.6): its live tiers' changes that are
   * running or stopped, or finished in the last 14 days, newest first. One
   * read, uncached, and never on the public tier list: the counts change
   * only when the hourly step runs.
   */
  async listPriceChangeProgress(orgId: string): Promise<PriceChangeProgress[]> {
    try {
      return await readPriceChangeProgress(this.db, {
        kind: 'tier',
        organizationId: orgId,
      });
    } catch (error) {
      this.handleError(error, 'listPriceChangeProgress');
    }
  }

  /**
   * List all tiers including inactive (admin view).
   */
  async listAllTiers(orgId: string): Promise<SubscriptionTier[]> {
    return this.db
      .select()
      .from(subscriptionTiers)
      .where(
        and(
          eq(subscriptionTiers.organizationId, orgId),
          isNull(subscriptionTiers.deletedAt)
        )
      )
      .orderBy(subscriptionTiers.sortOrder);
  }

  /**
   * Reorder tiers. Accepts ordered array of tier IDs.
   * New sortOrder is assigned by array index (1-based).
   *
   * The caller MUST supply every non-deleted tier for the org. A partial
   * list leaves the omitted tiers with their old sortOrder, colliding
   * with the freshly renumbered ones from position 1 upward — the UNIQUE
   * constraint on (organizationId, sortOrder) can accept these because
   * the two-phase temp-offset hop only resolves collisions among the
   * tiers being renumbered.
   */
  async reorderTiers(orgId: string, tierIds: string[]): Promise<void> {
    try {
      // Validate all IDs belong to this org
      const tiers = await this.db
        .select({ id: subscriptionTiers.id })
        .from(subscriptionTiers)
        .where(
          and(
            eq(subscriptionTiers.organizationId, orgId),
            isNull(subscriptionTiers.deletedAt)
          )
        );

      const existingIds = new Set(tiers.map((t) => t.id));
      const providedIds = new Set(tierIds);

      if (providedIds.size !== tierIds.length) {
        throw new ValidationError('Duplicate tier IDs in reorder payload', {
          tierCount: tierIds.length,
          uniqueCount: providedIds.size,
        });
      }

      for (const id of tierIds) {
        if (!existingIds.has(id)) {
          throw new TierNotFoundError(id, { organizationId: orgId });
        }
      }

      if (providedIds.size !== existingIds.size) {
        throw new ValidationError(
          'Reorder must include every tier in the organisation',
          {
            organizationId: orgId,
            provided: providedIds.size,
            expected: existingIds.size,
          }
        );
      }

      // Update sort orders in a single transaction.
      // Uses high-offset temp values (10000+) to avoid both the UNIQUE constraint
      // on (organizationId, sortOrder) and the CHECK constraint (sort_order > 0).
      await this.dbWs.transaction(async (tx) => {
        // Lock every live tier of the org in id order BEFORE the row-by-row
        // updates (lock order, file header). Every plan-access writer takes
        // its tier locks in id order too; updating in payload order instead
        // could hold one tier while waiting on another that a sharer holds,
        // a deadlock (40P01) that aborts one of them. NO KEY UPDATE, not
        // UPDATE (review round 2): uq_subscription_tiers_org_sort is partial,
        // so these UPDATEs need no more, and FOR UPDATE would also block the
        // KEY SHARE every subscription or tick insert takes on a tier.
        await this.lockOrgTiers(tx, orgId);

        // Phase 1: Move all to high temp values to clear the target range
        for (const [i, tierId] of tierIds.entries()) {
          await tx
            .update(subscriptionTiers)
            .set({ sortOrder: 10000 + i + 1 })
            .where(eq(subscriptionTiers.id, tierId));
        }

        // Phase 2: Set to final values (1-based)
        for (const [i, tierId] of tierIds.entries()) {
          await tx
            .update(subscriptionTiers)
            .set({ sortOrder: i + 1, updatedAt: new Date() })
            .where(eq(subscriptionTiers.id, tierId));
        }
      });

      this.obs.info('Subscription tiers reordered', {
        organizationId: orgId,
        tierCount: tierIds.length,
      });
    } catch (error) {
      this.handleError(error, 'reorderTiers');
    }
  }

  /**
   * Mirror a Stripe Dashboard `product.updated` event back into
   * subscriptionTiers. Q1 product decision: Dashboard editing of
   * Codex-managed tier products is in-bounds and auto-propagates.
   *
   * Only name + description mirror today (these are the Stripe Product
   * fields Codex owns). Active/archived flag is deliberately NOT mirrored
   * because `stripe.products.update({ active: false })` is how we
   * soft-delete tiers — following that mirror would create a loop where
   * a DB soft-delete archives the Stripe product, the webhook fires, and
   * we try to re-soft-delete a row already marked deletedAt.
   *
   * Idempotent on replay: when the tier already matches the incoming
   * product fields, returns `{ changed: false }` and writes nothing.
   * Returns null when the event isn't for a Codex-managed tier or the
   * tier no longer exists (deleted after the Dashboard edit was queued).
   */
  async applyStripeProductUpdate(product: Stripe.Product): Promise<{
    tierId: string;
    organizationId: string;
    changed: boolean;
  } | null> {
    if (product.metadata?.codex_type !== 'subscription_tier') return null;
    const orgId = product.metadata.codex_organization_id;
    if (!orgId) return null;

    try {
      const [tier] = await this.db
        .select()
        .from(subscriptionTiers)
        .where(
          and(
            eq(subscriptionTiers.stripeProductId, product.id),
            eq(subscriptionTiers.organizationId, orgId),
            isNull(subscriptionTiers.deletedAt)
          )
        )
        .limit(1);

      if (!tier) return null;

      const newDescription = product.description ?? null;
      const nameChanged = tier.name !== product.name;
      const descriptionChanged = tier.description !== newDescription;

      if (!nameChanged && !descriptionChanged) {
        return { tierId: tier.id, organizationId: orgId, changed: false };
      }

      await this.db
        .update(subscriptionTiers)
        .set({
          ...(nameChanged && { name: product.name }),
          ...(descriptionChanged && { description: newDescription }),
          updatedAt: new Date(),
        })
        .where(eq(subscriptionTiers.id, tier.id));

      this.obs.info('Mirrored Stripe Dashboard product edit to tier', {
        tierId: tier.id,
        organizationId: orgId,
        stripeProductId: product.id,
        nameChanged,
        descriptionChanged,
      });

      return { tierId: tier.id, organizationId: orgId, changed: true };
    } catch (error) {
      this.handleError(error, 'applyStripeProductUpdate');
    }
  }

  /**
   * `price.created` from Stripe: Studio is the ONLY place a tier price is set
   * (docs/payments/subscriptions.md → Price changes). A Price created anywhere
   * else is logged as drift and NOT applied — the tier keeps its Price and no
   * subscriber moves (Codex-2hxff.3). This used to adopt the Price and move
   * every subscriber on it.
   *
   * Studio's own Prices carry `codex_organization_id`; their `price.created`
   * is expected and needs nothing (`updateTier` already wrote the tier — or is
   * about to, if the event outruns its commit). An untagged recurring Price
   * on a tier's Product came from the Dashboard: that is the drift.
   */
  async recordStripePriceDrift(price: Stripe.Price): Promise<void> {
    if (!price.active) return;
    const interval = price.recurring?.interval;
    if (interval !== 'month' && interval !== 'year') return;

    const productId =
      typeof price.product === 'string' ? price.product : price.product?.id;
    if (!productId) return;

    try {
      const [tier] = await this.db
        .select({
          id: subscriptionTiers.id,
          organizationId: subscriptionTiers.organizationId,
          stripePriceMonthlyId: subscriptionTiers.stripePriceMonthlyId,
          stripePriceAnnualId: subscriptionTiers.stripePriceAnnualId,
        })
        .from(subscriptionTiers)
        .where(
          and(
            eq(subscriptionTiers.stripeProductId, productId),
            isNull(subscriptionTiers.deletedAt)
          )
        )
        .limit(1);
      if (!tier) return;

      const currentPriceId =
        interval === 'month'
          ? tier.stripePriceMonthlyId
          : tier.stripePriceAnnualId;
      if (currentPriceId === price.id) return;

      const context = {
        tierId: tier.id,
        organizationId: tier.organizationId,
        interval,
        tierPriceId: currentPriceId,
        stripePriceId: price.id,
        unitAmount: price.unit_amount,
      };
      if (price.metadata?.codex_organization_id) {
        this.obs.info(
          'Studio-created tier Price seen before its tier write; nothing to do',
          context
        );
        return;
      }
      this.obs.error(
        'Tier Price created outside Studio (drift) — NOT applied; set prices in Studio',
        context
      );
    } catch (error) {
      this.handleError(error, 'recordStripePriceDrift');
    }
  }

  /**
   * Resolve a tier by id for an access-check or historic read path,
   * **including soft-deleted (archived) tiers**.
   *
   * Use this for:
   * - Access control (content.minimum_tier_id may point at an archived tier
   *   that active subscribers still reference via subscriptions.tier_id)
   * - Subscription → tier joins in notification/email/reporting paths
   * - Any read where the caller must resolve historic tier metadata (name,
   *   sortOrder, prices) rather than a mutable target
   *
   * Do NOT use for write paths (create / update / delete / new checkout).
   * Those must use the strict private `getTierOrThrow` helper so a
   * soft-deleted tier cannot silently receive new subscriptions or mutations.
   *
   * Returns null when the tier does not exist at all. Archived tiers still
   * resolve.
   */
  async getTierForAccessCheck(
    tierId: string
  ): Promise<SubscriptionTier | null> {
    const [tier] = await this.db
      .select()
      .from(subscriptionTiers)
      .where(eq(subscriptionTiers.id, tierId))
      .limit(1);

    return tier ?? null;
  }

  // ─── Private Helpers ─────────────────────────────────────────────────────

  /**
   * Resolve a tier for a **write path** (update / delete). Throws
   * TierNotFoundError if the tier is missing, belongs to another org, or
   * has been soft-deleted.
   *
   * Read paths that must resolve archived tiers (access checks, historic
   * joins, notification metadata) MUST use the public `getTierForAccessCheck`
   * method instead — it deliberately omits the deletedAt filter.
   */
  private async getTierOrThrow(
    tierId: string,
    orgId: string
  ): Promise<SubscriptionTier> {
    const [tier] = await this.db
      .select()
      .from(subscriptionTiers)
      .where(
        and(
          eq(subscriptionTiers.id, tierId),
          eq(subscriptionTiers.organizationId, orgId),
          isNull(subscriptionTiers.deletedAt)
        )
      )
      .limit(1);

    if (!tier) {
      throw new TierNotFoundError(tierId, { organizationId: orgId });
    }

    return tier;
  }

  /** The org's live tier selling with `stripeProductId`, or null. */
  private async findLiveTierWithProduct(
    orgId: string,
    stripeProductId: string
  ): Promise<SubscriptionTier | null> {
    const [tier] = await this.db
      .select()
      .from(subscriptionTiers)
      .where(
        and(
          eq(subscriptionTiers.organizationId, orgId),
          eq(subscriptionTiers.stripeProductId, stripeProductId),
          isNull(subscriptionTiers.deletedAt)
        )
      )
      .limit(1);
    return tier ?? null;
  }

  /**
   * Put a live tier's Product on sale (Codex-2hxff.66). A create calls this
   * once its row is committed, and its clean-up when a twin's row appeared
   * after the archive, so whichever acts last leaves the Product on sale.
   * Never throws: the tier is saved, so the create succeeded. A failure is
   * logged, because a tier on an archived Product can never be billed.
   */
  private async relistTierProduct(
    tierId: string,
    organizationId: string,
    stripeProductId: string
  ): Promise<void> {
    try {
      await this.stripe.products.update(stripeProductId, { active: true });
    } catch (error) {
      this.obs.error("Could not put a live tier's Stripe product on sale", {
        errorId: crypto.randomUUID(),
        tierId,
        organizationId,
        stripeProductId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Validate that the org has an active Stripe Connect account.
   *
   * The org's account is its current owner's (Codex-2hxff.2; one account per
   * user, Codex-69t7c). An owner with no account, or one missing the
   * charges/payouts capabilities, means the org is not ready.
   */
  private async requireActiveConnect(orgId: string): Promise<void> {
    const account = (await resolveOrganisationPayee(this.db, orgId))?.account;
    if (!account || !account.chargesEnabled || !account.payoutsEnabled) {
      throw new ConnectAccountNotReadyError(orgId);
    }
  }

  /**
   * Roll back Stripe price changes after a DB failure in updateTier.
   *
   * - Archives newly created prices (so they don't remain active in Stripe)
   * - Restores old prices that were archived (so the original state is maintained)
   *
   * Cleanup errors are logged but never mask the original DB error.
   */
  private async rollbackStripePriceChanges(params: {
    createdNewMonthlyId: string | null;
    createdNewAnnualId: string | null;
    archivedOldMonthlyId: string | null;
    archivedOldAnnualId: string | null;
    orgId: string;
    tierId: string;
  }): Promise<void> {
    const {
      createdNewMonthlyId,
      createdNewAnnualId,
      archivedOldMonthlyId,
      archivedOldAnnualId,
      orgId,
      tierId,
    } = params;

    // Archive newly created prices
    if (createdNewMonthlyId) {
      try {
        await this.stripe.prices.update(createdNewMonthlyId, {
          active: false,
          metadata: platformWriteMetadata(),
        });
        this.obs.info('New monthly price archived after DB failure', {
          stripePriceId: createdNewMonthlyId,
          tierId,
          organizationId: orgId,
        });
      } catch (cleanupError) {
        this.obs.error('Failed to archive new monthly price during rollback', {
          stripePriceId: createdNewMonthlyId,
          tierId,
          organizationId: orgId,
          cleanupError:
            cleanupError instanceof Error
              ? cleanupError.message
              : String(cleanupError),
        });
      }
    }

    if (createdNewAnnualId) {
      try {
        await this.stripe.prices.update(createdNewAnnualId, {
          active: false,
          metadata: platformWriteMetadata(),
        });
        this.obs.info('New annual price archived after DB failure', {
          stripePriceId: createdNewAnnualId,
          tierId,
          organizationId: orgId,
        });
      } catch (cleanupError) {
        this.obs.error('Failed to archive new annual price during rollback', {
          stripePriceId: createdNewAnnualId,
          tierId,
          organizationId: orgId,
          cleanupError:
            cleanupError instanceof Error
              ? cleanupError.message
              : String(cleanupError),
        });
      }
    }

    // Restore old prices that were archived
    if (archivedOldMonthlyId) {
      try {
        await this.stripe.prices.update(archivedOldMonthlyId, {
          active: true,
          metadata: platformWriteMetadata(),
        });
        this.obs.info('Old monthly price restored after DB failure', {
          stripePriceId: archivedOldMonthlyId,
          tierId,
          organizationId: orgId,
        });
      } catch (cleanupError) {
        this.obs.error('Failed to restore old monthly price during rollback', {
          stripePriceId: archivedOldMonthlyId,
          tierId,
          organizationId: orgId,
          cleanupError:
            cleanupError instanceof Error
              ? cleanupError.message
              : String(cleanupError),
        });
      }
    }

    if (archivedOldAnnualId) {
      try {
        await this.stripe.prices.update(archivedOldAnnualId, {
          active: true,
          metadata: platformWriteMetadata(),
        });
        this.obs.info('Old annual price restored after DB failure', {
          stripePriceId: archivedOldAnnualId,
          tierId,
          organizationId: orgId,
        });
      } catch (cleanupError) {
        this.obs.error('Failed to restore old annual price during rollback', {
          stripePriceId: archivedOldAnnualId,
          tierId,
          organizationId: orgId,
          cleanupError:
            cleanupError instanceof Error
              ? cleanupError.message
              : String(cleanupError),
        });
      }
    }
  }
}
