/**
 * The course offers a subscription write changes (Codex-4mxee.10.18 step 8).
 *
 * A course's offer (`CourseAccessService.getCourseOffer`) is cached by its
 * course id, all but the viewer's `entitled`. Two of its inputs are written
 * here:
 * - a course's subscription plan (`CourseSubscriptionService` createPlan,
 *   savePlanPrices, deactivatePlan): that course's offer;
 * - a tier's name and prices, its deletion, and a copy of another tier's
 *   access at its creation (`TierService` updateTier, deleteTier,
 *   applyStripeProductUpdate, createTier): the offer of every course of the
 *   org, as any of them may carry it.
 *
 * Each write bumps them once it is over, whether it committed, failed before
 * writing, or wrote and rolled part of itself back: the cached offer is then
 * never older than what it was read from, and a bump that was not needed
 * costs one read. The service registry builds these two in place of the
 * services they extend, so every caller of a write (a route, the webhook)
 * bumps. They extend rather than edit the services: a money file never grows
 * (docs/architecture/rules.md, SIZE).
 */
import type { CourseOfferCache } from '@codex/shared-types';
import type Stripe from 'stripe';
import { CourseSubscriptionService } from './course-subscription-service';
import { TierService } from './tier-service';

type WithOffers<Config> = Config & {
  /** The registry's offer cache; absent → no bumps (unit tests). */
  offers?: CourseOfferCache;
};

/** {@link CourseSubscriptionService}, its plan writes bumping their course's offer. */
export class OfferBumpingCourseSubscriptionService extends CourseSubscriptionService {
  private readonly offers?: CourseOfferCache;

  constructor(
    config: WithOffers<
      ConstructorParameters<typeof CourseSubscriptionService>[0]
    >,
    stripe: Stripe
  ) {
    super(config, stripe);
    this.offers = config.offers;
  }

  override async createPlan(
    ...args: Parameters<CourseSubscriptionService['createPlan']>
  ) {
    try {
      return await super.createPlan(...args);
    } finally {
      this.offers?.changed([args[1]]);
    }
  }

  override async savePlanPrices(
    ...args: Parameters<CourseSubscriptionService['savePlanPrices']>
  ) {
    try {
      return await super.savePlanPrices(...args);
    } finally {
      this.offers?.changed([args[1]]);
    }
  }

  override async deactivatePlan(
    ...args: Parameters<CourseSubscriptionService['deactivatePlan']>
  ) {
    try {
      return await super.deactivatePlan(...args);
    } finally {
      this.offers?.changed([args[1]]);
    }
  }
}

/** {@link TierService}, its writes bumping the offers of the org's courses. */
export class OfferBumpingTierService extends TierService {
  private readonly offers?: CourseOfferCache;

  constructor(
    config: WithOffers<ConstructorParameters<typeof TierService>[0]>,
    stripe: Stripe
  ) {
    super(config, stripe);
    this.offers = config.offers;
  }

  /** Only a copy changes an offer: a new tier with no access is in none. */
  override async createTier(...args: Parameters<TierService['createTier']>) {
    const [orgId, input] = args;
    try {
      return await super.createTier(...args);
    } finally {
      if (input.copyAccessFromTierId) await this.offers?.changedInOrg(orgId);
    }
  }

  override async updateTier(...args: Parameters<TierService['updateTier']>) {
    try {
      return await super.updateTier(...args);
    } finally {
      await this.offers?.changedInOrg(args[1]);
    }
  }

  /** It leaves every offer that named it, and a move puts courses in others. */
  override async deleteTier(...args: Parameters<TierService['deleteTier']>) {
    try {
      return await super.deleteTier(...args);
    } finally {
      await this.offers?.changedInOrg(args[1]);
    }
  }

  /** A Dashboard rename, once it changed the tier. */
  override async applyStripeProductUpdate(
    ...args: Parameters<TierService['applyStripeProductUpdate']>
  ) {
    const result = await super.applyStripeProductUpdate(...args);
    if (result?.changed) await this.offers?.changedInOrg(result.organizationId);
    return result;
  }
}
