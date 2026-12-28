import { z } from 'zod';
import { mediaTypeEnum } from '../content/content-schemas';
import {
  createSanitizedStringSchema,
  urlSchema,
  uuidSchema,
} from '../primitives';

// ============================================
// Enums (must match database CHECK constraints)
// ============================================

export const templateScopeEnum = z.enum(['global', 'organization', 'creator']);
export type TemplateScope = z.infer<typeof templateScopeEnum>;

export const templateStatusEnum = z.enum(['draft', 'active', 'archived']);
export type TemplateStatus = z.infer<typeof templateStatusEnum>;

// ============================================
// Template Name Validation
// ============================================

// Template names are kebab-case identifiers (e.g., 'email-verification')
export const templateNameSchema = z
  .string()
  .min(3, 'Template name must be at least 3 characters')
  .max(100, 'Template name must be at most 100 characters')
  .regex(
    /^[a-z][a-z0-9-]*[a-z0-9]$/,
    'Template name must be kebab-case (lowercase letters, numbers, hyphens)'
  );

// ============================================
// Template Content Validation
// ============================================

export const templateSubjectSchema = z
  .string()
  .min(1, 'Subject is required')
  .max(500, 'Subject must be at most 500 characters');

export const templateBodySchema = z
  .string()
  .min(10, 'Body must be at least 10 characters')
  .max(100000, 'Body must be at most 100,000 characters');

// ============================================
// Create Template Schemas (per scope)
// ============================================

// Base fields for all templates
const templateContentFields = {
  name: templateNameSchema,
  subject: templateSubjectSchema,
  htmlBody: templateBodySchema,
  textBody: templateBodySchema,
  description: createSanitizedStringSchema(0, 1000, 'Description').optional(),
  status: templateStatusEnum.default('draft'),
};

// Global template (platform owner only)
export const createGlobalTemplateSchema = z.object({
  ...templateContentFields,
});
export type CreateGlobalTemplateInput = z.infer<
  typeof createGlobalTemplateSchema
>;

// Organization template
export const createOrgTemplateSchema = z.object({
  ...templateContentFields,
});
export type CreateOrgTemplateInput = z.infer<typeof createOrgTemplateSchema>;

// Creator template
export const createCreatorTemplateSchema = z.object({
  ...templateContentFields,
  organizationId: uuidSchema.optional(), // Optional org association for visibility
});
export type CreateCreatorTemplateInput = z.infer<
  typeof createCreatorTemplateSchema
>;

// ============================================
// Update Template Schema
// ============================================

export const updateTemplateSchema = z.object({
  subject: templateSubjectSchema.optional(),
  htmlBody: templateBodySchema.optional(),
  textBody: templateBodySchema.optional(),
  description: createSanitizedStringSchema(0, 1000, 'Description')
    .optional()
    .nullable(),
  status: templateStatusEnum.optional(),
});
export type UpdateTemplateInput = z.infer<typeof updateTemplateSchema>;

// ============================================
// Query Schemas
// ============================================

export const listTemplatesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: templateStatusEnum.optional(),
  scope: templateScopeEnum.optional(),
});
export type ListTemplatesQuery = z.infer<typeof listTemplatesQuerySchema>;

// ============================================
// Preview/Test Send Schemas
// ============================================

export const previewTemplateSchema = z.object({
  // Test data to render template with
  // Limited to 50 keys to prevent DoS via large data objects
  data: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .refine(
      (obj) => Object.keys(obj).length <= 50,
      'Maximum 50 data keys allowed'
    )
    .default({}),
});
export type PreviewTemplateInput = z.infer<typeof previewTemplateSchema>;

export const testSendTemplateSchema = z.object({
  // Email address to send test to, without the spaces round a pasted one
  recipientEmail: z.string().trim().email('Invalid email address'),
  // Optional test data (limited to 50 keys)
  data: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .refine(
      (obj) => Object.keys(obj).length <= 50,
      'Maximum 50 data keys allowed'
    )
    .default({}),
});
export type TestSendTemplateInput = z.infer<typeof testSendTemplateSchema>;

