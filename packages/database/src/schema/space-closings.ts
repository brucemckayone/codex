import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { courseSubscriptions } from './course-commerce';
import { organizations } from './organizations';
import { subscriptions } from './subscriptions';

/**
 * The plans a closing space still has to end: one row per membership and per
 * portal's own plan, written in the transaction that marks the space as
 * closing (`organizations.closing_at`). The space is closed (`deleted_at`)
 * once every row is `told`.
 *
 * `state` is how far a plan is, so a closing that stopped halfway goes on
 * where it was:
 * - `listed`: to be ended at Stripe;
 * - `ended`: ended there, at `ended_at` by Stripe's own clock. The days left
 *   are counted from that time and never from now, so a try made again pays
 *   back the same amount;
 * - `paid_back`: what was owed is refunded, or nothing was. `money` says which,
 *   for the letter;
 * - `told`: the letter is claimed. Nothing is left to do.
 *
 * `was_set_to_end`: it was set to end already when the closing began. A member
 * who cancels after that loses nothing by it.
 *
 * `money`:
 * - `paid_back`: `refund_cents` in all, for `days_left` days. `refund_parts` are
 *   its refunds, one for each payment;
 * - `nothing`: no paid days were left (paused, or it had ended by itself);
 * - `due_dropped`: none either, and a payment that was due is dropped;
 * - `own_choice`: its member had set it to end (`set_to_end_by_member`), and
 *   gets nothing back for the days that were left (owner, 28 December 2026).
 *   One that the space had set to end, for its creator left, is paid back;
 * - `bank_decides`: a payment for it is in dispute, and Stripe refunds none;
 * - `credit`: customer credit paid some or all of the days, and that is not
 *   given back, so the card gets less than they are worth (`refund_cents` may
 *   be 0). Support is told.
 *
 * Three tries that failed hold a row (`held_reason`), as a price move's do:
 * support is alerted, and it is tried again once support lets it go.
 * `claimed_until` is the lease of whoever is working on it now.
 */
export const spaceClosingPlans = pgTable(
  'space_closing_plans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'restrict' }),
    subscriptionId: uuid('subscription_id').references(() => subscriptions.id, {
      onDelete: 'restrict',
    }),
    courseSubscriptionId: uuid('course_subscription_id').references(
      () => courseSubscriptions.id,
      { onDelete: 'restrict' }
    ),

    wasSetToEnd: boolean('was_set_to_end').notNull().default(false),
    state: varchar('state', { length: 16 }).notNull().default('listed'),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    // Read before it is ended, which overwrites the date Stripe tells it by.
    setToEndByMember: boolean('set_to_end_by_member').notNull().default(false),
    money: varchar('money', { length: 16 }),
    daysLeft: integer('days_left').notNull().default(0),
    refundCents: integer('refund_cents').notNull().default(0),
    refundParts: integer('refund_parts')
      .array()
      .notNull()
      .default(sql`'{}'::integer[]`),

    tries: integer('tries').notNull().default(0),
    claimedUntil: timestamp('claimed_until', { withTimezone: true }),
    heldReason: varchar('held_reason', { length: 64 }),
    lastErrorId: varchar('last_error_id', { length: 64 }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    // A plan ends once: a space closed a second time lists its new ones only.
    uniqueIndex('uq_space_closing_plans_subscription')
      .on(table.subscriptionId)
      .where(sql`${table.subscriptionId} IS NOT NULL`),
    uniqueIndex('uq_space_closing_plans_course_subscription')
      .on(table.courseSubscriptionId)
      .where(sql`${table.courseSubscriptionId} IS NOT NULL`),
    index('idx_space_closing_plans_open')
      .on(table.organizationId, table.createdAt)
      .where(sql`${table.state} <> 'told'`),

    check(
      'check_space_closing_plans_one_plan',
      sql`(${table.subscriptionId} IS NULL) <> (${table.courseSubscriptionId} IS NULL)`
    ),
    check(
      'check_space_closing_plans_state',
      sql`${table.state} IN ('listed', 'ended', 'paid_back', 'told')`
    ),
    check(
      'check_space_closing_plans_ended_at',
      sql`(${table.state} = 'listed') = (${table.endedAt} IS NULL)`
    ),
    check(
      'check_space_closing_plans_money',
      sql`(${table.state} IN ('paid_back', 'told')) = (${table.money} IS NOT NULL) AND (${table.money} IS NULL OR ${table.money} IN ('paid_back', 'nothing', 'due_dropped', 'own_choice', 'bank_decides', 'credit'))`
    ),
    check(
      'check_space_closing_plans_amounts',
      sql`${table.daysLeft} >= 0 AND ${table.refundCents} >= 0 AND (${table.refundCents} = 0) = (cardinality(${table.refundParts}) = 0)`
    ),
  ]
);

export const spaceClosingPlansRelations = relations(
  spaceClosingPlans,
  ({ one }) => ({
    organization: one(organizations, {
      fields: [spaceClosingPlans.organizationId],
      references: [organizations.id],
    }),
    subscription: one(subscriptions, {
      fields: [spaceClosingPlans.subscriptionId],
      references: [subscriptions.id],
    }),
    courseSubscription: one(courseSubscriptions, {
      fields: [spaceClosingPlans.courseSubscriptionId],
      references: [courseSubscriptions.id],
    }),
  })
);

export type SpaceClosingPlan = typeof spaceClosingPlans.$inferSelect;
export type NewSpaceClosingPlan = typeof spaceClosingPlans.$inferInsert;
