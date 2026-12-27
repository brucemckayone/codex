import { relations, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { organizations } from './organizations';
import { users } from './users';

/**
 * Subscription Tiers — org-scoped tier definitions
 *
 * Tiers are hierarchical: higher sortOrder = more content access.
 * Each tier has monthly and annual prices (GBP, stored as pence).
 * Stripe Product + Prices are created on tier save and synced on update.
 *
 * Phase 1: Multi-tier, org owner configures. Stripe Prices are immutable —
 * price changes create new Prices and archive old ones.
 */
export const subscriptionTiers = pgTable(
  'subscription_tiers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    name: varchar('name', { length: 100 }).notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').notNull(),
    priceMonthly: integer('price_monthly').notNull(),
    priceAnnual: integer('price_annual').notNull(),

    // Stripe sync — Product + 2 Prices (monthly, annual)
    stripeProductId: varchar('stripe_product_id', { length: 255 }),
    stripePriceMonthlyId: varchar('stripe_price_monthly_id', { length: 255 }),
    stripePriceAnnualId: varchar('stripe_price_annual_id', { length: 255 }),

    isActive: boolean('is_active').notNull().default(true),
    isRecommended: boolean('is_recommended').notNull().default(false),

    // Timestamps
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    // Indexes
    index('idx_subscription_tiers_org_id').on(table.organizationId),
    index('idx_subscription_tiers_org_active').on(
      table.organizationId,
      table.isActive
    ),

    // Unique sortOrder per org (only among non-deleted tiers)
    uniqueIndex('uq_subscription_tiers_org_sort')
      .on(table.organizationId, table.sortOrder)
      .where(sql`${table.deletedAt} IS NULL`),

    // Codex-2pryk WP-6: composite-FK target for `course_tier_access`'s N1
    // guarantee (a tier can only unlock a course in the SAME org). `id` is
    // already unique via the PK; this redundant unique on (id, organization_id)
    // is what a composite FK referencing (id, organization_id) requires.
    uniqueIndex('uq_subscription_tiers_id_org').on(
      table.id,
      table.organizationId
    ),

    // CHECK constraints
    check('check_tier_price_monthly_positive', sql`${table.priceMonthly} >= 0`),
    check('check_tier_price_annual_positive', sql`${table.priceAnnual} >= 0`),
    check('check_tier_sort_order_positive', sql`${table.sortOrder} > 0`),
  ]
);