// ============================================
// Send Email Schema (for service layer)
// ============================================

export const sendEmailSchema = z.object({
  templateName: templateNameSchema,
  recipientEmail: z.string().email(),
  recipientName: z.string().optional(),
  data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  organizationId: uuidSchema.optional(),
  creatorId: z.string().optional(),
});
export type SendEmailInput = z.infer<typeof sendEmailSchema>;

// ============================================
// Template Data Contracts (per template type)
// ============================================

export const emailVerificationDataSchema = z.object({
  userName: z.string(),
  verificationUrl: z.string().url(),
  expiryHours: z.string(),
});

export const passwordResetDataSchema = z.object({
  userName: z.string(),
  resetUrl: z.string().url(),
  expiryHours: z.string(),
});

export const passwordChangedDataSchema = z.object({
  userName: z.string(),
  supportUrl: z.string().url().optional(),
});

export const purchaseReceiptDataSchema = z.object({
  userName: z.string(),
  contentTitle: z.string(),
  priceFormatted: z.string(), // e.g., "£9.99"
  purchaseDate: z.string(),
  contentUrl: z.string().url(),
  orgName: z.string().optional(),
});

// ============================================
// Commerce Templates
// ============================================

export const subscriptionCreatedDataSchema = z.object({
  userName: z.string(),
  planName: z.string(),
  priceFormatted: z.string(),
  billingInterval: z.string(),
  nextBillingDate: z.string(),
  manageUrl: z.string().url(),
});

export const subscriptionRenewedDataSchema = z.object({
  userName: z.string(),
  planName: z.string(),
  priceFormatted: z.string(),
  billingDate: z.string(),
  nextBillingDate: z.string(),
  manageUrl: z.string().url(),
});

export const paymentFailedDataSchema = z.object({
  userName: z.string(),
  planName: z.string(),
  priceFormatted: z.string(),
  retryDate: z.string(),
  updatePaymentUrl: z.string().url(),
});

export const subscriptionCancelledDataSchema = z.object({
  userName: z.string(),
  planName: z.string(),
  accessEndDate: z.string(),
  resubscribeUrl: z.string().url(),
});

/**
 * Subscription tier price change notice (Q1.3 — Codex-7kc83).
 *
 * Sent to every active/cancelling subscriber when a tier's canonical
 * Stripe Price changes (Codex-UI edit or Stripe Dashboard sync-back).
 * Copy intentionally neutral — reads correctly for increase OR decrease
 * OR identical amounts (rare edge case). All three legally / Stripe-
 * recommended elements are non-negotiable: old price, new price,
 * effective date, and a cancel-before-effective-date path via manageUrl.
 *
 * Category is transactional (billing lifecycle, not marketable) so the
 * notification-preferences opt-out does NOT apply — subscribers cannot
 * silently miss a price change notice.
 */
export const subscriptionTierPriceChangeDataSchema = z.object({
  userName: z.string(),
  planName: z.string(),
  /** Previously-billed price formatted as GBP, e.g. "£9.99". */
  oldPriceFormatted: z.string(),
  /** New price that will bill on the next cycle, formatted as GBP. */
  newPriceFormatted: z.string(),
  /** Billing cadence label — "month" or "year". */
  billingInterval: z.string(),
  /** Locale-formatted date the new price takes effect (next billing cycle). */
  effectiveDate: z.string(),
  /** Billing portal / manage-subscription URL where the subscriber can cancel. */
  manageUrl: z.string().url(),
});

export const refundProcessedDataSchema = z.object({
  userName: z.string(),
  contentTitle: z.string(),
  /** This refund's amount: a charge refunded in parts sends one email each. */
  refundAmount: z.string(),
  originalAmount: z.string(),
  refundDate: z.string(),
  /** Whether a purchase's buyer keeps access (P-1); empty for a subscription. */
  accessNote: z.string().optional(),
});

/**
 * A buyer's purchase or course is back after a chargeback lost and then won
 * (Codex-2hxff.70, Q5). The renderer has no conditionals, so the sender
 * composes the clause after the title and the button for an item or a course.
 */
