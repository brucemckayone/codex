/**
 * The course offers a subscription write changes (Codex-4mxee.10.18 step 8).
 *
 * A course's offer (`CourseAccessService.getCourseOffer`) is cached by its
 * course id, all but the viewer's `entitled`. Two of its inputs are written
 * here:
 * - a course's subscription plan (createPlan, savePlanPrices,
 *   deactivatePlan): that course's offer;
 * - a tier's name and prices, its deletion, and a copy of another tier's
 *   access at its creation (updateTier, deleteTier, applyStripeProductUpdate,
 *   createTier): the offer of every course of the org, as any may carry it.
 *
 * Each write bumps them once it is over, whether it committed, failed before
 * writing, or rolled back: the cached offer is then never older than what it
 * was read from, and a bump that was not needed costs one read. A bump never
 * runs inside a write's transaction: it runs after the write's method has
 * returned or thrown, by which time its transaction has committed or rolled
 * back.
 *
 * These ARE the package's `CourseSubscriptionService` and `TierService`
 * (`index.ts` exports them under those names), so whoever builds one outside
 * this package (the service registry, for every route, webhook and cron)
 * builds the one that bumps, and must say which offer cache it bumps
 * (`offers`, `undefined` for none). They extend the services rather than edit
 * them: a money file never grows (docs/architecture/rules.md, SIZE).
 */
import type { CourseOfferCache } from '@codex/shared-types';
import type Stripe from 'stripe';
import { CourseSubscriptionService as CourseSubscriptionWrites } from './course-subscription-service';
import { TierService as TierWrites } from './tier-service';

type WithOffers<Config> = Config & {
  /** The registry's offer cache; `undefined` → no bumps (a unit test). */
  offers: CourseOfferCache | undefined;
};

/** The course subscription service, its plan writes bumping their course's offer. */
export class CourseSubscriptionService extends CourseSubscriptionWrites {
  private readonly offers: CourseOfferCache | undefined;

  constructor(
    config: WithOffers<
      ConstructorParameters<typeof CourseSubscriptionWrites>[0]
    >,
    stripe: Stripe
  ) {
    super(config, stripe);
    this.offers = config.offers;
  }

  override async createPlan(
    ...args: Parameters<CourseSubscriptionWrites['createPlan']>
  ) {
    try {
      return await super.createPlan(...args);
    } finally {
      this.offers?.changed([args[1]]);
    }
  }

  override async savePlanPrices(
    ...args: Parameters<CourseSubscriptionWrites['savePlanPrices']>
  ) {
    try {
      return await super.savePlanPrices(...args);
    } finally {
      this.offers?.changed([args[1]]);
    }
  }

  override async deactivatePlan(
    ...args: Parameters<CourseSubscriptionWrites['deactivatePlan']>
  ) {
    try {
      return await super.deactivatePlan(...args);
    } finally {
      this.offers?.changed([args[1]]);
    }
  }
}

/** The tier service, its writes bumping the offers of the org's courses. */
export class TierService extends TierWrites {
  private readonly offers: CourseOfferCache | undefined;

  constructor(
    config: WithOffers<ConstructorParameters<typeof TierWrites>[0]>,
    stripe: Stripe
  ) {
    super(config, stripe);
    this.offers = config.offers;
  }

  /** Only a copy changes an offer: a new tier with no access is in none. */
  override async createTier(...args: Parameters<TierWrites['createTier']>) {
    const [orgId, input] = args;
    try {
      return await super.createTier(...args);
    } finally {
      if (input.copyAccessFromTierId) await this.offers?.changedInOrg(orgId);
    }
  }

  override async updateTier(...args: Parameters<TierWrites['updateTier']>) {
    try {
      return await super.updateTier(...args);
    } finally {
      await this.offers?.changedInOrg(args[1]);
    }
  }

  /** It leaves every offer that named it, and a move puts courses in others. */
  override async deleteTier(...args: Parameters<TierWrites['deleteTier']>) {
    try {
      return await super.deleteTier(...args);
    } finally {
      await this.offers?.changedInOrg(args[1]);
    }
  }

  /** A Dashboard rename, once it changed the tier. */
  override async applyStripeProductUpdate(
    ...args: Parameters<TierWrites['applyStripeProductUpdate']>
  ) {
    const result = await super.applyStripeProductUpdate(...args);
    if (result?.changed) await this.offers?.changedInOrg(result.organizationId);
    return result;
  }
}