/**
 * Subscriptions — active subscription records
 *
 * Links a user to an org tier with Stripe subscription lifecycle.
 * Revenue split is snapshotted immutably at creation (same pattern as purchases).
 * Only one active/cancelling subscription per user per org (enforced by unique index).
 *
 * Status flow: incomplete → active → cancelling → cancelled
 *              active → past_due → active (on retry success) or cancelled
 *              active → paused → active (on resume) — Stripe billing pause
 */
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // RESTRICT, never cascade: money history outlives its user (Codex-2hxff.23,
    // docs/payments/README.md). Account deletion anonymises; it never deletes.
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    tierId: uuid('tier_id')
      .notNull()
      .references(() => subscriptionTiers.id, { onDelete: 'restrict' }),

    // Stripe references
    stripeSubscriptionId: varchar('stripe_subscription_id', { length: 255 })
      .notNull()
      .unique(),
    stripeCustomerId: varchar('stripe_customer_id', { length: 255 }).notNull(),

    // Lifecycle
    status: varchar('status', { length: 50 }).notNull(),
    billingInterval: varchar('billing_interval', { length: 10 }).notNull(),
    currentPeriodStart: timestamp('current_period_start', {
      withTimezone: true,
    }).notNull(),
    currentPeriodEnd: timestamp('current_period_end', {
      withTimezone: true,
    }).notNull(),

    // Cancellation
    cancelAtPeriodEnd: boolean('cancel_at_period_end').default(false).notNull(),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelReason: text('cancel_reason'),
    // Structured churn taxonomy (Q7). See CHURN_REASON in @codex/constants.
    // Complements cancel_reason (free-text) — both fields fill in independently.
    churnReason: varchar('churn_reason', { length: 50 }),

    // Set while a chargeback on one of its invoices is open: access is paused
    // (every granting query requires it null) and so is billing (Stripe's
    // `pause_collection`). Not a status: ours mirrors Stripe's on every
    // subscription event, which would overwrite it (Codex-2hxff.9,
    // docs/payments/subscription-disputes.md).
    disputedAt: timestamp('disputed_at', { withTimezone: true }),

    // Stripe ended this subscription (`customer.subscription.deleted`;
    // Stripe's `canceled` is terminal). A tombstone: no later or replayed
    // event brings the row back (Codex-2hxff.15). NULL while it can still
    // change, including `cancelling` and `unpaid`-then-paid.
    endedAt: timestamp('ended_at', { withTimezone: true }),

    // A second subscription to an org the user already subscribed to
    // (Codex-2hxff.15, "Keep the first"): the subscription it duplicated.
    // Written `cancelled`, outside the one-live-per-user index; it grants,
    // pays and emails nothing. Cancelled at Stripe and its payment refunded
    // in full; `duplicate_settled_at` records both done. A NULL there with
    // the marker set is owed, held for support.
    duplicateOfSubscriptionId: uuid('duplicate_of_subscription_id').references(
      (): AnyPgColumn => subscriptions.id,
      { onDelete: 'restrict' }
    ),
    duplicateSettledAt: timestamp('duplicate_settled_at', {
      withTimezone: true,
    }),

    // A move to a cheaper tier that waits for the renewal (Codex-2hxff.16).
    // All three are set together or not at all (the CHECK below). Stripe's
    // item already carries the cheaper Price, so `amount_cents` is the NEXT
    // bill; `held_amount_cents` is what the period was paid at, and "up or
    // down" compares against it while a move waits. `tier_id`, and so
    // access, stays on the current tier until the renewal flips it. Mirrored
    // from the subscription's `codex_move_*` / `codex_hold_*` metadata.
    pendingTierId: uuid('pending_tier_id').references(
      () => subscriptionTiers.id,
      { onDelete: 'restrict' }
    ),
    pendingTierFrom: timestamp('pending_tier_from', { withTimezone: true }),
    heldAmountCents: integer('held_amount_cents'),

    // Leaving yearly billing waits for the year's end too (Codex-2hxff.97). A
    // waiting change of billing period rides the waiting move above (its tier
    // is the current one when only the billing changes) plus the interval it
    // lands on and the first bill after it. Nothing is swapped on Stripe's
    // item meanwhile, so `amount_cents` stays the price paid now and
    // `held_amount_cents` equals it. Mirrored from `codex_move_interval` /
    // `codex_move_amount`.
    pendingBillingInterval: varchar('pending_billing_interval', { length: 10 }),
    pendingAmountCents: integer('pending_amount_cents'),
    // The Stripe subscription schedule that carries the waiting billing
    // change (`subscription.schedule`), mirrored from every subscription
    // event. No CHECK: it lingers past the renewal until the release that
    // follows it.
    stripeScheduleId: varchar('stripe_schedule_id', { length: 255 }),

    // Revenue split snapshot (immutable — calculated at creation, updated on renewal)
    // Platform keeps 10% of gross. Org gets 15% of post-platform. Creators get remainder.
    amountCents: integer('amount_cents').notNull(),
    platformFeeCents: integer('platform_fee_cents').notNull().default(0),
    organizationFeeCents: integer('organization_fee_cents')
      .notNull()
      .default(0),
    creatorPayoutCents: integer('creator_payout_cents').notNull().default(0),

    // Timestamps
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    // Indexes
    index('idx_subscriptions_user_id').on(table.userId),
    index('idx_subscriptions_org_id').on(table.organizationId),
    index('idx_subscriptions_tier_id').on(table.tierId),
    index('idx_subscriptions_stripe_id').on(table.stripeSubscriptionId),
    index('idx_subscriptions_org_status').on(
      table.organizationId,
      table.status
    ),
    index('idx_subscriptions_user_org').on(table.userId, table.organizationId),
    // The waiting moves: a tier delete's count, the price-change fan-out and
    // the hourly flip backstop each look them up by target tier and date.
    index('idx_subscriptions_pending_tier')
      .on(table.pendingTierId, table.pendingTierFrom)
      .where(sql`${table.pendingTierId} IS NOT NULL`),

    // One active subscription per user per org
    uniqueIndex('uq_active_subscription_per_user_org')
      .on(table.userId, table.organizationId)
      .where(sql`${table.status} IN ('active', 'past_due', 'cancelling')`),

    // CHECK constraints
    check(
      'check_subscription_status',
      sql`${table.status} IN ('active', 'past_due', 'cancelling', 'cancelled', 'incomplete', 'paused')`
    ),
    check(
      'check_billing_interval',
      sql`${table.billingInterval} IN ('month', 'year')`
    ),
    // Structured churn taxonomy (Q7). NULL until the user cancels; once
    // populated must match the CHURN_REASON const in @codex/constants.
    // Keep the IN list sorted to match CHURN_REASON for diff-review clarity.
    check(
      'check_churn_reason',
      sql`${table.churnReason} IS NULL OR ${table.churnReason} IN ('too_expensive', 'not_enough_content', 'found_alternative', 'not_using_it', 'technical_issues', 'other')`
    ),
    // A waiting move is all three columns or none: half a move can't be stored.
    check(
      'check_subscription_pending_move',
      sql`(${table.pendingTierId} IS NULL) = (${table.pendingTierFrom} IS NULL) AND (${table.pendingTierId} IS NULL) = (${table.heldAmountCents} IS NULL)`
    ),
    // A waiting change of billing: interval and amount together, only beside a
    // waiting move, onto the OTHER interval, never a negative bill. Every
    // branch is a boolean (IS NULL, or an OR whose NULL side is TRUE), so the
    // CHECK can never evaluate to NULL and pass by default.
    check(
      'check_subscription_pending_billing',
      sql`(${table.pendingBillingInterval} IS NULL) = (${table.pendingAmountCents} IS NULL) AND (${table.pendingBillingInterval} IS NULL OR ${table.pendingTierId} IS NOT NULL) AND (${table.pendingBillingInterval} IS NULL OR (${table.pendingBillingInterval} IN ('month', 'year') AND ${table.pendingBillingInterval} <> ${table.billingInterval})) AND (${table.pendingAmountCents} IS NULL OR ${table.pendingAmountCents} >= 0)`
    ),
    check('check_sub_amount_positive', sql`${table.amountCents} >= 0`),
    check(
      'check_sub_platform_fee_positive',
      sql`${table.platformFeeCents} >= 0`
    ),
    check(
      'check_sub_org_fee_positive',
      sql`${table.organizationFeeCents} >= 0`
    ),
    check(
      'check_sub_creator_payout_positive',
      sql`${table.creatorPayoutCents} >= 0`
    ),
    // Revenue split must equal total
    check(
      'check_sub_revenue_split_equals_total',
      sql`${table.amountCents} = ${table.platformFeeCents} + ${table.organizationFeeCents} + ${table.creatorPayoutCents}`
    ),
  ]
);