export const purchaseAccessRestoredDataSchema = z.object({
  userName: z.string(),
  contentTitle: z.string(),
  /** After the title: "so it's back in your library and ready to watch." */
  accessSentence: z.string().min(1),
  amount: z.string(),
  paidOn: z.string(),
  itemUrl: z.string().url(),
  buttonLabel: z.string().min(1),
});

// ============================================
// Organization Templates
// ============================================

/**
 * Adding someone makes them a member at once, so nothing is accepted and
 * nothing expires (Codex-bnxhw). `orgUrl` opens the organisation: its Studio
 * for an admin or creator, its home page for a member. `roleLabel` reads
 * after "as": "an admin", "a creator", "a member". `roleName` is the plain
 * role, for a customised copy that still reads it: migration 0117 moved the
 * stock row's "as a {{roleName}}" to "as {{roleLabel}}".
 */
export const orgMemberInvitationDataSchema = z.object({
  inviterName: z.string(),
  orgName: z.string(),
  roleName: z.string(),
  roleLabel: z.string(),
  orgUrl: z.string().url(),
});

export const memberRoleChangedDataSchema = z.object({
  userName: z.string(),
  orgName: z.string(),
  oldRole: z.string(),
  newRole: z.string(),
});

export const memberRemovedDataSchema = z.object({
  userName: z.string(),
  orgName: z.string(),
});

// Ownership transfer (Codex-2hxff.2). Copy is the reviewed mockup's state 10.

/** To the recipient, when the owner offers them ownership. */
export const ownershipOfferedDataSchema = z.object({
  recipientName: z.string(),
  offeredByName: z.string(),
  orgName: z.string(),
  expiresAtDisplay: z.string(),
  deepLinkUrl: urlSchema,
});

/** To the new owner, the previous owner and every other active admin. */
export const ownershipTransferredDataSchema = z.object({
  orgName: z.string(),
  newOwnerName: z.string(),
  previousOwnerName: z.string(),
  transferredAtDisplay: z.string(),
  deepLinkUrl: urlSchema,
});

/**
 * To the owner, when their offer is declined or withdrawn because the
 * recipient stopped being eligible. An expired offer sends no email.
 */
export const ownershipOfferClosedDataSchema = z.object({
  ownerName: z.string(),
  recipientName: z.string(),
  orgName: z.string(),
  outcome: z.enum(['declined', 'withdrawn']),
  outcomeSentence: z.string(),
  deepLinkUrl: urlSchema,
});

// ============================================
// Auth / Onboarding Templates
// ============================================

export const welcomeDataSchema = z.object({
  userName: z.string(),
  loginUrl: z.string().url(),
  exploreUrl: z.string().url(),
});

// ============================================
// Media / Transcoding Templates
// ============================================

export const transcodingCompleteDataSchema = z.object({
  userName: z.string(),
  contentTitle: z.string(),
  contentUrl: z.string().url(),
  duration: z.string(),
});

export const transcodingFailedDataSchema = z.object({
  userName: z.string(),
  contentTitle: z.string(),
  errorSummary: z.string(),
  retryUrl: z.string().url(),
});

/**
 * Publish when ready (Codex-a6ofh.2.8), to the piece's creator: it went live
 * when its file finished processing. `mediaKind` names the file ("video" or
 * "audio") in the sentence.
 */
export const contentLiveDataSchema = z.object({
  userName: z.string(),
  contentTitle: z.string(),
  mediaKind: mediaTypeEnum,
  contentUrl: z.string().url(),
});

/**
 * Publish when ready, to the piece's creator: it couldn't go live, and why.
 * `reason` is one sentence, written for the creator; `editUrl` opens its
 * Publish step.
 */
export const contentNotLiveDataSchema = z.object({
  userName: z.string(),
  contentTitle: z.string(),
  reason: z.string().min(1),
  editUrl: z.string().url(),
});

