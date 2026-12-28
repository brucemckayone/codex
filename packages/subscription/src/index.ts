/**
 * @codex/subscription
 *
 * Subscription service package for Codex platform.
 *
 * Provides:
 * - TierService: Subscription tier CRUD with Stripe Product/Price sync
 * - ConnectAccountService: Stripe Express onboarding and account management (Phase 2)
 * - SubscriptionService: Checkout, webhooks, lifecycle management (Phase 2)
 * - Error classes: Domain-specific subscription errors
 */

// The Q4 rule on a balance below zero, as `MyStripeBalance.negative.rule`
// carries it (Codex-2hxff.30); apps/web reads it from here, not @codex/payments
export type { DebtRule } from '@codex/payments';
// The 08:00 London run, for ecom-api's dispute reconcile, which does no
// late-win work on it (Codex-2hxff.70); ecom-api reads it from here.
export { isBankPayoutRun } from '@codex/payments';
// Re-export validation schemas for convenience
export {
  type BillingInterval,
  billingIntervalEnum,
  type CancelSubscriptionInput,
  type ChangeTierInput,
  type ConnectAccountStatus,
  type CreateCourseSubscriptionCheckoutInput,
  type CreateSubscriptionCheckoutInput,
  type CreateTierInput,
  cancelSubscriptionSchema,
  changeTierSchema,
  connectAccountStatusEnum,
  connectStatusQuerySchema,
  createCourseSubscriptionCheckoutSchema,
  createSubscriptionCheckoutSchema,
  createTierSchema,
  getCurrentSubscriptionQuerySchema,
  getSubscriptionStatsQuerySchema,
  type ListPayoutsQueryInput,
  type ListSubscribersQueryInput,
  listPayoutsQuerySchema,
  listSubscribersQuerySchema,
  type PayoutSourceFilter,
  type PayoutStatusFilter,
  payoutSourceFilterEnum,
  payoutStatusFilterEnum,
  type ReorderTiersInput,
  reorderTiersSchema,
  type SetCourseTierAccessInput,
  type SubscriptionStatus,
  setCourseTierAccessSchema,
  subscriptionStatusEnum,
  type UpdateTierInput,
  type UpsertCourseSubscriptionPlanInput,
  updateTierSchema,
  upsertCourseSubscriptionPlanSchema,
} from '@codex/validation';
// Error classes
export {
  AlreadyCourseSubscribedError,
  AlreadySubscribedError,
  ConnectAccountNotFoundError,
  ConnectAccountNotReadyError,
  CourseNotOnSaleError,
  CourseSubscriptionPlanExistsError,
  CourseSubscriptionPlanNotFoundError,
  CreatorConnectRequiredError,
  isSubscriptionServiceError,
  // Tier change refusals and Keep current plan (Codex-2hxff.16)
  MoveAlreadyLandedError,
  PendingMoveKeepFirstError,
  SpaceNameMismatchError,
  SubscriptionCheckoutError,
  SubscriptionNotFoundError,
  SubscriptionScheduledElsewhereError,
  type SubscriptionServiceError,
  TierChangeCancellingError,
  TierChangeIntervalWhileMovingError,
  TierChangePreviewExpiredError,
  TierChangeTwoStepsError,
  TierHasOnlyItemsError,
  TierHasSubscribersError,
  TierNotFoundError,
  TierSortOrderConflictError,
  wrapError,
  YearlyPriceBelowMonthlyError,
} from './errors';

// Services
export {
  ConnectAccountService,
  // Studio's own Stripe balance, GET /connect/me/balance (Codex-2hxff.29, .30)
  type MyStripeBalance,
  type MyStripeBalanceCause,
  type MyStripeBalanceTowards,
} from './services/connect-account-service';
// The course and tier services as every builder gets them: their writes
// bump the course offers they change (Codex-4mxee.10.18 step 8).
export {
  CourseSubscriptionService,
  TierService,
} from './services/course-offer-bumps';
// Your membership inside an org (Codex-4mxee.10.7): its Stripe reads, and a
// course plan's change of billing
export { CoursePlanBillingService } from './services/course-plan-billing-service';
// Account › Subscriptions' course cards (Codex-2hxff.52)
export type { UserCourseSubscription } from './services/course-subscription-cards';
export {
  COURSE_SUBSCRIPTION_METADATA_TYPE,
  type CourseSubscriptionCheckoutVerifyResult,
  type CourseSubscriptionWebhookResult,
} from './services/course-subscription-service';
export {
  // A move to a cheaper plan waiting for the renewal (Codex-2hxff.16)
  type PendingTierChange,
  SUBSCRIBER_HIDDEN_COLUMNS,
  type SubscriberSubscription,
  type SubscriptionWithOrg,
  type SubscriptionWithTier,
} from './services/member-plan';
export { MembershipBillingService } from './services/membership-billing-service';
export {
  applyDuePendingPriceChange,
  // price.updated skips the platform's own Price updates (no false alert).
  isPlatformPriceWrite,
  PENDING_PRICE_FROM_KEY,
  PENDING_PRICE_ID_KEY,
  PRICE_NOTICE_TIMEOUT_MS,
} from './services/pending-price-change';
// Change card reaches every plan (Codex-4mxee.10.7)
export {
  type CardFollowPlan,
  type CardFollowResult,
  followCustomerDefault,
} from './services/plan-card-follow';
export { PortalPlanPrices } from './services/portal-plan-prices';
// The hourly step that tells and moves people after a price change
// (Codex-2hxff.86)
export {
  PRICE_MOVES_PER_RUN,
  type PriceChangeProgress,
  type PriceMoveStepResult,
} from './services/price-moves-sweep';
export {
  calculateRevenueSplit,
  type RevenueSplit,
} from './services/revenue-split';
export { isClosingRefund } from './services/space-closing-plan';
export {
  PLANS_PER_RUN,
  SpaceClosingService,
} from './services/space-closing-service';
// A second subscription the user already had (Codex-2hxff.15)
export {
  cancelAndRefundDuplicate,
  isDuplicateSubscription,
} from './services/subscription-duplicates';
export {
  type InvalidateForUserArgs,
  type InvalidateForUserOptions,
  type InvalidationLogger,
  type InvalidationReason,
  invalidateForUser,
  type WaitUntilFn,
} from './services/subscription-invalidation';
// Whether a payment paid for the current billing period: support's refund
// preview (Codex-2hxff.28)
export { isCurrentPeriodPayment } from './services/subscription-refund';
export type {
  CreatorEarningsSummary,
  CreatorPayoutBreakdown,
  CreatorPayoutRow,
  CreatorWaitingMoney,
  PayoutDisplayStatus,
  PayoutSummary,
  PayoutWithCreator,
  SubscriberListItem,
  SubscriptionCheckoutVerifyResult,
  TierChangePreview,
  WebhookEmailPayload,
  WebhookHandlerResult,
} from './services/subscription-service';
export {
  type PayoutReleasedMailer,
  SubscriptionService,
} from './services/subscription-service';
export { MOVE_TIER_ID_KEY } from './services/tier-move';