/**
 * Each move of a membership from one tier to another: what somebody was on
 * until then. Written by the database itself (`record_membership_move`), for
 * the subscriptions have many writers, and one that forgot would go unseen.
 *
 * Read to say which tier somebody was on on a day: the one they left at the
 * first move after it, else the one they are on. So no row means that they were
 * never on another, which is also what is taken of every move from before this
 * table: the doubt falls for the member.
 */
export const membershipMoves = pgTable(
  'membership_moves',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subscriptionId: uuid('subscription_id')
      .notNull()
      .references(() => subscriptions.id, { onDelete: 'cascade' }),
    fromTierId: uuid('from_tier_id')
      .notNull()
      .references(() => subscriptionTiers.id, { onDelete: 'cascade' }),
    movedAt: timestamp('moved_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('idx_membership_moves_subscription').on(
      table.subscriptionId,
      table.movedAt
    ),
    // For the foreign key: a tier is deleted by its space, and looked for here.
    index('idx_membership_moves_from_tier').on(table.fromTierId),
  ]
);

/**
 * Stripe Connect Accounts — ONE account per user (creator or org owner).
 *
 * A user has exactly one Connect account (`unique(userId)`) which receives
 * ALL of their earnings — from every org agreement they hold AND their own
 * direct sales (Codex-69t7c, D2). An org's part of a sale goes to its owner at
 * the time of the sale (`resolveOrganisationPayee`, @codex/payments, from
 * `organization_ownership_periods`) → that user's single account.
 * `organizationId` below is a NULLABLE, non-identity record of the org the
 * account was first onboarded under; it is not used for resolution.
 *
 * Onboarding: stripe.accounts.create() → stripe.accountLinks.create()
 * Verification: account.updated webhook updates chargesEnabled/payoutsEnabled
 */