/** To the platform support mailbox (Codex-l2c48.6, .10): `details` is preformatted lines. */
export const transcodingOwnerAlertDataSchema = z.object({
  headline: z.string(),
  summary: z.string(),
  details: z.string(),
});
export type TranscodingOwnerAlertData = z.infer<
  typeof transcodingOwnerAlertDataSchema
>;

// ============================================
// Creator Templates
// ============================================

export const newSaleDataSchema = z.object({
  creatorName: z.string(),
  contentTitle: z.string(),
  saleAmount: z.string(),
  buyerName: z.string(),
  dashboardUrl: z.string().url(),
});

export const connectAccountStatusDataSchema = z.object({
  creatorName: z.string(),
  accountStatus: z.string(),
  actionRequired: z.string(),
  dashboardUrl: z.string().url(),
});

// ============================================
// Engagement Templates
// ============================================

export const newContentPublishedDataSchema = z.object({
  userName: z.string(),
  contentTitle: z.string(),
  creatorName: z.string(),
  contentUrl: z.string().url(),
  contentDescription: z.string(),
});

export const weeklyDigestDataSchema = z.object({
  userName: z.string(),
  newContentCount: z.string(),
  topContent: z.string(),
  platformUrl: z.string().url(),
});

// ============================================
// Revenue-Share Agreement Templates (WP-5 — Codex-90de9)
// ============================================

/**
 * Shared base for agreement lifecycle notifications.
 *
 * Copy guidance: every share figure MUST be rendered as
 * "% of post-platform [revenue type] revenue". Per the agreement-math
 * ADR + C1 fix (PR #213), the snapshotted creator share is a fraction
 * of the POOL THAT REMAINS AFTER the platform fee is removed — never
 * a fraction of the gross. Plain-text-style copy like "30% of every
 * sale" would mislead.
 *
 * `revenueTypeLabel` is the human-readable variant rendered in subject +
 * body — callers MUST pass "subscription" or "content-purchase" (or the
 * future translated variant). The schema does NOT enforce the enum so
 * future revenue types can pass through without a validation rev.
 *
 * `sharePercentDisplay` is the share formatted for display ("30%"). The
 * raw basis-points integer is NOT passed to the template — callers do
 * the formatting before sending so the renderer-side string substitution
 * is locale-safe (e.g. "30 %" in fr-FR).
 */
const agreementBaseFields = {
  recipientName: z.string(),
  orgName: z.string(),
  otherPartyName: z.string(),
  revenueTypeLabel: z.string(),
  sharePercentDisplay: z.string(),
  termMonthsDisplay: z.string(),
  // Codex-0omga (WP-5 polish) — use the project's centralized `urlSchema`
  // primitive so the deep link is forced to HTTP/HTTPS. Blocks the
  // `javascript:` / `data:` XSS vectors a naive `z.string().url()` would
  // accept. The dispatcher in @codex/agreements now demands `webAppUrl`
  // at construction (no relative fallback), so the value always passes
  // this refinement in production.
  deepLinkUrl: urlSchema,
  note: z.string().optional(),
};

export const agreementProposedByOwnerDataSchema = z.object({
  ...agreementBaseFields,
});

export const agreementCounteredByCreatorDataSchema = z.object({
  ...agreementBaseFields,
});

export const agreementCounteredByOwnerDataSchema = z.object({
  ...agreementBaseFields,
});

export const agreementAcceptedDataSchema = z.object({
  ...agreementBaseFields,
  effectiveFromDate: z.string(),
});

export const agreementDeclinedDataSchema = z.object({
  ...agreementBaseFields,
  declineReason: z.string().optional(),
});

/**
 * Termination notice — Decision Q3 (no pro-rating): the recipient holds
 * the full share for any invoice fired before `effectiveTerminationDate`,
 * but no share accrues afterwards.
 */
/** A creator removed from an organisation: what it ended (Codex-2hxff.64). */
export const removedFromOrganisationDataSchema = z.object({
  recipientName: z.string(),
  orgName: z.string(),
  removedOn: z.string(),
  agreementsEnded: z.string(),
  contentOffSale: z.string(),
  coursesOffSale: z.string(),
  courseSubscriptionsEnding: z.string(),
});

