/**
 * @codex/shared-types
 *
 * Shared TypeScript types for the Codex platform.
 * Provides common type definitions used across workers and services.
 *
 * NOTE: Entity-specific response types (ContentResponse, MediaResponse, etc.)
 * are defined in their respective packages (@codex/content, @codex/identity)
 * to avoid circular dependencies.
 */

// A person's plans, before their account is deleted
export type { AccountPlan, AccountPlanState } from './account-plans';
// API response types (generic wrappers and cross-cutting types)
export type {
  AllSettingsResponse,
  ApiErrorEnvelope,
  ApiListEnvelope,
  ApiSingleEnvelope,
  BrandingSettingsResponse,
  CheckSlugResponse,
  ContactSettingsResponse,
  FeatureSettingsResponse,
  IntroFilm,
  MembershipLookupResponse,
  MyMembershipResponse,
  OrganizationPublicStatsResponse,
  OrganizationWithRole,
  PaginatedListResponse,
  PaginationMetadata,
  PaginationParams,
  PublicBrandingResponse,
  PublicContentCreator,
  PublicContentOrganization,
  PublicMediaItem,
  SingleItemResponse,
  SortOrder,
  StudioIntroFilm,
} from './api-responses';
// The studio list's bulk actions, one result per piece (Codex-a6ofh.3.5)
export type {
  ContentBulkAction,
  ContentBulkOutcome,
  ContentBulkResponse,
  ContentBulkResult,
} from './content-bulk';
// Where a creator's content is filed: the personal "Where" menu (Codex-a6ofh.3.2)
export type { ContentWhereCounts, ContentWhereOrg } from './content-where';
// Financial types (revenue splits, fees, payouts)
export type { RevenueSplit } from './financial';
// Journeys / Landing-Page-Builder contracts (Codex-2pryk · WP-0 freeze).
// Page model (D1/§4), content access policy + entitlements + the resolver
// signature (D2/§6). Consumed by @codex/database (schema jsonb $type),
// @codex/access (resolver impl), and apps/web via $lib/page-builder.
export type {
  BrandTokenOverrides,
  CompletionSource,
  ContentAccessPolicy,
  ContentCourseLink,
  ContentCourseLinks,
  ContentPortalUse,
  ContentPortalUses,
  CourseAccessPath,
  CourseCardSummary,
  CourseDashboardData,
  CourseOffer,
  CourseOfferCache,
  CourseSectionType,
  CourseSellPreview,
  CourseSellPreviewClip,
  CourseTierOffer,
  CoverEngraving,
  EditorCurriculum,
  EditorPracticeView,
  EditorStageView,
  EnrolledCourseProgress,
  EnrolledCourseSummary,
  EnrolledJourneyCard,
  Entitlement,
  EntitlementResolver,
  EntitlementSource,
  FinishedPortal,
  InCoursePracticeData,
  JourneyCardView,
  JourneyCoursePage,
  JourneyCourseSummary,
  JourneyCourseView,
  JourneyEnrollment,
  JourneyFilmsAttached,
  JourneyListItem,
  JourneyNextPractice,
  JourneyPageRecord,
  JourneyPractice,
  JourneyPracticeView,
  JourneyProgressStatus,
  JourneySellMedia,
  JourneyStage,
  JourneyStageView,
  JourneyTestimonialView,
  PageBuilderState,
  PageOffer,
  PageSection,
  PageSeo,
  PageStatus,
  PlaylistEntry,
  PortalEntry,
  PortalPageId,
  PortalPracticeNames,
  PortalWorldId,
  PracticeCompletionRecord,
  PracticeContentType,
  PracticeTick,
  PracticeTopic,
  ResolvedSectionDesign,
  ResourceType,
  SectionDesign,
  SectionProps,
  SharedCourseOffer,
  StoredEntitlementSource,
} from './journeys';
// The media library's whole-library numbers (Codex-a6ofh.1.6)
export type { MediaLibrarySummary } from './media-library';
// Where a media item is used (Codex-6sbn1)
export type {
  MediaUsage,
  MediaUsageCounts,
  MediaUse,
  MediaUseKind,
  MediaUseLink,
  MediaUseLiveReason,
  MediaUseSlot,
  ThumbnailFrame,
} from './media-usage';
// Organization and Member types
export type { OrgMemberContext, OrgMemberRole } from './member-types';
// Your membership inside the org: the billing reads (Codex-4mxee.10.7)
export type {
  CoursePlanBillingPreview,
  PlanCard,
  PlanInvoice,
  PlanInvoicePage,
  PlanPaymentMethod,
  PurchaseReceipt,
  WaitingPlanBilling,
} from './membership-billing';
// The portal maker: its document, and what each request answers
export type {
  OldPortalPage,
  OpenPortal,
  PortalChangedElsewhere,
  PortalChoice,
  PortalDoc,
  PortalDocPrice,
  PortalDocStage,
  PortalDraftSaved,
  PortalEarnings,
  PortalFee,
  PortalFilmNamed,
  PortalInside,
  PortalInUse,
  PortalMade,
  PortalMembership,
  PortalNeed,
  PortalNotice,
  PortalOldWords,
  PortalOnFront,
  PortalPart,
  PortalPayers,
  PortalPayWords,
  PortalPeople,
  PortalPicture,
  PortalPictureKept,
  PortalPictureSizes,
  PortalPiece,
  PortalPieceNamed,
  PortalRow,
  PortalSale,
  PortalState,
  PortalWentLive,
  PortalWords,
  PublishedPortal,
  StoredPortal,
  VisitorPortal,
} from './portals';

// Studio UI filter primitives (lookback windows, etc.)
export type { DateRange } from './studio-filters';

// Worker types
export type {
  AuthenticatedContext,
  Bindings,
  CheckoutResponse,
  CloudflareEmailBinding,
  ContentBodySource,
  EnrichedAuthContext,
  ErrorResponse,
  HonoEnv,
  ProgressData,
  PublicCreatorProfile,
  SessionData,
  UserData,
  UserProfile,
  Variables,
} from './worker-types';