export const stripeConnectAccounts = pgTable(
  'stripe_connect_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Nullable, non-identity (Codex-69t7c WP1): the org this account was first
    // onboarded under. Org→account resolution goes through the org's
    // ownership periods, NOT here. `set null` so
    // deleting one org never destroys a user's shared single account.
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    stripeAccountId: varchar('stripe_account_id', { length: 255 })
      .notNull()
      .unique(),

    // Onboarding status
    status: varchar('status', { length: 50 }).notNull().default('onboarding'),
    chargesEnabled: boolean('charges_enabled').notNull().default(false),
    payoutsEnabled: boolean('payouts_enabled').notNull().default(false),
    onboardingCompletedAt: timestamp('onboarding_completed_at', {
      withTimezone: true,
    }),

    // Timestamps
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    // Indexes. The vestigial org index is kept until WP2 drops the column;
    // the former idx_stripe_connect_user_id is removed because the unique
    // constraint below already provides the user_id lookup index.
    index('idx_stripe_connect_org_id').on(table.organizationId),
    index('idx_stripe_connect_stripe_id').on(table.stripeAccountId),

    // ONE Connect account per user (Codex-69t7c WP1). Replaces the prior
    // (user_id, organization_id) composite — a user now has a single account
    // across all orgs; the org→account link is the org's owner at the time of
    // the sale (its ownership periods).
    unique('uq_stripe_connect_user').on(table.userId),

    // CHECK constraint for status
    check(
      'check_connect_status',
      sql`${table.status} IN ('onboarding', 'active', 'restricted', 'disabled')`
    ),
  ]
);

/**
 * Every Connect account a user has had and no longer has (Codex-2hxff.47).
 *
 * A transfer is looked up by its destination, so a payout sent to an account
 * that was later replaced would not be found, and could be sent again. A
 * trigger in migration 0113 writes the old (user, account) here whenever a
 * `stripe_connect_accounts` row is deleted, re-keyed or moved to another
 * user, so a manual support edit is caught too; nothing in the app writes
 * this table. It starts at 0113: an account replaced before then is not in
 * it.
 *
 * `user_id` has no foreign key on purpose: deleting a user cascades to their
 * Connect row, and the trigger's insert would then name a user already
 * deleted in the same statement. A user who can be deleted has no payouts
 * (payouts RESTRICT their user), so their history is never read again.
 */
export const stripeConnectAccountHistory = pgTable(
  'stripe_connect_account_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull(),
    stripeAccountId: varchar('stripe_account_id', { length: 255 }).notNull(),
    replacedAt: timestamp('replaced_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('uq_connect_history_user_account').on(
      table.userId,
      table.stripeAccountId
    ),
  ]
);

/**
 * Pending Payouts — accumulated creator payouts when Connect is unavailable
 *
 * When a creator's Connect account is restricted/disabled but their content
 * is generating subscription revenue, their share accumulates here.
 * Paid out when the creator reconnects their Stripe account.
 */