/** A course taken off sale: the subscription ends at period end. */
export const courseNoLongerOfferedDataSchema = z.object({
  userName: z.string(),
  courseTitle: z.string(),
  orgName: z.string(),
  accessUntil: z.string(),
  manageUrl: z.string().url(),
});

/** A plan ended because its space is being closed. */
export const spaceClosingDataSchema = z.object({
  userName: z.string(),
  orgName: z.string(),
  planName: z.string(),
  endedOn: z.string(),
  moneySentence: z.string().min(1),
});

/** A course subscription ended, and the course isn't sold so any more. */
export const courseSubscriptionEndedDataSchema = z.object({
  userName: z.string(),
  courseTitle: z.string(),
  orgName: z.string(),
  spaceUrl: z.string().url(),
});

export const agreementTerminatedDataSchema = z.object({
  ...agreementBaseFields,
  terminationReason: z.string().optional(),
  effectiveTerminationDate: z.string(),
});

/**
 * Expiring-soon notice — fired ~30 days before
 * `creator_organization_agreements.effective_until`. Cron trigger is
 * deferred to a follow-up bead; template lands now so the registry has
 * one source of truth.
 */
export const agreementExpiringSoonDataSchema = z.object({
  ...agreementBaseFields,
  expiryDate: z.string(),
});

/**
 * A fee rise, announced (or made smaller) to a creator or organisation owner
 * it pays less (Codex-2hxff.33). notifications-api's daily fee step composes
 * every sentence (`fee-notice-copy.ts`): the renderer has no conditionals.
 * `exampleLine` and `ruleSentence` are always sent, and may be empty (no £10
 * example for a minimum-fee change; no "can move later" once dated).
 */
export const feeChangeNoticeDataSchema = z.object({
  userName: z.string(),
  subjectLine: z.string().min(1),
  headline: z.string().min(1),
  leadSentence: z.string().min(1),
  /** One line per value that moves, newline-separated. */
  changeLines: z.string().min(1),
  /** The date the email names: the change's, or the earliest it can be. */
  effectiveDate: z.string().min(1),
  exampleLine: z.string(),
  closingSentence: z.string().min(1),
  ruleSentence: z.string(),
  studioUrl: z.string().url(),
  buttonLabel: z.string().min(1),
});

/** A waiting fee rise called off, to everyone told about it (F2). */
export const feeChangeCancelledDataSchema = z.object({
  userName: z.string(),
  announcedOn: z.string().min(1),
  changeSentence: z.string().min(1),
  keptLines: z.string().min(1),
});

// ============================================
// Template Data Schema Map (all 18 templates)
// ============================================

