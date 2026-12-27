/**
 * A portal's monthly and yearly price, set by a publish from the portal maker.
 * It asks in this order (`PlanPrices` in @codex/access, whose shape this has):
 *
 * 1. `add`, before anything is written with us: what is new is made at Stripe.
 * 2. `write`, in the publish's own transaction: the plan's row.
 *
 * Nothing is ever put away at Stripe, by a publish that failed or by one that
 * went well. A price that isn't sold any more stays active there with nothing
 * of ours naming it: a checkout takes the price in the plan's row and no other,
 * and who pays an old one goes on paying it.
 */
import { CURRENCY, stripeEnvMetadata } from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import { courseSubscriptionPlans } from '@codex/database/schema';
import { ConflictError, InternalServiceError } from '@codex/service-errors';
import { and, eq, isNull } from 'drizzle-orm';
import type Stripe from 'stripe';
import { COURSE_SUBSCRIPTION_METADATA_TYPE } from './course-subscription-service';

type Tx = Parameters<Parameters<DatabaseClient['transaction']>[0]>[0];
type Plan = typeof courseSubscriptionPlans.$inferSelect;
interface Price {
  monthly: number | null;
  yearly: number | null;
}

/** What a publish says of it. */
export interface PortalPlanChange {
  organizationId: string;
  courseId: string;
  title: string;
  next: Price;
  /** The portal and the number of its draft: the same for the same press. */
  key: string;
}

/** What is there at Stripe for it; null when it is sold so no more. */
export type AddedPlanPrices = {
  stripeProductId: string;
  stripePriceMonthlyId: string;
  stripePriceAnnualId: string;
  priceMonthly: number;
  priceAnnual: number;
  /** The row it was worked out from, or null when there was none. */
  from: Pick<
    Plan,
    'id' | 'stripePriceMonthlyId' | 'stripePriceAnnualId'
  > | null;
} | null;

export class PortalPlanPrices {
  constructor(
    private readonly on: {
      db: DatabaseClient;
      stripe: Stripe;
      environment: string;
    }
  ) {}

  /**
   * The keys hold the environment, the portal, the draft, the interval, the
   * amount and the hour (UTC): the same press again gives the same prices, and
   * a failure that Stripe keeps under a key ends with the hour. Two presses on
   * either side of it make two sets; the row names the one written with it.
   */
  async add({
    organizationId,
    courseId,
    title,
    next: { monthly, yearly },
    key,
  }: PortalPlanChange): Promise<AddedPlanPrices> {
    if (monthly === null || yearly === null) return null;
    const { stripe, environment } = this.on;
    const plan = await planOf(this.on.db, courseId);
    const at = new Date().toISOString();
    const base = `${environment}-portal-${key}-${at.slice(0, 13)}`;
    // What each is, for whoever looks at Stripe's dashboard. No names.
    const metadata = {
      codex_organization_id: organizationId,
      codex_course_id: courseId,
      codex_type: COURSE_SUBSCRIPTION_METADATA_TYPE,
      codex_portal_draft: key,
      ...stripeEnvMetadata(environment),
    };

    const product =
      plan?.stripeProductId ??
      (
        await stripe.products.create(
          { name: `${title} — Subscription`, metadata },
          { idempotencyKey: `portal-plan-product-${base}` }
        )
      ).id;
    // Today's builder puts it away when it takes a price off sale.
    if (plan?.stripeProductId && !plan.isActive)
      await stripe.products.update(product, { active: true });

    const price = async (
      interval: 'month' | 'year',
      amount: number,
      has: { amount: number | undefined; id: string | null | undefined }
    ): Promise<string> => {
      if (has.id && has.amount === amount) return has.id;
      const made = await stripe.prices.create(
        {
          product,
          unit_amount: amount,
          currency: CURRENCY.GBP,
          recurring: { interval },
          metadata: { ...metadata, interval },
        },
        { idempotencyKey: `portal-plan-price-${interval}-${base}-${amount}` }
      );
      return made.id;
    };
    const [stripePriceMonthlyId, stripePriceAnnualId] = await Promise.all([
      price('month', monthly, {
        amount: plan?.priceMonthly,
        id: plan?.stripePriceMonthlyId,
      }),
      price('year', yearly, {
        amount: plan?.priceAnnual,
        id: plan?.stripePriceAnnualId,
      }),
    ]);
    return {
      stripeProductId: product,
      stripePriceMonthlyId,
      stripePriceAnnualId,
      priceMonthly: monthly,
      priceAnnual: yearly,
      from: plan ?? null,
    };
  }

  /**
   * Null: nobody has to be told. A price that somebody pays is never made
   * another here (`isHeld` in @codex/validation), so none is written down to be
   * told of either.
   */
  async write(
    tx: Tx,
    { courseId }: PortalPlanChange,
    added: AddedPlanPrices
  ): Promise<null> {
    const plan = await planOf(tx, courseId, true);
    if (!added) {
      if (plan)
        await tx
          .update(courseSubscriptionPlans)
          .set({ isActive: false })
          .where(eq(courseSubscriptionPlans.id, plan.id));
      return null;
    }
    const { from, ...sold } = added;
    // Today's builder may have set another since: a portal's first publish.
    if (
      plan?.id !== from?.id ||
      plan?.stripePriceMonthlyId !== from?.stripePriceMonthlyId ||
      plan?.stripePriceAnnualId !== from?.stripePriceAnnualId
    )
      throw new ConflictError(
        'What this portal is sold for was changed at this moment. Open it again.',
        { courseId }
      );
    const [written] = plan
      ? await tx
          .update(courseSubscriptionPlans)
          .set({ ...sold, isActive: true })
          .where(eq(courseSubscriptionPlans.id, plan.id))
          .returning()
      : await tx
          .insert(courseSubscriptionPlans)
          .values({ courseId, ...sold })
          .returning();
    if (!written)
      throw new InternalServiceError('The price of a portal was not written', {
        courseId,
      });
    return null;
  }
}

/** The one row of a course's plan, sold or not. */
async function planOf(
  db: DatabaseClient | Tx,
  courseId: string,
  held = false
): Promise<Plan | undefined> {
  const its = db
    .select()
    .from(courseSubscriptionPlans)
    .where(
      and(
        eq(courseSubscriptionPlans.courseId, courseId),
        isNull(courseSubscriptionPlans.deletedAt)
      )
    );
  const [plan] = await (held ? its.for('update') : its);
  return plan;
}