export const pendingPayouts = pgTable(
  'pending_payouts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // RESTRICT, never cascade: money history outlives its user (Codex-2hxff.23,
    // docs/payments/README.md). Account deletion anonymises; it never deletes.
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    subscriptionId: uuid('subscription_id')
      .notNull()
      .references(() => subscriptions.id, { onDelete: 'restrict' }),

    amountCents: integer('amount_cents').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('gbp'),
    reason: varchar('reason', { length: 100 }).notNull(),
    // 'connect_not_ready' | 'connect_restricted' | 'transfer_failed' | 'min_transfer_floor'
    // (Codex-m644n: min_transfer_floor — amount below feeConfig.minTransferCents,
    //  accumulates until a future invoice pushes it over the threshold.)

    // Resolution
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    stripeTransferId: varchar('stripe_transfer_id', { length: 255 }),

    // Timestamps
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('idx_pending_payouts_user_id').on(table.userId),
    index('idx_pending_payouts_org_id').on(table.organizationId),
    index('idx_pending_payouts_unresolved').on(table.userId, table.resolvedAt),

    check('check_pending_payout_positive', sql`${table.amountCents} > 0`),
    check(
      'check_pending_payout_reason',
      sql`${table.reason} IN ('connect_not_ready', 'connect_restricted', 'transfer_failed', 'min_transfer_floor')`
    ),
  ]
);

// ─── Relations ───────────────────────────────────────────────────────────────

export const subscriptionTiersRelations = relations(
  subscriptionTiers,
  ({ one, many }) => ({
    organization: one(organizations, {
      fields: [subscriptionTiers.organizationId],
      references: [organizations.id],
    }),
    subscriptions: many(subscriptions),
  })
);

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  user: one(users, {
    fields: [subscriptions.userId],
    references: [users.id],
  }),
  organization: one(organizations, {
    fields: [subscriptions.organizationId],
    references: [organizations.id],
  }),
  tier: one(subscriptionTiers, {
    fields: [subscriptions.tierId],
    references: [subscriptionTiers.id],
  }),
}));

export const stripeConnectAccountsRelations = relations(
  stripeConnectAccounts,
  ({ one }) => ({
    organization: one(organizations, {
      fields: [stripeConnectAccounts.organizationId],
      references: [organizations.id],
    }),
    user: one(users, {
      fields: [stripeConnectAccounts.userId],
      references: [users.id],
    }),
  })
);

export const pendingPayoutsRelations = relations(pendingPayouts, ({ one }) => ({
  user: one(users, {
    fields: [pendingPayouts.userId],
    references: [users.id],
  }),
  organization: one(organizations, {
    fields: [pendingPayouts.organizationId],
    references: [organizations.id],
  }),
  subscription: one(subscriptions, {
    fields: [pendingPayouts.subscriptionId],
    references: [subscriptions.id],
  }),
}));

// ─── Type Exports ────────────────────────────────────────────────────────────

export type SubscriptionTier = typeof subscriptionTiers.$inferSelect;

/**
 * The seven columns the org pages read from the public tier list: no Stripe
 * product or price ids, no org id, no timestamps, no `isActive` (the public
 * list is active-only). `TierService.listTiers` selects exactly these, and
 * the web app's `SubscriptionTier` is this type, so a page that reads a
 * dropped field fails to typecheck instead of reading `undefined`.
 */
export type PublicSubscriptionTier = Pick<
  SubscriptionTier,
  | 'id'
  | 'name'
  | 'description'
  | 'sortOrder'
  | 'priceMonthly'
  | 'priceAnnual'
  | 'isRecommended'
>;
export type NewSubscriptionTier = typeof subscriptionTiers.$inferInsert;

export type Subscription = typeof subscriptions.$inferSelect;
export type NewSubscription = typeof subscriptions.$inferInsert;

export type StripeConnectAccount = typeof stripeConnectAccounts.$inferSelect;
export type NewStripeConnectAccount = typeof stripeConnectAccounts.$inferInsert;

export type PendingPayout = typeof pendingPayouts.$inferSelect;
export type NewPendingPayout = typeof pendingPayouts.$inferInsert;