export const templateDataSchemas = {
  // Auth
  'email-verification': emailVerificationDataSchema,
  'password-reset': passwordResetDataSchema,
  'password-changed': passwordChangedDataSchema,
  welcome: welcomeDataSchema,
  // Commerce
  'purchase-receipt': purchaseReceiptDataSchema,
  'subscription-created': subscriptionCreatedDataSchema,
  'subscription-renewed': subscriptionRenewedDataSchema,
  'payment-failed': paymentFailedDataSchema,
  'subscription-cancelled': subscriptionCancelledDataSchema,
  'subscription-tier-price-change': subscriptionTierPriceChangeDataSchema,
  'refund-processed': refundProcessedDataSchema,
  'purchase-access-restored': purchaseAccessRestoredDataSchema,
  // Organization
  'org-member-invitation': orgMemberInvitationDataSchema,
  'member-role-changed': memberRoleChangedDataSchema,
  'member-removed': memberRemovedDataSchema,
  'ownership-offered': ownershipOfferedDataSchema,
  'ownership-transferred': ownershipTransferredDataSchema,
  'ownership-offer-closed': ownershipOfferClosedDataSchema,
  // Media
  'transcoding-complete': transcodingCompleteDataSchema,
  'transcoding-failed': transcodingFailedDataSchema,
  'transcoding-owner-alert': transcodingOwnerAlertDataSchema,
  // Publish when ready (Codex-a6ofh.2.8)
  'content-live': contentLiveDataSchema,
  'content-not-live': contentNotLiveDataSchema,
  // Creator
  'new-sale': newSaleDataSchema,
  'connect-account-status': connectAccountStatusDataSchema,
  // Engagement
  'new-content-published': newContentPublishedDataSchema,
  'weekly-digest': weeklyDigestDataSchema,
  // Revenue-share agreements (WP-5 — Codex-90de9)
  'agreement-proposed-by-owner': agreementProposedByOwnerDataSchema,
  'agreement-countered-by-creator': agreementCounteredByCreatorDataSchema,
  'agreement-countered-by-owner': agreementCounteredByOwnerDataSchema,
  'agreement-accepted': agreementAcceptedDataSchema,
  'agreement-declined': agreementDeclinedDataSchema,
  'agreement-terminated': agreementTerminatedDataSchema,
  'agreement-expiring-soon': agreementExpiringSoonDataSchema,
  // Removal from an organisation (Codex-2hxff.64)
  'removed-from-organisation': removedFromOrganisationDataSchema,
  'course-no-longer-offered': courseNoLongerOfferedDataSchema,
  'course-subscription-ended': courseSubscriptionEndedDataSchema,
  'space-closing': spaceClosingDataSchema,
  // Fee changes (Codex-2hxff.33)
  'fee-change-notice': feeChangeNoticeDataSchema,
  'fee-change-cancelled': feeChangeCancelledDataSchema,
} as const;

// Type for template data keys (enables compile-time checking)
export type TemplateDataKey = keyof typeof templateDataSchemas;

// ============================================
// Internal Send Email Schema (worker-to-worker)
// ============================================

export const emailCategoryEnum = z.enum([
  'transactional',
  'marketing',
  'digest',
]);
export type EmailCategory = z.infer<typeof emailCategoryEnum>;

export const internalSendEmailSchema = z.object({
  to: z.string().email(),
  toName: z.string().optional(),
  templateName: templateNameSchema,
  data: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .refine(
      (obj) => Object.keys(obj).length <= 50,
      'Maximum 50 data keys allowed'
    ),
  organizationId: uuidSchema.optional().nullable(),
  creatorId: z.string().optional().nullable(),
  category: emailCategoryEnum,
  userId: z.string().optional(),
});
export type InternalSendEmailInput = z.infer<typeof internalSendEmailSchema>;

/**
 * What Cloudflare's queue says of an email it took and could not deliver, or
 * whose reader called it spam. Only the parts we read, so a new field of
 * theirs breaks nothing.
 *
 * @see https://developers.cloudflare.com/email-service/reference/event-subscriptions/
 */
export const cloudflareEmailEventSchema = z.object({
  type: z.enum([
    'cf.email.sending.message.bounced',
    'cf.email.sending.message.failed',
    'cf.email.sending.message.rejected',
    'cf.email.sending.message.complained',
  ]),
  payload: z.object({
    messageId: z.string().min(1),
    recipient: z.string().min(1),
    delivery: z
      .object({
        smtpStatusCode: z.string().optional(),
        smtpEnhancedStatusCode: z.string().optional(),
      })
      .optional(),
    bounce: z
      .object({ type: z.string(), classification: z.string().optional() })
      .optional(),
    rejection: z
      .object({ reason: z.string(), party: z.string().optional() })
      .optional(),
    failure: z.object({ reason: z.string() }).optional(),
  }),
  metadata: z.object({ eventTimestamp: z.coerce.date() }),
});
export type CloudflareEmailEvent = z.infer<typeof cloudflareEmailEventSchema>;

// ============================================
// Notification Preferences Schemas
// ============================================

/**
 * Update notification preferences schema.
 * emailTransactional is excluded — transactional emails cannot be disabled.
 */
export const updateNotificationPreferencesSchema = z.object({
  emailMarketing: z.boolean().optional(),
  emailDigest: z.boolean().optional(),
});
export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;
