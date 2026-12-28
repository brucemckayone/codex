/**
 * Server-side API client factory
 *
 * Provides typed access to backend workers with:
 * - Automatic URL resolution based on environment
 * - Session cookie forwarding
 * - Typed error handling
 * - Helper methods for common endpoints
 */

import type {
  ContentBodySource,
  ContentHeld,
  CourseEntryResponse,
  CourseFilmStreamResponse,
  FreePreviewResponse,
  MediaPreviewResponse,
  OrgFilmStreamResponse,
  PlaybackProgressResponse,
  PortalPictureTarget,
  SavedItemsPage,
  StreamingUrlResponse,
  UpdatePlaybackProgressResponse,
  UserLibraryResponse,
} from '@codex/access';
import type {
  ActivityFeedResponse,
  ChargeDetail,
  ChargeSummary,
  CheckedOwedToCreator,
  ContentPerformanceItem,
  CreatorDebtPerson,
  CreatorRevenueSplitItem,
  CustomerDetails,
  CustomerListItem,
  DashboardStats,
  FailedRefundItem,
  FeeChangeCard,
  FeeNoticeItem,
  FollowerStats,
  HeldPriceMove,
  OwedToCreatorItem,
  PaidAnotherWayResult,
  PriceChangeRestarted,
  PriceMoveRetried,
  RefundPreview,
  ResolvedCreatorDebt,
  ResolvedFailedRefund,
  ResolvedOwedToCreator,
  RevenueStats,
  StoppedPriceChange,
  SubscriberStats,
  SupportQueueCounts,
  SupportRefundResult,
  ToldAnotherWayResult,
  TopContentItem,
} from '@codex/admin';
import type {
  AgreementProposal,
  AgreementWithShare,
  CreatorOrganizationAgreement,
} from '@codex/agreements';
import {
  COOKIES,
  type ContentAttentionCounts,
  FORWARDED_SESSION_COOKIES,
  HEADERS,
  MIME_TYPES,
} from '@codex/constants';
import type {
  Category,
  CourseSubscriptionPlan,
  ServedMediaItem,
} from '@codex/database/schema';
import type { AvatarUploadResponse } from '@codex/identity';
import type { NotificationPreferencesResponse } from '@codex/notifications';
import type {
  CheckoutSessionVerifyResult,
  SaleListItem,
  SalesStats,
  UpcomingFeeChange,
} from '@codex/purchase';
// `import type` from @codex/shared-types is sanctioned for apps/web — it pulls
// no runtime value, so the vite server-only module guard is not tripped.
import type {
  AccountPlan,
  AllSettingsResponse,
  BrandingSettingsResponse,
  CheckSlugResponse,
  ContactSettingsResponse,
  ContentBulkResponse,
  ContentPortalUses,
  ContentWhereCounts,
  CourseOffer,
  CoursePlanBillingPreview,
  CoverEngraving,
  FeatureSettingsResponse,
  MediaLibrarySummary,
  MediaUsage,
  OrganizationPublicStatsResponse,
  OrganizationWithRole,
  PaginatedListResponse,
  PlanInvoicePage,
  PlanPaymentMethod,
  PortalDoc,
  PortalDraftSaved,
  PortalEarnings,
  PortalMade,
  PortalOnFront,
  PortalPeople,
  PortalPictureKept,
  PortalPiece,
  PortalPracticeNames,
  PortalRow,
  PortalSale,
  PortalWentLive,
  PublicBrandingResponse,
  PublicContentCreator,
  PublicContentOrganization,
  PublicCreatorProfile,
  PublicMediaItem,
  PurchaseReceipt,
  SessionData,
  StoredPortal,
  StudioIntroFilm,
  UserData,
  UserProfile,
} from '@codex/shared-types';
import type {
  ConnectAccountService,
  CourseSubscriptionCheckoutVerifyResult,
  CreatorEarningsSummary,
  CreatorPayoutBreakdown,
  CreatorPayoutRow,
  PayoutSummary,
  PayoutWithCreator,
  PriceChangeProgress,
  SubscriberListItem,
  SubscriptionCheckoutVerifyResult,
  UserCourseSubscription,
} from '@codex/subscription';
import {
  buildServiceUrl as getServiceUrl,
  type ServiceName,
} from '@codex/urls';
import type {
  CancelSubscriptionInput,
  ChangeCoursePlanBillingInput,
  ChangeTierInput,
  ConnectMeOnboardInput,
  ContentBulkAccessInput,
  ContentBulkCategoriesInput,
  ContentBulkInput,
  CreateCategoryInput,
  CreateCheckoutInput,
  CreatePortalSessionInput,
  CreateSubscriptionCheckoutInput,
  CreateTierInput,
  MediaStatusTicket,
  PlanItemsDeltaInput,
  PlanItemsQueryInput,
  ReactivateSubscriptionInput,
  ResumeSubscriptionInput,
  SalesFilm,
  SupportChargeSearchQuery,
  SupportClosePriceMoveInput,
  SupportIssueRefundInput,
  SupportPaidAnotherWayInput,
  SupportQueueQuery,
  SupportResolveCreatorDebtInput,
  SupportResolveCreditInput,
  SupportResolveFailedRefundInput,
  SupportToldAnotherWayInput,
  UpdateBrandingInput,
  UpdateCategoryInput,
  UpdateContactInput,
  UpdateCreatorOnboardingInput,
  UpdateFeaturesInput,
  UpdateNotificationPreferencesInput,
  UpdateProfileInput,
  UpdateTierInput,
  UpgradeToCreatorInput,
} from '@codex/validation';
import { gateSearchQuery } from '@codex/validation';
import type { Cookies } from '@sveltejs/kit';
import { dev } from '$app/environment';
// Studio journey-insights view shape (Codex-2pryk Round-D · WP-7). The FROZEN
// FE contract from the metric-model; the content-api route serialises the
// structurally-identical `@codex/access` twin. Type-only (erased).
import type { JourneyInsightsData } from '$lib/components/studio/journey-insights/metric-model';
// Journey member-surface view shapes (Codex-2pryk Round-D). Structurally
// identical to @codex/shared-types' cross-worker mirror the content-api routes
// serialise; imported from the FE $lib bag so callers get the exact FE types.
// One exception: InCoursePracticeData is the PAGE shape, whose wire form is
// InCoursePracticeResponse below (Codex-woj7k).
import type {
  CompletionSource,
  ContentCourseLinks,
  CourseDashboardData,
  EnrolledCourseSummary,
  InCoursePracticeData,
  JourneyCourseSummary,
  PortalEntry,
  PortalOnTheShelf,
  PracticeTick,
} from '$lib/journeys/types';
import { logger } from '$lib/observability';
// Journey PUBLIC sales-page shapes (Codex-2pryk Round-D · WP-3). Same FE-mirror
// rationale as above: the content-api serialises the `@codex/shared-types`
// twins (`JourneyCoursePage` / `CourseSellPreview`); these FE types are the
// structurally-identical shapes the renderer consumes. Type-only (erased) — no
// runtime import of the page-builder barrel.
import type {
  EditorCurriculum,
  EnrolledJourneyCard,
  JourneyCardView,
  JourneyCoursePage,
  JourneyListItem,
  JourneyPageRecord,
  JourneySellMedia,
  PageOffer,
} from '$lib/page-builder';
import type { PageImageUpload } from '$lib/page-builder/page-images';
import type { SellPreview } from '$lib/page-builder/render';
// Import local types that extend DB types with relations
// OrgMemberItem is in $lib/types (not here) so components can import it
// without triggering the vite server-only module guard.
import type {
  CatalogueHiddenField,
  CheckoutResponse,
  ConnectAccountStatusResponse,
  ConnectDashboardResponse,
  ConnectOnboardResponse,
  ContentWithRelations,
  CurrentSubscription,
  CustomerGrant,
  DeparturePreview,
  MediaItemWithRelations,
  MyMembershipWithOwnership,
  OrganizationData,
  OrganizationPayoutStatusResponse,
  OrgMemberItem,
  OwnershipAccepted,
  OwnershipOffer,
  OwnershipView,
  PurchaseListItem,
  SubscriptionCheckoutResponse,
  SubscriptionStats,
  SubscriptionTier,
  TierChangePreview,
  UserOrgSubscription,
} from '../types';
import { ApiError } from './errors';
import { orLastGoodOrg } from './last-good-org';
import { withShare } from './share-picture';

/**
 * The session user's own Stripe balance, as Studio reads it (Codex-2hxff.29,
 * .30; GET /connect/me/balance). Derived from the service, whose index does
 * not export the interface by name.
 */
export type MyStripeBalance = Awaited<
  ReturnType<ConnectAccountService['getBalanceForUser']>
>;

/**
 * One item from `GET /api/content/public`, typed to match what the endpoint
 * ACTUALLY returns — not the raw DB row. The worker resolves R2 keys to CDN
 * URLs and sends `mediaItem` as three fields, never the media_items row: no
 * raw key, job id or transcoding error reaches a page (Codex-ve5eh). The org
 * is four fields, never the organizations row (Codex-567de), and the creator
 * is its id and name. All three are the `@codex/shared-types` contract the
 * worker's mapper is typed against; reading anything else off them needs a
 * worker change. The row carries none of the `CatalogueHiddenField` columns
 * (the sales count, the publish schedule). `listPublic` attaches
 * `categorySlugs`; `content_type` is a `varchar`
 * column (so `ContentWithRelations` widens it to `string`) but is constrained
 * to its enum, so we narrow it here. The SPEC §6.1 access-policy flags
 * (`isFree` / `isPurchasable` + `priceCents` / `isFollowerGated` /
 * `isTeamOnly` / `courseOnly`) flow through unchanged from
 * `ContentWithRelations` (WP-1 replaced the single `accessType` enum). This is
 * the single source of truth for the landing/explore `ContentItem` shape.
 *
 * Plan access (Codex-2hxff.91): `isTierGated` is the subscribers-only switch
 * and `includedInTierIds` the exact set of tiers that include the item. "Is it
 * included for me?" is `includedInTierIds.includes(mySub.tier.id)`: a set, not
 * a ladder, so no tier list or `sortOrder` is needed to decide it. Gated with
 * `[]` is CLOSED, never free. The worker still emits the legacy single
 * `includedInTierId` for one release, for the old web; new code must not read
 * it, so it is left off this type once the row's property is renamed.
 */
export type PublicContentListItem = Omit<
  ContentWithRelations,
  | 'mediaItem'
  | 'organization'
  | 'creator'
  | 'contentType'
  | CatalogueHiddenField
> & {
  mediaItem: PublicMediaItem | null;
  organization: PublicContentOrganization | null;
  creator: PublicContentCreator;
  contentType: 'video' | 'audio' | 'written';
  categorySlugs: string[];
  isTierGated: boolean;
  /** Ordered by tier `sortOrder`; inactive tiers included; `[]` when not gated. */
  includedInTierIds: string[];
  /**
   * An article's reading time in seconds, read from its body by the reader's
   * rule (`@codex/content` `articleReadingSeconds`, Codex-4mxee.5); null for
   * any other kind. Optional: a content-api older than it, and a list entry
   * cached before it, omit it; a card then shows no length.
   */
  readingSeconds?: number | null;
};

// ── Plan access (Codex-2hxff.91): the studio's tier-contents reads ──────────
// organization-api, `requireOrgManagement`, uncached (authoritative, like the
// course monetisation read). Per-tier counts, closed items and gaps NEVER go on
// a public or cached route.

/** What a tier can include: a film (a content row) or a course. */
export type PlanItemKind = 'film' | 'course';

/** An item named in a gap or a delete preview. */
export interface PlanItemRef {
  kind: PlanItemKind;
  id: string;
  title: string;
}

/**
 * One gap the guidance note names ("Pro doesn't include 2 items Basic has"):
 * live, eligible items `cheaperTierId` includes and this tier doesn't. Cheaper
 * is by MONTHLY price, strictly (equal prices are not cheaper).
 */
export interface TierAccessGap {
  cheaperTierId: string;
  films: number;
  courses: number;
  /**
   * The first ≤ 3 by title. The note names them; when `films + courses` is 3
   * or fewer, "Tick both" / "Tick all" can send these ids. Otherwise the note
   * offers "Show them" (the checklist with `filter=missing`).
   */
  sampleItems: PlanItemRef[];
}

/** One tier's row in {@link TierAccessSummary}. */
export interface TierAccessSummaryRow {
  tierId: string;
  /** Live (not deleted) films ticked for this tier. */
  films: number;
  /** Live (not deleted) courses ticked for this tier. */
  courses: number;
  /** One entry per ACTIVE cheaper tier with a gap; `[]` when none. */
  missingFromCheaper: TierAccessGap[];
}

/**
 * `GET /api/organizations/:id/tiers/access-summary`: the monetisation rows'
 * counts, their guidance notes, the create dialog's "18 films and 2 courses"
 * per source tier, and the checklist's filter counts and footnote.
 */
export interface TierAccessSummary {
  /** Every live tier of the org, inactive ones included. */
  tiers: TierAccessSummaryRow[];
  /** Films a tier CAN include (subscribers-only or paid; not course-only). */
  eligibleFilms: number;
  /** Every live course of the org (any course can be in a tier). */
  totalCourses: number;
  /** Gated films in no tier and not for sale: closed. */
  closedFilms: number;
  /** Free, followers-only and team-only films: a tier can't include them. */
  ineligibleFilms: number;
}

/** A film only in the tier being deleted. */
export interface TierDeleteImpactFilm {
  id: string;
  title: string;
  status: 'draft' | 'published' | 'archived';
  /** For sale: it stays on sale after "keep". Otherwise "keep" closes it. */
  isPurchasable: boolean;
}

/** A course only in the tier being deleted. */
export interface TierDeleteImpactCourse {
  id: string;
  title: string;
  status: 'draft' | 'published' | 'archived';
}

/**
 * `GET /api/organizations/:id/tiers/:tierId/delete-impact`: the delete
 * dialog. It refuses to offer Delete when this did not load. The delete
 * itself recomputes "only here" in its transaction; this is a preview.
 */
export interface TierDeleteImpact {
  /** Every subscription on the tier that isn't cancelled. > 0 → the delete is refused (`TIER_HAS_SUBSCRIBERS`). */
  liveSubscriberCount: number;
  /**
   * Subscriptions waiting to move to the tier at their renewal, not cancelled
   * (Codex-2hxff.16, T5). > 0 → refused too, as for `liveSubscriberCount`.
   */
  movingInCount: number;
  /** ISO: the latest of those renewals; null with none. */
  lastMoveAt: string | null;
  onlyHere: {
    films: {
      total: number;
      /** Subscribers-only and not for sale: "keep" leaves them CLOSED. */
      closing: number;
      /** For sale: "keep" leaves them on sale, in no tier. */
      staysForSale: number;
      /** The first ≤ 50 by title. */
      items: TierDeleteImpactFilm[];
    };
    courses: {
      total: number;
      /** The first ≤ 50 by title. */
      items: TierDeleteImpactCourse[];
    };
  };
  /** In this tier AND another live one: they only lose this tier. */
  alsoInOtherPlans: { films: number; courses: number };
}

/**
 * How a film or course is reached today, for the checklist row's sub-line.
 * `free` / `followers` / `team` films can't be in a tier (`eligible: false`).
 */
export type PlanItemAccess =
  | 'subscribers'
  | 'paid'
  | 'free'
  | 'followers'
  | 'team'
  | 'course';

/**
 * One row of `GET /api/organizations/:id/tiers/:tierId/items` (a list
 * envelope, ≤ 50 a page). Films first, then courses, each by title.
 * Ineligible films appear only in a SEARCH (as disabled rows, with the reason),
 * never in an unfiltered or `included` list.
 */
export interface PlanItemRow {
  kind: PlanItemKind;
  id: string;
  title: string;
  thumbnailUrl: string | null;
  status: 'draft' | 'published' | 'archived';
  access: PlanItemAccess;
  /** Can be ticked for a tier. False for free, followers-only and team-only films. */
  eligible: boolean;
  /** Ticked for THIS tier. */
  included: boolean;
  /** Its other tiers (live, inactive included), for "Also in Basic, Premium". */
  otherTierIds: string[];
  /** Films: the media duration in seconds, when known. Courses: null. */
  durationSeconds: number | null;
  /** Courses: the number of stages. Films: null. */
  stageCount: number | null;
  /** A one-time price in pence ("£4.99 to buy"), or null. */
  priceCents: number | null;
}

/**
 * `POST /api/organizations/:id/tiers/:tierId/items` (body
 * `PlanItemsDeltaInput`): the tier's new totals, and the subscribers-only films
 * this save left in no tier (now CLOSED), for the warning.
 */
export interface PlanItemsDeltaResult {
  films: number;
  courses: number;
  closedNow: { contentIds: string[] };
}

/**
 * The delete dialog's choice for items only in the tier. Nothing is
 * preselected: the dialog sends one only after the creator picks.
 */
export type DeleteTierChoice =
  | { onlyHere: 'keep' }
  | { onlyHere: 'move'; moveTo: string[] };

/**
 * `GET /api/access/content/withdrawn` (Codex-ov2ii), typed to what it ACTUALLY
 * returns, as {@link PublicContentListItem} is: the worker resolves the row's
 * R2 keys the way the public list does, so the page draws an item withdrawn
 * from sale exactly as it drew it on the storefront.
 */
interface WithdrawnContentItem {
  content: PublicContentListItem;
  held: ContentHeld;
}

/**
 * `GET /api/journeys/courses/:courseId/practices/:contentSlug`: the player's
 * {@link InCoursePracticeData} with a written practice's body AS STORED in
 * place of its HTML. `fetchInCoursePractice` renders it (Codex-woj7k), so the
 * page only ever sees `bodyHtml`.
 *
 * `body` is optional on the wire because a content-api older than this web
 * (a rollback) sends only `bodyHtml`, the markdown column, which the seam
 * then renders and logs. Drop both halves with the worker's legacy field
 * (Codex-sb3sr).
 */
export type InCoursePracticeResponse = Omit<
  InCoursePracticeData,
  'bodyHtml' | 'bodyUnavailable'
> & {
  body?: ContentBodySource | null;
  /** @deprecated The pre-Codex-woj7k markdown column; read `body`. */
  bodyHtml?: string | null;
};

/**
 * One item from `GET /api/content/browse` (the signed-in /explore sorts, the
 * studio grant picker): the public list's item without its topic slugs. It
 * was the whole row, media_items and organizations included (Codex-1bdx0).
 */
export type BrowseContentItem = Omit<PublicContentListItem, 'categorySlugs'>;

/**
 * Resolve API URL for a worker
 *
 * @param platform - Platform interface containing env bindings
 * @param worker - Worker name
 * @returns The resolved base URL
 */
export function serverApiUrl(
  platform: App.Platform | undefined,
  worker: ServiceName
): string {
  // If SvelteKit is in dev mode (including E2E tests), ensure we use local ports.
  if (dev) {
    return getServiceUrl(
      worker,
      platform?.env ? { ...platform.env, dev: true } : true
    );
  }
  return getServiceUrl(worker, platform?.env || dev);
}

/**
 * Build the `Cookie` header value for forwarding the session token to the
 * AUTH worker's BetterAuth endpoints (`get-session`, `sign-out`).
 *
 * **The `__Secure-` prefix trap (production auth break, 2026-06-24):**
 * BetterAuth prefixes EVERY cookie name with `__Secure-` when its `baseURL`
 * is HTTPS — see `better-auth/dist/cookies/index.mjs`:
 *   `secureCookiePrefix = baseURL.startsWith("https://") ? "__Secure-" : ""`
 * The auth worker's `baseURL` is `WEB_APP_URL`, so in every deployed env
 * (prod / staging / dev-remote) the session cookie is named
 * `__Secure-better-auth.session_token`; only local dev (http://lvh.me) uses
 * the unprefixed `better-auth.session_token`.
 *
 * BetterAuth's `get-session` reads ONLY `ctx.context.authCookies.sessionToken.name`
 * (`api/routes/session.mjs`) with NO unprefixed fallback, so forwarding under
 * the unprefixed name silently yields `null` → every login bounces back to
 * /login. Forwarding BOTH names is robust across every env without env-sniffing
 * at each call site. A `Cookie` request header carries no `__Secure-` browser
 * restrictions (those only govern `Set-Cookie` storage), so this is safe.
 *
 * Non-auth workers (content/identity/...) validate via `@codex/security`,
 * which reads `codex-session` (`COOKIES.SESSION_NAME`) — included first. The
 * names are `FORWARDED_SESSION_COOKIES`, which the auth worker's
 * change-password limit counts too.
 *
 * IMPORTANT: the value is forwarded verbatim (no encoding) to avoid corrupting
 * the `token.hmac` signature (URL-safe base64: A-Z a-z 0-9 - _ .).
 */
export function buildAuthForwardingCookie(sessionToken: string): string {
  return FORWARDED_SESSION_COOKIES.map(
    (name) => `${name}=${sessionToken}`
  ).join('; ');
}

/**
 * Re-forward a browser-uploaded file to a worker as a fresh multipart body.
 *
 * A File reconstructed off the inbound SvelteKit request does NOT reliably
 * survive re-serialisation into a new outbound multipart body over a real
 * cross-worker fetch in workerd: the part reaches the worker WITHOUT a
 * `filename`, so it is parsed as a string form field rather than a File and
 * rejected with MissingFileError (a 400) before any type/size logic runs.
 * This is invisible locally — Node/undici preserves the part — and only
 * reproduces in production. It bit the avatar path first, then the logo path
 * (both Codex-sxm74); this helper is the single home for the fix so a third
 * upload path cannot silently reintroduce it.
 *
 * The fix: read `file.arrayBuffer()` into a brand-new in-memory File and append
 * it with an explicit filename, making the re-forward deterministic across
 * runtimes.
 *
 * On failure, surfaces the worker's real (already `mapErrorToResponse`-
 * sanitised) error message instead of masking every failure behind
 * `failureMessage` — that opacity is exactly what hid the original prod 400.
 * On success, unwraps the single-item procedure envelope (`{ data: T }` → `T`).
 */
async function forwardMultipartUpload<T>(options: {
  url: string;
  fieldName: string;
  file: File;
  fallbackFilename: string;
  sessionCookie: string | undefined;
  failureMessage: string;
}): Promise<T> {
  const { fieldName, file, fallbackFilename, ...rest } = options;
  return forwardMultipartParts<T>({
    ...rest,
    parts: [{ fieldName, file, fallbackFilename }],
  });
}

/**
 * {@link forwardMultipartUpload} for a body of several files (the world's
 * poster: its two shapes and its share picture), each re-made and appended
 * with its filename by the same rule.
 */
async function forwardMultipartParts<T>(options: {
  url: string;
  parts: readonly { fieldName: string; file: File; fallbackFilename: string }[];
  sessionCookie: string | undefined;
  failureMessage: string;
}): Promise<T> {
  const { url, parts, sessionCookie, failureMessage } = options;

  const formData = new FormData();
  for (const { fieldName, file, fallbackFilename } of parts) {
    const bytes = await file.arrayBuffer();
    const forwardFile = new File([bytes], file.name || fallbackFilename, {
      type: file.type || 'application/octet-stream',
    });
    formData.append(fieldName, forwardFile, forwardFile.name);
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: sessionCookie
      ? { Cookie: `${COOKIES.SESSION_NAME}=${sessionCookie}` }
      : {},
    body: formData,
  });

  if (!res.ok) {
    let message = failureMessage;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) message = body.error.message;
    } catch {
      // Non-JSON body — keep the generic message.
    }
    throw new ApiError(res.status, message);
  }

  const json = await res.json();
  // Unwrap single-item envelope: { data: T } → T
  const record = json as Record<string, unknown>;
  if ('data' in record && record.data != null) {
    return record.data as T;
  }
  return json as T;
}

/**
 * Create a server-side API client
 *
 * @param platform - The SvelteKit platform object with env bindings
 * @param cookies - SvelteKit cookies object for session forwarding
 * @returns API client with typed fetch method and helper functions
 *
 * @example
 * ```typescript
 * // In +page.server.ts load function
 * export async function load({ cookies, platform }) {
 *   const api = createServerApi(platform, cookies);
 *   const session = await api.auth.getSession();
 *   return { session };
 * }
 * ```
 */
/**
 * Creator first-run onboarding state as returned over the wire (timestamps
 * are ISO strings after JSON serialization of the service's Date fields).
 */
export interface CreatorOnboardingResponse {
  currentStep: string;
  welcomeSeenAt: string | null;
  dismissedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** The worker's address of one of a portal's own pictures. */
function portalPicturePath(
  organizationId: string,
  pageId: string,
  picture: PortalPictureTarget
): string {
  const query = new URLSearchParams({
    organizationId,
    for: picture.for,
    ...(picture.for === 'stage' && { stageId: picture.stageId }),
  });
  return `/api/journeys/studio/journeys/${encodeURIComponent(pageId)}/pictures?${query}`;
}

type PortalPeriod = '7d' | '30d' | '90d' | 'all';

/** The worker's address of a request of the portal maker's. */
function portalsPath(
  organizationId: string,
  path = '',
  query: Record<string, string> = {}
): string {
  return `/api/studio/portals${path}?${new URLSearchParams({ organizationId, ...query })}`;
}

/** How long `request()` waits on a worker before it aborts with a 408. */
const REQUEST_TIMEOUT_MS = 10000;

/**
 * How long the course-film mint may take (owner P10). Below the page's own
 * 8s wait (`FILM_REQUEST_TIMEOUT_MS`), so a slow mint ends HERE, as a logged
 * 408, rather than as a silent give-up in the browser.
 */
const COURSE_FILM_TIMEOUT_MS = 6000;

/**
 * How long a bulk action may take (Codex-a6ofh.3.5): up to CONTENT_BULK_MAX
 * pieces, one transaction each, in turn, and each waits at most a second on
 * a row held elsewhere. The default would cut a slow run off as a 408 while
 * the worker went on changing pieces the page then calls not done.
 */
const CONTENT_BULK_TIMEOUT_MS = 30000;

/** A bulk action and its body: the action names the route, the rest is sent. */
type ContentBulkRequest =
  | ({ action: 'publish' | 'unpublish' | 'delete' } & ContentBulkInput)
  | ({ action: 'categories' } & ContentBulkCategoriesInput)
  | ({ action: 'access' } & ContentBulkAccessInput);

/** `fetch` options, plus a per-call timeout for a caller that gives up sooner. */
type RequestOptions = RequestInit & { timeoutMs?: number };

export function createServerApi(
  platform: App.Platform | undefined,
  cookies?: Cookies
) {
  // Extract session cookie for forwarding to API workers
  const sessionCookie = cookies?.get(COOKIES.SESSION_NAME);

  /**
   * Make a fetch request to a backend worker
   *
   * @param worker - Which worker to call
   * @param path - API path (starting with /)
   * @param options - Additional fetch options, plus `timeoutMs` for a call
   *   whose caller gives up sooner than the default
   * @returns Typed response data
   */
  async function request<T>(
    worker: ServiceName,
    path: string,
    { timeoutMs = REQUEST_TIMEOUT_MS, ...options }: RequestOptions = {}
  ): Promise<T> {
    const url = `${serverApiUrl(platform, worker)}${path}`;
    // Logs name the route, never its query: a visitor's search text (and any
    // other query value) must not reach a perf line or an error message.
    const logPath = path.split('?')[0];
    const headers: HeadersInit = {
      [HEADERS.CONTENT_TYPE]: MIME_TYPES.APPLICATION.JSON,
      ...options.headers,
    };

    if (sessionCookie) {
      // Forward under every name the auth worker's BetterAuth might read.
      // See buildAuthForwardingCookie for the `__Secure-` prefix rationale.
      (headers as Record<string, string>).Cookie =
        buildAuthForwardingCookie(sessionCookie);
    }

    // Abort fetch after 10 seconds (or the call's own `timeoutMs`) to prevent
    // indefinite hangs when a worker is slow or unresponsive (e.g. during E2E
    // tests with cold KV/DB).
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const timer = logger.startTimer(`api:${worker}${logPath}`);
    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers,
      });
    } catch (err) {
      clearTimeout(timeoutId);
      if (err instanceof DOMException && err.name === 'AbortError') {
        timer.end({ method: options.method ?? 'GET', status: 408 });
        throw new ApiError(
          408,
          `Request to ${worker}${logPath} timed out`,
          'REQUEST_TIMEOUT'
        );
      }
      throw err;
    }
    clearTimeout(timeoutId);
    timer.end({ method: options.method ?? 'GET', status: response.status });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      // Workers wrap errors in `{ error: { code, message, details } }`
      // (see @codex/service-errors `mapErrorToResponse`). Older callers
      // sometimes emit a flat `{ message, code }` shape (BetterAuth,
      // non-procedure routes) — fall back gracefully.
      const nested =
        body && typeof body === 'object' && body.error
          ? (body.error as {
              code?: string;
              message?: string;
              details?: unknown;
            })
          : undefined;
      const flat = body as {
        message?: string;
        code?: string;
        details?: unknown;
      } | null;
      const message = nested?.message ?? flat?.message ?? 'API Error';
      const code = nested?.code ?? flat?.code;
      const details = nested?.details ?? flat?.details;
      throw new ApiError(response.status, message, code, details);
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return null as T;
    }

    const json = await response.json();
    // Unwrap procedure() envelope to give callers the inner payload.
    //
    // Response shapes:
    //   List:   { items: T[], pagination: {...} }  → return as-is (PaginatedListResponse)
    //   Single: { data: T }                        → unwrap to T
    //   Other:  { user, session } (BetterAuth)     → return as-is
    if (json == null || typeof json !== 'object') return json as T;
    const record = json as Record<string, unknown>;
    // List envelope: { items, pagination } — return as-is, matches PaginatedListResponse<T>
    if (Array.isArray(record.items) && record.pagination != null) {
      return json as T;
    }
    // Single-item envelope: { data: T } — unwrap
    if ('data' in record) {
      return record.data as T;
    }
    // Fallback: BetterAuth, raw endpoints
    return json as T;
  }

  /**
   * Builds an ecom-api URL with `organizationId` appended to the search
   * params, merging any caller-supplied URLSearchParams. The worker
   * re-derives scope from the authenticated membership — the URL param
   * is only used by `procedure()` to resolve org context.
   */
  function withOrg(
    path: string,
    organizationId: string,
    params?: URLSearchParams
  ): string {
    const q = new URLSearchParams(params);
    q.set('organizationId', organizationId);
    return `${path}?${q}`;
  }

  type ContentCoverUpload = {
    thumbnailUrl: string;
    size: number;
    mimeType: string;
  };
  /** A content cover on to the content-api: applied (`thumbnail`), or staged for Update. */
  function sendContentCover(
    id: string,
    file: File,
    path: 'thumbnail' | 'thumbnail/stage'
  ): Promise<ContentCoverUpload> {
    return forwardMultipartUpload<ContentCoverUpload>({
      url: `${serverApiUrl(platform, 'content')}/api/content/${id}/${path}`,
      fieldName: 'thumbnail',
      file,
      fallbackFilename: 'thumbnail',
      sessionCookie,
      failureMessage: 'Thumbnail upload failed',
    });
  }

  return {
    /**
     * Low-level fetch method (for backward compatibility)
     *
     * @deprecated Use specific helper methods instead
     */
    async fetch<T>(
      worker: ServiceName,
      path: string,
      customSessionCookie?: string,
      options?: RequestInit
    ): Promise<T> {
      const url = `${serverApiUrl(platform, worker)}${path}`;
      // Logs name the route, never its query: a visitor's search text (and any
      // other query value) must not reach a perf line or an error message.
      const logPath = path.split('?')[0];
      const headers: HeadersInit = {
        [HEADERS.CONTENT_TYPE]: MIME_TYPES.APPLICATION.JSON,
        ...options?.headers,
      };

      const cookieToUse = customSessionCookie || sessionCookie;
      if (cookieToUse) {
        (headers as Record<string, string>).Cookie =
          buildAuthForwardingCookie(cookieToUse);
      }

      // AbortController timeout — matches request() to prevent indefinite hangs
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const timer = logger.startTimer(`api.fetch:${worker}${logPath}`);
      let response: Response;
      try {
        response = await fetch(url, {
          ...options,
          signal: controller.signal,
          headers,
        });
      } catch (err) {
        clearTimeout(timeoutId);
        if (err instanceof DOMException && err.name === 'AbortError') {
          timer.end({ method: options?.method ?? 'GET', status: 408 });
          throw new ApiError(
            408,
            `Request to ${worker}${logPath} timed out`,
            'REQUEST_TIMEOUT'
          );
        }
        throw err;
      }
      clearTimeout(timeoutId);
      timer.end({ method: options?.method ?? 'GET', status: response.status });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as Record<
          string,
          unknown
        > | null;
        const nested =
          body && typeof body === 'object' && body.error
            ? (body.error as {
                code?: string;
                message?: string;
                details?: unknown;
              })
            : undefined;
        const flat = body as {
          message?: string;
          code?: string;
          details?: unknown;
        } | null;
        const message = nested?.message ?? flat?.message ?? 'API Error';
        const code = nested?.code ?? flat?.code;
        const details = nested?.details ?? flat?.details;
        throw new ApiError(response.status, message, code, details);
      }

      if (response.status === 204) {
        return null as T;
      }

      const json = await response.json();
      if (json == null || typeof json !== 'object') return json as T;
      const record = json as Record<string, unknown>;
      if (Array.isArray(record.items) && record.pagination != null) {
        return json as T;
      }
      if ('data' in record) {
        return record.data as T;
      }
      return json as T;
    },

    /**
     * Authentication endpoints
     */
    auth: {
      /**
       * Get current session
       */
      getSession: () =>
        request<{ user?: UserData; session?: SessionData } | null>(
          'auth',
          '/api/auth/get-session'
        ),
    },

    /**
     * Account endpoints
     */
    account: {
      /**
       * Get user profile. `UserProfile`, not the session's `UserData`: this is
       * what identity-api returns, and `hasCustomAvatar` decides whether the
       * account forms offer Remove (Codex-kk9nv.10).
       */
      getProfile: () => request<UserProfile>('identity', '/api/user/profile'),

      /**
       * Public creator profile by username — anonymous, no session needed.
       *
       * Returns `null` for an unknown handle instead of throwing, because the
       * only caller (the `_creators/[username]` loads) renders its own
       * not-found state and a 404 here is an expected answer, not a fault.
       * Any OTHER status still throws, so a genuine outage is not silently
       * rendered as "no such creator" — which is exactly what the previous
       * bare `try/catch` around `api.fetch` did.
       */
      getPublicProfile: async (
        username: string
      ): Promise<PublicCreatorProfile | null> => {
        try {
          return await request<PublicCreatorProfile>(
            'identity',
            `/api/user/public/${encodeURIComponent(username)}`
          );
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) return null;
          throw err;
        }
      },

      /**
       * Update user profile. Answers with the updated `UserProfile`, as
       * `getProfile` does.
       */
      updateProfile: (data: UpdateProfileInput) =>
        request<UserProfile>('identity', '/api/user/profile', {
          method: 'PATCH',
          body: JSON.stringify(data),
        }),

      /**
       * Record the signed-in person's visit to an org's site, and read where
       * its "New since you were last here" starts (Codex-4mxee.3.1). One row
       * per person per org: `sinceAt` moves on after six hours or more away,
       * and is null with no earlier visit to count from. ISO strings. For
       * you's load calls it (Codex-4mxee.5.2).
       */
      recordOrgVisit: (organizationId: string) =>
        request<{ sinceAt: string | null; lastSeenAt: string }>(
          'identity',
          `/api/user/visits/${encodeURIComponent(organizationId)}`,
          { method: 'POST' }
        ),

      /**
       * "Clear your history" in Your library (Codex-4mxee.7.2): set when the
       * signed-in person last cleared their History at an org. History there
       * then lists only what they finish after it; nothing is deleted. ISO.
       */
      clearOrgHistory: (organizationId: string) =>
        request<{ historyClearedAt: string }>(
          'identity',
          '/api/user/history/clear',
          { method: 'POST', body: JSON.stringify({ organizationId }) }
        ),

      /**
       * Upgrade customer account to creator
       */
      upgradeToCreator: (data: UpgradeToCreatorInput) =>
        request<UserData & { role: string }>(
          'identity',
          '/api/user/upgrade-to-creator',
          {
            method: 'POST',
            body: JSON.stringify(data),
          }
        ),

      /** The plans they hold, a space's and a portal's: what the deletion asks about. */
      getPlans: () =>
        request<{ plans: AccountPlan[] }>(
          'identity',
          '/api/user/account/plans'
        ),

      /**
       * Soft-delete the authenticated user's own account.
       * Server requires the typed confirmation and blocks (422) if the user
       * still owns an organization, or while a plan of theirs still renews.
       */
      deleteAccount: () =>
        request<null>('identity', '/api/user/account', {
          method: 'DELETE',
          body: JSON.stringify({ confirmation: 'DELETE' }),
        }),

      /**
       * Get notification preferences
       */
      getNotificationPreferences: () =>
        request<NotificationPreferencesResponse>(
          'identity',
          '/api/user/notification-preferences'
        ),

      /**
       * Update notification preferences
       */
      updateNotificationPreferences: (
        data: UpdateNotificationPreferencesInput
      ) =>
        request<NotificationPreferencesResponse>(
          'identity',
          '/api/user/notification-preferences',
          {
            method: 'PUT',
            body: JSON.stringify(data),
          }
        ),

      /**
       * Get creator first-run onboarding state (upserts defaults on first access)
       */
      getCreatorOnboarding: () =>
        request<CreatorOnboardingResponse>(
          'identity',
          '/api/user/creator-onboarding'
        ),

      /**
       * Patch creator onboarding state (step pointer + boolean intents)
       */
      updateCreatorOnboarding: (data: UpdateCreatorOnboardingInput) =>
        request<CreatorOnboardingResponse>(
          'identity',
          '/api/user/creator-onboarding',
          {
            method: 'PATCH',
            body: JSON.stringify(data),
          }
        ),

      /**
       * Upload avatar (multipart - uses raw fetch for FormData, then unwraps procedure envelope)
       */
      uploadAvatar: (file: File): Promise<AvatarUploadResponse> =>
        forwardMultipartUpload<AvatarUploadResponse>({
          url: `${serverApiUrl(platform, 'identity')}/api/user/avatar`,
          fieldName: 'avatar',
          file,
          fallbackFilename: 'avatar',
          sessionCookie,
          failureMessage: 'Upload failed',
        }),

      /**
       * Delete avatar
       */
      deleteAvatar: () =>
        request<void>('identity', '/api/user/avatar', {
          method: 'DELETE',
        }),

      /**
       * Get purchase history
       *
       * Query parameters:
       * - page: number (default: 1)
       * - limit: number (1-100, default: 20)
       * - status: 'completed' | 'pending' | 'failed' | 'refunded' (optional filter)
       *
       * @example
       * ```typescript
       * const params = new URLSearchParams();
       * params.set('page', '1');
       * params.set('limit', '20');
       * params.set('status', 'completed');
       * const history = await api.account.getPurchaseHistory(params);
       * ```
       */
      getPurchaseHistory: (params?: URLSearchParams) =>
        request<PaginatedListResponse<PurchaseListItem>>(
          'ecom',
          `/purchases${params ? `?${params}` : ''}`
        ),

      /**
       * Where one of the user's purchases' Stripe receipts is, read inside
       * an org (Codex-4mxee.10.7): the page redirects there. Anyone else's
       * purchase, or one at another org, is a 404.
       */
      getPurchaseReceipt: (purchaseId: string, organizationId: string) =>
        request<PurchaseReceipt>(
          'ecom',
          withOrg(
            `/purchases/${encodeURIComponent(purchaseId)}/receipt`,
            organizationId
          )
        ),
    },

    /**
     * Content endpoints
     */
    content: {
      /**
       * Get content by ID
       *
       * @param id - Content UUID
       * @param options.timeoutMs - For a caller that gives up sooner than the default
       * @returns Single content item with relations (media, organization, etc.)
       */
      get: (id: string, { timeoutMs }: { timeoutMs?: number } = {}) =>
        request<ContentWithRelations>('content', `/api/content/${id}`, {
          timeoutMs,
        }),

      /**
       * The portals the creator's own piece is a practice in, draft portals
       * too (Codex-a6ofh.2.5): the live editor's "Also in the portal" line.
       */
      portals: (id: string) =>
        request<ContentPortalUses>('content', `/api/content/${id}/portals`),

      /**
       * List content with pagination and filtering
       *
       * Query parameters (from ContentQueryInput):
       * - page: number (default: 1)
       * - limit: number (1-100, default: 20)
       * - status: 'draft' | 'published' | 'archived' (optional)
       * - contentType: 'video' | 'audio' | 'written' (optional)
       * - accessType: 'free' | 'paid' | 'followers' | 'subscribers' | 'team' | 'course' (optional list filter — a query KIND label, not the stored flags)
       * - category: string filter (max 120 chars, no NUL, optional)
       * - organizationId: UUID filter (optional)
       * - scope: 'personal' (optional): content filed under no org; refused
       *   beside organizationId. Omitting both lists every org's content.
       * - creatorId: user id filter (BetterAuth text, not a UUID; optional)
       * - search: text search (max 255 chars, optional)
       * - sortBy: 'createdAt' | 'updatedAt' | 'publishedAt' | 'title' | 'viewCount' | 'purchaseCount' (default: 'createdAt')
       * - sortOrder: 'asc' | 'desc' (default: 'desc')
       *
       * @example
       * ```typescript
       * const params = new URLSearchParams();
       * params.set('status', 'published');
       * params.set('page', '1');
       * params.set('limit', '20');
       * const content = await api.content.list(params);
       * ```
       *
       * @see {@link ContentQueryInput}
       */
      list: (params?: URLSearchParams) =>
        request<PaginatedListResponse<ContentWithRelations>>(
          'content',
          `/api/content${params ? `?${params}` : ''}`
        ),

      /**
       * How the creator's content is filed (Codex-a6ofh.3.2): the personal
       * studio's "Where" menu, "Everywhere 14 · Personal 3 · Studio Alpha 9".
       */
      whereCounts: () =>
        request<ContentWhereCounts>('content', '/api/content/where-counts'),

      /**
       * What the creator's own pieces need, by kind (Codex-a6ofh.3.4): the
       * content list's "Needs you" counts, where the list looks
       * (`organizationId`, or `scope=personal`, or neither).
       */
      attention: (params?: URLSearchParams) =>
        request<ContentAttentionCounts>(
          'content',
          `/api/content/attention${params ? `?${params}` : ''}`
        ),

      /**
       * Browse content (cross-creator within an org).
       *
       * Stricter sibling of `list()`: the worker route enforces
       * `organizationId` is present and the service rejects browse-mode
       * queries that lack it. Use this from any UI that lists content
       * the signed-in user does not necessarily own (e.g. authenticated
       * /explore "popular" / "top-selling" sorts).
       *
       * Multi-tenant boundary: keeps studio drafts (no org filter) on
       * `/api/content` and prevents browse-style callers from silently
       * dropping orgId and leaking another org's data.
       */
      browse: (params: URLSearchParams) =>
        request<PaginatedListResponse<BrowseContentItem>>(
          'content',
          `/api/content/browse?${params}`
        ),

      /**
       * Create new content
       */
      create: (data: unknown) =>
        request<ContentWithRelations>('content', '/api/content', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Save fields. `asDraft`: a draft's autosave, refused (409
       * CONTENT_ALREADY_LIVE) once the piece has been live, so it never
       * writes to a live piece (Codex-a6ofh.2).
       */
      update: (
        id: string,
        data: unknown,
        options: { asDraft?: boolean } = {}
      ) =>
        request<ContentWithRelations>(
          'content',
          `/api/content/${id}${options.asDraft ? '?asDraft=true' : ''}`,
          { method: 'PATCH', body: JSON.stringify(data) }
        ),

      /**
       * Publish content (draft -> published). `whenReady`: media still on
       * its way schedules instead of refusing, and the draft comes back
       * still a draft with `publishRequestedAt` set (Codex-a6ofh.2.7).
       */
      publish: (id: string, options: { whenReady?: boolean } = {}) =>
        request<ContentWithRelations>(
          'content',
          `/api/content/${id}/publish${options.whenReady ? '?whenReady=true' : ''}`,
          { method: 'POST' }
        ),

      /**
       * Cancel a publish-when-ready schedule, and any reason a scheduled
       * attempt didn't go live. 409 CONTENT_ALREADY_LIVE: it went live first.
       */
      cancelPublishRequest: (id: string) =>
        request<ContentWithRelations>(
          'content',
          `/api/content/${id}/publish-request`,
          { method: 'DELETE' }
        ),

      /**
       * Unpublish content (published -> draft)
       */
      unpublish: (id: string) =>
        request<ContentWithRelations>(
          'content',
          `/api/content/${id}/unpublish`,
          {
            method: 'POST',
          }
        ),

      /**
       * Delete content
       */
      delete: (id: string) =>
        request<void>('content', `/api/content/${id}`, {
          method: 'DELETE',
        }),

      /**
       * One action on up to CONTENT_BULK_MAX of the creator's pieces
       * (Codex-a6ofh.3.5), a result for each: `publish`, `unpublish` and
       * `delete` take `{ ids }`, `categories` `{ ids, categoryIds }`, and
       * `access` `{ ids, access }`, typed by the action.
       */
      bulk: ({ action, ...body }: ContentBulkRequest) =>
        request<ContentBulkResponse>('content', `/api/content/bulk/${action}`, {
          method: 'POST',
          body: JSON.stringify(body),
          timeoutMs: CONTENT_BULK_TIMEOUT_MS,
        }),

      /**
       * Upload content thumbnail.
       *
       * Goes through `forwardMultipartUpload` like every other multipart path.
       * It used to hand the inbound `File` straight to a new FormData, which is
       * precisely the shape that arrives at the worker WITHOUT a filename in
       * workerd and is rejected as MissingFileError — the bug the helper's
       * header says it exists to stop a third path reintroducing. It also
       * masked the worker's real error behind a fixed string.
       */
      uploadThumbnail: (id: string, file: File) =>
        sendContentCover(id, file, 'thumbnail'),

      /**
       * Ready a cover for a piece that has been live, without applying it
       * (Codex-a6ofh.2.5): Update sends the URL this returns.
       */
      stageThumbnail: (id: string, file: File) =>
        sendContentCover(id, file, 'thumbnail/stage'),

      /**
       * Delete content thumbnail
       */
      deleteThumbnail: (id: string) =>
        request<void>('content', `/api/content/${id}/thumbnail`, {
          method: 'DELETE',
        }),

      /**
       * List public content for an organization or a creator (no auth required)
       *
       * Query parameters (from PublicContentQueryInput). One of orgId,
       * creatorId or slug is required:
       * - orgId: UUID - organization to scope content
       * - creatorId: user id (BetterAuth text) - one creator's content across
       *   their orgs and personal space (their public profile, Codex-osuqt)
       * - slug: exact content slug (a detail-page lookup)
       * - page: number (default: 1)
       * - limit: number (1-50, default: 20)
       * - contentType: 'video' | 'audio' | 'written' (optional)
       * - search: text search (max 255 chars, optional)
       * - sort: 'newest' | 'oldest' | 'title' (default: 'newest')
       *
       * @example
       * ```typescript
       * const params = new URLSearchParams();
       * params.set('orgId', orgId);
       * params.set('sort', 'newest');
       * params.set('limit', '12');
       * const content = await api.content.getPublicContent(params);
       * ```
       */
      getPublicContent: async (params?: URLSearchParams) => {
        const list = await request<
          PaginatedListResponse<
            PublicContentListItem & { sharePath?: string | null }
          >
        >('content', `/api/content/public${params ? `?${params}` : ''}`);
        const base = serverApiUrl(platform, 'content');
        return {
          ...list,
          items: list.items.map((item) => withShare(item, base, item.title)),
        };
      },

      /**
       * List an organization's published topic categories for the landing
       * "Browse by topic" section (public, no auth). Rows arrive ordered by
       * the curator's `sortOrder`; cover keys are already resolved to
       * md-variant CDN URLs server-side (raw R2 keys are never exposed).
       */
      getPublicCategories: async (orgId: string) => {
        const topics = await request<
          Array<{
            id: string;
            name: string;
            slug: string;
            description: string | null;
            /** Absent from an older content-api, or a CDN copy of its answer. */
            leadIn?: string | null;
            icon: string | null;
            sortOrder: number;
            coverImageUrl: string | null;
            sharePath?: string | null;
            /**
             * Published pieces in the topic. Optional because a content-api
             * deployed before the count, or a CDN copy of its response, sends
             * none.
             */
            contentCount?: number;
          }>
        >(
          'content',
          `/api/content/public/categories?orgId=${encodeURIComponent(orgId)}`
        );
        const base = serverApiUrl(platform, 'content');
        return topics.map((topic) => withShare(topic, base, topic.name));
      },

      /**
       * Get published content platform-wide (discover page).
       * No org scoping — returns content from all organizations.
       */
      getDiscoverContent: (params?: URLSearchParams) =>
        request<PaginatedListResponse<PublicContentListItem>>(
          'content',
          `/api/content/public/discover${params ? `?${params}` : ''}`
        ),

      /**
       * Check if a content slug is available
       */
      checkSlug: (
        slug: string,
        organizationId?: string | null,
        excludeContentId?: string | null
      ) => {
        const params = new URLSearchParams();
        if (organizationId) params.set('organizationId', organizationId);
        if (excludeContentId) params.set('excludeContentId', excludeContentId);
        const qs = params.toString();
        return request<CheckSlugResponse>(
          'content',
          `/api/content/check-slug/${encodeURIComponent(slug)}${qs ? `?${qs}` : ''}`
        );
      },
    },

    /**
     * Category (topic taxonomy) endpoints — co-deployed on content-api at
     * `/api/categories`. Every call carries `?organizationId=` to target the
     * ORG space; omitting it would silently operate on the caller's PERSONAL
     * creator space (the backend's `organizationId` query param is optional).
     * The studio management surface always curates an org, so `organizationId`
     * is a required argument here.
     */
    categories: {
      /**
       * List categories in the caller's resolved space (paginated).
       * `params` MUST include `organizationId` for the org space. Each row
       * carries a resolved `coverImageUrl` (md variant) or null — the raw R2
       * key is never the display source.
       */
      list: (params: URLSearchParams) =>
        request<
          PaginatedListResponse<Category & { coverImageUrl: string | null }>
        >('content', `/api/categories?${params}`),

      /**
       * Create a category in the given org space. 201 → the new row.
       */
      create: (organizationId: string, data: CreateCategoryInput) =>
        request<Category>(
          'content',
          `/api/categories?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'POST', body: JSON.stringify(data) }
        ),

      /**
       * Update a category's editable fields (slug stays stable across renames).
       */
      update: (
        categoryId: string,
        organizationId: string,
        data: UpdateCategoryInput
      ) =>
        request<Category>(
          'content',
          `/api/categories/${categoryId}?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'PATCH', body: JSON.stringify(data) }
        ),

      /**
       * Soft-delete a category. 204 → null.
       */
      remove: (categoryId: string, organizationId: string) =>
        request<void>(
          'content',
          `/api/categories/${categoryId}?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'DELETE' }
        ),

      /**
       * Reorder categories — assigns sortOrder = array index. 204 → null.
       */
      reorder: (organizationId: string, orderedIds: string[]) =>
        request<void>(
          'content',
          `/api/categories/reorder?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'POST', body: JSON.stringify({ orderedIds }) }
        ),

      /**
       * Upload (or replace) a category cover image (multipart). Mirrors
       * `org.uploadLogo` — re-forwards the File via `forwardMultipartUpload`
       * with a deterministic filename so workerd never drops it, then unwraps
       * the single-item envelope. Returns the persisted key + resolved md URL.
       */
      uploadCover: (
        categoryId: string,
        organizationId: string,
        file: File
      ): Promise<{ coverImageKey: string | null; coverImageUrl: string }> =>
        forwardMultipartUpload<{
          coverImageKey: string | null;
          coverImageUrl: string;
        }>({
          url: `${serverApiUrl(platform, 'content')}/api/categories/${categoryId}/cover?organizationId=${encodeURIComponent(organizationId)}`,
          fieldName: 'cover',
          file,
          fallbackFilename: 'cover',
          sessionCookie,
          failureMessage: 'Cover upload failed',
        }),
    },

    /**
     * Content access endpoints
     */
    access: {
      /**
       * Get streaming URL for content. `includeBody` also returns the body
       * once access is granted (a row never released is granted to no one):
       * the detail pages' body source for a gated piece (Codex-039vo). Never
       * set it from a remote query, whose result SvelteKit ships to the
       * browser.
       */
      getStreamingUrl: (
        contentId: string,
        options: { includeBody?: boolean } = {}
      ) =>
        request<StreamingUrlResponse>(
          'access',
          `/api/access/content/${contentId}/stream${options.includeBody ? '?include=body' : ''}`
        ),

      /**
       * An item withdrawn from sale that this reader still has, by its detail
       * URL's key: an org piece's `orgId` or a personal piece's `creatorId`,
       * plus its slug (Codex-ov2ii). A 404 for anyone without access.
       */
      getWithdrawnContent: (
        key: ({ orgId: string } | { creatorId: string }) & { slug: string }
      ) =>
        request<WithdrawnContentItem>(
          'access',
          `/api/access/content/withdrawn?${new URLSearchParams(key)}`
        ),

      /**
       * Get playback progress
       */
      getProgress: (contentId: string) =>
        request<PlaybackProgressResponse>(
          'access',
          `/api/access/content/${contentId}/progress`
        ),

      /**
       * Save playback progress
       */
      saveProgress: (contentId: string, data: unknown) =>
        request<UpdatePlaybackProgressResponse>(
          'access',
          `/api/access/content/${contentId}/progress`,
          {
            method: 'POST',
            body: JSON.stringify(data),
          }
        ),

      /** Start a piece again: the person's place goes to 0 on every device. */
      restartPlayback: (contentId: string) =>
        request<{ restarts: number }>(
          'access',
          `/api/access/content/${contentId}/progress/restart`,
          { method: 'POST' }
        ),

      /**
       * Remove a piece from the person's Continue on every device, until they
       * next play it (Codex-4mxee.3.3). 404 when they have no progress on it.
       */
      dismissFromContinue: (contentId: string) =>
        request<null>(
          'access',
          `/api/access/content/${contentId}/progress/dismiss`,
          { method: 'POST' }
        ),

      /**
       * Undo a removal from Continue (Codex-4mxee.10.6): back on every
       * device, in its own place. 404 when they have no progress on it.
       */
      restoreToContinue: (contentId: string) =>
        request<null>(
          'access',
          `/api/access/content/${contentId}/progress/restore`,
          { method: 'POST' }
        ),

      /**
       * Undo "Mark as finished" (Codex-4mxee.10.6): the row back as the card
       * showed it. 409 when nothing finished is there to undo.
       */
      unfinishPlayback: (
        contentId: string,
        data: {
          positionSeconds: number;
          durationSeconds: number;
          updatedAt: string;
        }
      ) =>
        request<null>(
          'access',
          `/api/access/content/${contentId}/progress/unfinish`,
          { method: 'POST', body: JSON.stringify(data) }
        ),

      /**
       * Get user library (purchased + free content)
       *
       * Query parameters (standard pagination):
       * - page: number (default: 1)
       * - limit: number (1-100, default: 20)
       *
       * @see {@link PaginationInput}
       */
      getUserLibrary: (params?: URLSearchParams) =>
        request<UserLibraryResponse>(
          'access',
          `/api/access/user/library${params ? `?${params}` : ''}`
        ),

      /**
       * The person's Saved, newest first, only what they may still see
       * (Codex-4mxee.3.2). `page`, `limit`, `organizationId`.
       */
      getSavedItems: (params?: URLSearchParams) =>
        request<SavedItemsPage>(
          'access',
          `/api/access/user/saved${params ? `?${params}` : ''}`
        ),

      /** Save a piece (204). 404 for a piece the person may not see. */
      saveItem: (contentId: string) =>
        request<null>('access', `/api/access/user/saved/${contentId}`, {
          method: 'PUT',
        }),

      /** Remove a piece from Saved (204, also when it was not saved). */
      unsaveItem: (contentId: string) =>
        request<null>('access', `/api/access/user/saved/${contentId}`, {
          method: 'DELETE',
        }),

      // ── Course journeys (Codex-2pryk Round-D) ─────────────────────────────
      // Journey reads/writes hit content-api (ServiceName 'access' → port 4001,
      // same worker) via the /api/access + /api/journeys mounts. The worker
      // derives the user from the forwarded session cookie, so these take no
      // userId argument. Each maps 1:1 to a $lib/server/journeys/round-d-seam
      // function the Phase-2 FE swaps its mock body for.

      /**
       * Entitlement gate for a course dashboard/journey (SPEC §6.3), whole:
       * `canEnter`, and on a refusal the `disputeHold` that explains it
       * (Codex-2hxff.60). The seam's `resolveCanEnterCourse` keeps the bare
       * boolean for the gates that need only that.
       */
      courseEntry: (courseId: string) =>
        request<CourseEntryResponse>(
          'access',
          `/api/access/courses/${courseId}/can-enter`
        ),

      /**
       * Entitlement check gating a signed stream (SPEC §6.3). Works
       * unauthenticated (public / free content resolves as userId=null).
       */
      canView: (contentId: string) =>
        request<{ canView: boolean }>(
          'access',
          `/api/access/content/${contentId}/can-view`
        ).then((r) => r.canView),

      /** Which of these pieces (24 at most) the signed-in person may open. */
      canViewEach: (contentIds: readonly string[]) =>
        request<{ canView: string[] }>(
          'access',
          '/api/access/content/can-view',
          { method: 'POST', body: JSON.stringify({ contentIds }) }
        ).then((r) => r.canView),

      /** Resolve a course summary by its org-scoped slug (null if none). */
      courseBySlug: (organizationId: string, slug: string) =>
        request<JourneyCourseSummary | null>(
          'access',
          `/api/journeys/courses/by-slug?organizationId=${encodeURIComponent(
            organizationId
          )}&slug=${encodeURIComponent(slug)}`
        ),

      /** Where a portal that has left this address is now (null if none has). */
      movedPortal: (organizationId: string, slug: string) =>
        request<{ slug: string } | null>(
          'access',
          `/api/journeys/courses/moved?organizationId=${encodeURIComponent(
            organizationId
          )}&slug=${encodeURIComponent(slug)}`
        ),

      /**
       * Public: the PUBLISHED course(s) that include a content item as a
       * practice — the standalone content page's journey cross-link (F19/F20).
       * No auth needed (published-course public chrome only). `{ courses: [] }`
       * when the item belongs to no published course.
       */
      contentCourses: (contentId: string) =>
        request<ContentCourseLinks>(
          'access',
          `/api/journeys/content/${encodeURIComponent(contentId)}/courses`
        ),

      /**
       * Public course SALES PAGE by org-scoped landing-page slug (null if no
       * published page/course). Fully public — no auth needed (WP-3 shell).
       */
      coursePage: async (organizationId: string, slug: string) => {
        const found = await request<
          (JourneyCoursePage & { course: { sharePath?: string | null } }) | null
        >(
          'access',
          `/api/journeys/pages/by-slug?organizationId=${encodeURIComponent(
            organizationId
          )}&slug=${encodeURIComponent(slug)}`
        );
        if (!found) return null;
        const base = serverApiUrl(platform, 'content');
        return {
          ...found,
          course: withShare(found.course, base, found.course.title),
        };
      },

      /**
       * Public 30s sell-preview clips (intro + reel) for a course (null if the
       * course is not published). Public preview manifest URLs — no signing.
       */
      courseSellPreview: (courseId: string) =>
        request<SellPreview | null>(
          'access',
          `/api/journeys/courses/${courseId}/sell-preview`
        ),

      /**
       * A course sales film's signed FULL stream (owner P10), asked for by a
       * visitor's press: a 10-minute film-proxy URL, or null when the film may
       * only play its 30s preview (a paid practice uses it, or it is not a
       * published course's). Public; the worker re-checks on every call.
       */
      courseFilmStream: (
        organizationId: string,
        courseId: string,
        film: SalesFilm
      ) =>
        request<CourseFilmStreamResponse | null>(
          'access',
          `/api/access/courses/${encodeURIComponent(
            courseId
          )}/films/${film}/stream?organizationId=${encodeURIComponent(
            organizationId
          )}`,
          { timeoutMs: COURSE_FILM_TIMEOUT_MS }
        ),

      /**
       * The org landing's intro film in FULL (Codex-376dl), asked for by a
       * visitor's press: the course film's twin, on the same 6s bound. Null
       * when it may only play its 30s preview (paid content uses it, it is
       * not ready, or its creator left). Public; the worker re-checks.
       */
      /**
       * A plainly free piece's 30-second preview, for anyone (Codex-4mxee.12.4):
       * the Front's "Play a preview". Null for a piece that is not free, has no
       * preview, or does not exist. The answer is the same for everyone: the
       * Front asks it with no session (`requestFreePreview`).
       */
      freePreview: (contentId: string) =>
        request<FreePreviewResponse | null>(
          'access',
          `/api/access/content/${encodeURIComponent(contentId)}/preview`
        ),

      orgFilmStream: (organizationId: string) =>
        request<OrgFilmStreamResponse | null>(
          'access',
          `/api/access/orgs/${encodeURIComponent(organizationId)}/film/stream`,
          { timeoutMs: COURSE_FILM_TIMEOUT_MS }
        ),

      /**
       * Public journey DISCOVERY list (Codex-oi2w4) — published course-journeys
       * for the org home "featured" rail (`featured: true`) + the Explore grid.
       * Fully public; carries no per-user state.
       */
      listPublishedJourneys: (
        organizationId: string,
        // `q` (Codex-4mxee.3.5): a portal whose title, a live stage's name or
        // a published practice's title holds it; such a read skips KV.
        opts: { featured?: boolean; limit?: number; q?: string } = {}
      ) =>
        request<JourneyCardView[]>(
          'access',
          `/api/journeys/published?organizationId=${encodeURIComponent(
            organizationId
          )}${opts.featured ? '&featured=true' : ''}${
            opts.limit ? `&limit=${opts.limit}` : ''
          }${opts.q ? `&q=${encodeURIComponent(opts.q)}` : ''}`
        ),

      /** The practices of each published portal, by name. Public. */
      listPortalPracticeNames: (organizationId: string) =>
        request<PortalPracticeNames[]>(
          'access',
          `/api/journeys/published/practice-names?organizationId=${encodeURIComponent(
            organizationId
          )}`
        ),

      /**
       * The session user's ENROLLED journeys in this org, with a progress rollup
       * (the library "Your journeys" shelf + continue rail). Auth-scoped — the
       * content-api reads `userId` from the forwarded session; `organizationId`
       * scopes results to the browsed space. `paths` adds whether each is open
       * to them now, and the path of those that are.
       */
      listEnrolledJourneys: (
        organizationId: string,
        opts: { paths?: boolean } = {}
      ) =>
        request<(EnrolledJourneyCard & PortalOnTheShelf)[]>(
          'access',
          `/api/journeys/enrolled?organizationId=${encodeURIComponent(
            organizationId
          )}${opts.paths ? '&paths=true' : ''}`
        ),

      /** Dashboard payload (enrollment + curriculum + progress rollup). */
      courseDashboard: (courseId: string) =>
        request<CourseDashboardData | null>(
          'access',
          `/api/journeys/courses/${courseId}/dashboard`
        ),

      /** Go into a portal: the first time writes the caller down in it. */
      enterPortal: (courseId: string) =>
        request<PortalEntry>(
          'access',
          `/api/journeys/courses/${courseId}/entry`,
          { method: 'POST' }
        ),

      /**
       * The member LIBRARY "Your journeys" shelf: every course the caller is
       * enrolled in within one org, each with a progress rollup. The worker
       * derives the user from the session; `organizationId` only narrows scope.
       */
      listEnrolledCourses: (organizationId: string) =>
        request<EnrolledCourseSummary[]>(
          'access',
          `/api/journeys/user/enrollments?organizationId=${encodeURIComponent(
            organizationId
          )}`
        ),

      /**
       * The pieces in this org that the caller's portals open to them (ids),
       * of those a card would ask money, a membership or a follow for.
       */
      listPiecesOpenedByPortals: (organizationId: string) =>
        request<string[]>(
          'access',
          `/api/journeys/user/opened-pieces?organizationId=${encodeURIComponent(
            organizationId
          )}`
        ),

      /** In-course player payload (practice + playlist + signed stream URL). */
      inCoursePractice: (courseId: string, contentSlug: string) =>
        request<InCoursePracticeResponse | null>(
          'access',
          `/api/journeys/courses/${courseId}/practices/${encodeURIComponent(
            contentSlug
          )}`
        ),

      /** Take a practice's tick back (a repeat is a no-op). */
      takeBackCompletion: (contentId: string) =>
        request<null>(
          'access',
          `/api/journeys/practices/completions/${contentId}`,
          { method: 'DELETE' }
        ),

      /**
       * Record a practice completion (idempotent — repeat is a no-op).
       * `completedAt` puts one that was taken back on the day it had.
       */
      persistCompletion: (input: {
        contentId: string;
        source: CompletionSource;
        completedAt?: string;
      }) =>
        request<PracticeTick>('access', `/api/journeys/practices/completions`, {
          method: 'POST',
          body: JSON.stringify(input),
        }),

      /**
       * Studio journey INSIGHTS (Codex-2pryk Round-D · WP-7): `live` (financial)
       * + `course` (engagement) aggregation for one reporting period. Owner/admin
       * only — the content-api route enforces `requireOrgManagement` and
       * re-derives scope from the session, so the `organizationId` here is used
       * only for org resolution, never as the authorization source. Money is GBP
       * pence.
       *
       * Keyed by LANDING-PAGE id (Codex-xo3bl) — the id the studio URL and
       * `listJourneys` both carry. The worker resolves it to the subject course.
       * This parameter was named `courseId`, so callers passed `page.params.id`
       * straight into a `courses.id` lookup and every read 404'd.
       */
      courseInsights: (
        organizationId: string,
        pageId: string,
        period: string
      ) =>
        request<JourneyInsightsData>(
          'access',
          `/api/journeys/insights?organizationId=${encodeURIComponent(
            organizationId
          )}&pageId=${encodeURIComponent(pageId)}&period=${encodeURIComponent(
            period
          )}`
        ),

      /**
       * Studio index BATCH revenue (Codex-9p47t): authoritative gross revenue
       * per journey (30d default), keyed by landing-page id — the figure
       * `listJourneys` omits (revenueCents null) to avoid drift. Owner/admin
       * only; `organizationId` is for org resolution only. Money is GBP pence;
       * journeys with no revenue are omitted from the map.
       */
      listJourneyRevenue: (organizationId: string, period?: string) =>
        request<Record<string, number>>(
          'access',
          `/api/journeys/insights/org-revenue?organizationId=${encodeURIComponent(
            organizationId
          )}${period ? `&period=${encodeURIComponent(period)}` : ''}`
        ),

      // ── Studio journey MANAGEMENT (Codex-isr02 · page-builder write path) ──
      // Owner/admin only — the content-api routes enforce `requireOrgManagement`
      // and re-derive scope from the session; `organizationId` here is used ONLY
      // for org resolution, never as the authorization source.

      /**
       * Studio index — the org's journeys, newest-edited first (optional status).
       * Each row carries a resolved `coverImageUrl` (the `md` variant, the same
       * one the public portal card serves) or null; the CDN base is env-owned and
       * supplied by the worker route, never by this client.
       */
      listJourneys: (organizationId: string, status?: string) =>
        request<JourneyListItem[]>(
          'access',
          `/api/journeys/studio/journeys?organizationId=${encodeURIComponent(
            organizationId
          )}${status ? `&status=${encodeURIComponent(status)}` : ''}`
        ),

      /** Create a journey (draft). Returns the new page id + slug. */
      createJourney: (
        organizationId: string,
        input: { title: string; pageType: string }
      ) =>
        request<{ id: string; slug: string }>(
          'access',
          `/api/journeys/studio/journeys?organizationId=${encodeURIComponent(
            organizationId
          )}`,
          { method: 'POST', body: JSON.stringify(input) }
        ),

      /** Load a page draft into the builder (null if foreign/missing). */
      getJourneyForBuilder: (organizationId: string, pageId: string) =>
        request<JourneyPageRecord | null>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}?organizationId=${encodeURIComponent(organizationId)}`
        ),

      /**
       * STUDIO curriculum read (Codex-03cwh) — the two-pane editor's admin
       * curriculum for a journey (resolved from the landing-page id to its
       * subject course), INCLUDING draft-content practices + picker metadata.
       * Owner/admin only; `organizationId` is for org resolution only.
       */
      getCourseCurriculum: (organizationId: string, pageId: string) =>
        request<EditorCurriculum>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/curriculum?organizationId=${encodeURIComponent(organizationId)}`
        ),

      /**
       * STUDIO curriculum bulk-save (Codex-03cwh) — persist the whole desired
       * curriculum (stages + practice joins) for the journey's subject course in
       * one transaction; returns the freshly-persisted curriculum.
       */
      saveCourseCurriculum: (
        organizationId: string,
        pageId: string,
        body: {
          stages: Array<{
            id: string | null;
            name: string;
            gloss: string | null;
            /** Left out: what the stage has is kept. `null` clears it. */
            about?: string | null;
            /** As `about`. */
            mediaId?: string | null;
            practices: Array<{ contentId: string }>;
          }>;
        }
      ) =>
        request<EditorCurriculum>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/curriculum?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'PUT', body: JSON.stringify(body) }
        ),

      /**
       * Studio LIVE-PREVIEW read (Codex-isr02 P0b-2) — the sell-page envelope
       * for ANY status (drafts included), management-gated (owner/admin; the
       * worker authorizes the client-supplied org against the session's
       * membership). Powers the builder iframe rendering an unpublished draft;
       * null for a foreign/missing/non-managed page so the public load
       * fail-closes to 404.
       */
      coursePagePreview: (organizationId: string, slug: string) =>
        request<JourneyCoursePage | null>(
          'access',
          `/api/journeys/studio/journeys/preview/by-slug?organizationId=${encodeURIComponent(
            organizationId
          )}&slug=${encodeURIComponent(slug)}`
        ),

      /**
       * Persist the builder's draft (sections/brand/title/slug/status). The param
       * is the editable subset the save touches; `brandOverrides` is optional to
       * stay assignable from SvelteKit's `command()`-inferred record (which infers
       * `.nullable()` fields as optional). The full record is still serialised —
       * the worker's Zod schema validates/strips it.
       */
      saveJourneyPage: (
        organizationId: string,
        record: Pick<
          JourneyPageRecord,
          'id' | 'title' | 'slug' | 'status' | 'sections'
        > & {
          brandOverrides?: JourneyPageRecord['brandOverrides'];
          /** The page's LOOK — absent means "leave the stored bundle alone". */
          design?: JourneyPageRecord['design'];
          /**
           * The page's SEO / share metadata — absent means "leave the stored bag
           * alone", never "clear it" (clearing is expressed as empty strings).
           *
           * Declared because the endpoint HONOURS it: `saveJourneyPageBodySchema`
           * accepts `seo` and the service writes it. The whole record is
           * serialised regardless, so the key already travelled — this makes the
           * type say so, instead of leaving a caller that forwards a loaded
           * record (`setJourneyStatus`) relying on TS not checking excess
           * properties through a variable.
           */
          seo?: JourneyPageRecord['seo'];
          /**
           * The revision the copy was made from: named, the save is refused
           * (412) once the stored page has moved on (Codex-61zsk.18).
           */
          revision?: JourneyPageRecord['revision'];
        }
      ) =>
        request<{ revision: string }>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            record.id
          )}?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'PUT', body: JSON.stringify(record) }
        ),

      /**
       * Set the journey's ways-in + prices (pence, GBP). The ONLY write path to a
       * course's price — the worker persists the page's offer presentation and the
       * authoritative `courses.price_cents` in one transaction, so the sales page
       * and the checkout can never disagree about whether the journey is buyable.
       * Separate from `saveJourneyPage` so a price change needs no republish.
       */
      updateJourneyOffer: (
        organizationId: string,
        pageId: string,
        // The TOTAL offer bag (every path explicitly on/off). Declared inline
        // rather than as `PageOffer` — whose fields are all optional for the
        // render side — so a caller cannot omit a toggle and leave it ambiguous.
        offer: {
          tiersEnabled: boolean;
          subscriptionEnabled: boolean;
          subscriptionPriceCents: number | null;
          oneOffEnabled: boolean;
          oneOffPriceCents: number | null;
        }
      ) =>
        request<PageOffer>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/offer?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'PATCH', body: JSON.stringify(offer) }
        ),

      /**
       * Promote or demote the journey on the org homepage
       * (`landing_pages.featured`) — the studio journeys list's toggle.
       *
       * A route of its own rather than a field on the page save, because
       * `saveJourneyPageBodySchema` is `.strict()` and shared with the builder's
       * autosave: folding a merchandising flag into it would make every save
       * 400, and quietly widening that schema is how a silently-dropped value
       * ships. Returns 204 — the caller already knows the value it set.
       */
      setJourneyFeatured: (
        organizationId: string,
        pageId: string,
        featured: boolean
      ) =>
        request<null>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/featured?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'PATCH', body: JSON.stringify({ featured }) }
        ),

      /**
       * DUPLICATE the portal's SALES PAGE as a new draft — one `landing_pages`
       * row, and NOT the course: the copy fronts the SAME subject course, so its
       * curriculum, its stages and its enrolments are shared rather than cloned.
       * `design` / `brandOverrides` / `seo` come across; `offer` does not, because
       * money must be set deliberately on the copy.
       *
       * No body. The title (`"<title> (copy)"`) and a verified-free org-unique
       * slug are DERIVED server-side — the slug-space spans `landing_pages` AND
       * `courses`, and only the service can check both inside the insert's own
       * transaction.
       */
      duplicateJourney: (organizationId: string, pageId: string) =>
        request<{ id: string; slug: string; title: string }>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/duplicate?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'POST' }
        ),

      /**
       * SOFT-DELETE the portal's landing page (`deleted_at`). The subject course,
       * its curriculum, every purchase and every completion survive — this
       * removes the sales page and the studio row, nothing else.
       *
       * 409 while the page is PUBLISHED, by design: `courses.status` is only ever
       * written by the page save's cascade, so deleting a live page would leave
       * the course listed on /explore and on the enrolled shelves with no sales
       * page behind it. The caller must unpublish first — which the list's own
       * Unpublish does, through that cascade.
       */
      deleteJourney: (organizationId: string, pageId: string) =>
        request<null>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'DELETE' }
        ),

      // ── Sell media + cover (Codex-eqh0z) ──────────────────────────────────

      /**
       * Read the journey's sell media — the six `media_items` refs the sales
       * page's `hero` / `introVideo` / `reel` / `guide` sections resolve, plus the cover
       * URL. Separate from `getJourneyForBuilder` because these columns live on
       * the subject COURSE and the page-save body is `.strict()`.
       */
      getJourneySellMedia: (organizationId: string, pageId: string) =>
        request<JourneySellMedia>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/media?organizationId=${encodeURIComponent(organizationId)}`
        ),

      /**
       * Set the journey's sell media. A TOTAL write — every slot is sent, so a
       * `null` CLEARS that slot. The worker org-scopes each non-null id (the
       * media's creator must be an active member of this org) and rejects a
       * foreign id with 403 before writing anything.
       */
      updateJourneySellMedia: (
        organizationId: string,
        pageId: string,
        media: {
          introVideoMediaId: string | null;
          previewVideoMediaId: string | null;
          guideVideoMediaId: string | null;
          guidePortraitMediaId: string | null;
          heroMediaId: string | null;
          signatureMediaId: string | null;
        }
      ) =>
        request<JourneySellMedia>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/media?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'PATCH', body: JSON.stringify(media) }
        ),

      /**
       * Upload (or replace) the journey's still cover (multipart). Mirrors
       * `categories.uploadCover` — re-forwards the File via
       * `forwardMultipartUpload` with a deterministic filename so workerd never
       * drops it (a plain re-forward loses the filename and the worker 400s).
       */
      uploadJourneyCover: (
        organizationId: string,
        pageId: string,
        file: File
      ): Promise<{ coverImageUrl: string }> =>
        forwardMultipartUpload<{ coverImageUrl: string }>({
          url: `${serverApiUrl(
            platform,
            'access'
          )}/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/cover?organizationId=${encodeURIComponent(organizationId)}`,
          fieldName: 'cover',
          file,
          fallbackFilename: 'cover',
          sessionCookie,
          failureMessage: 'Cover upload failed',
        }),

      /**
       * Keep a cover's two drawings, made in the studio from the cover whose
       * stored key is `coverKey`: 409 when it has changed since.
       */
      uploadCoverEngraving: (
        organizationId: string,
        pageId: string,
        drawing: { inks: string; coverKey: string; paper: File; dark: File }
      ): Promise<{ coverEngraving: CoverEngraving | null }> =>
        forwardMultipartParts<{ coverEngraving: CoverEngraving | null }>({
          url: `${serverApiUrl(
            platform,
            'access'
          )}/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/cover/engraving?${new URLSearchParams({
            organizationId,
            inks: drawing.inks,
            coverKey: drawing.coverKey,
          })}`,
          parts: (['paper', 'dark'] as const).map((field) => ({
            fieldName: field,
            file: drawing[field],
            fallbackFilename: `${field}.webp`,
          })),
          sessionCookie,
          failureMessage: 'The drawings could not be saved',
        }),

      /** Clear the journey's cover — the card falls back to its typographic form. */
      deleteJourneyCover: (organizationId: string, pageId: string) =>
        request<void>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/cover?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'DELETE' }
        ),

      /**
       * Upload the course's HERO image (Codex-490z7 / contract A32).
       *
       * A sibling of `uploadJourneyCover` above, and deliberately not folded
       * into it: the two write different columns (`heroImageKey` vs
       * `coverImageKey`), land under different R2 prefixes, and the worker
       * declares a different multipart field for each.
       *
       * `fieldName: 'image'` MUST match the worker's `files` key
       * (`workers/content-api/src/routes/journeys.ts`, the `hero-image` route),
       * and `fallbackFilename` MUST be present — a plain re-forward of a `File`
       * from web to worker LOSES the filename in workerd and the worker 400s,
       * which is a production-only failure. That is what
       * `forwardMultipartUpload` exists to prevent.
       */
      uploadJourneyHeroImage: (
        organizationId: string,
        pageId: string,
        file: File
      ): Promise<{ heroImageUrl: string }> =>
        forwardMultipartUpload<{ heroImageUrl: string }>({
          url: `${serverApiUrl(
            platform,
            'access'
          )}/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/hero-image?organizationId=${encodeURIComponent(organizationId)}`,
          fieldName: 'image',
          file,
          fallbackFilename: 'hero',
          sessionCookie,
          failureMessage: 'Hero image upload failed',
        }),

      /**
       * Clear the course's hero image. The hero then falls back down A32's
       * chain — the hero video's poster frame, then the synthetic plate — so
       * clearing this is not the same as having no hero.
       */
      deleteJourneyHeroImage: (organizationId: string, pageId: string) =>
        request<void>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/hero-image?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'DELETE' }
        ),

      /**
       * Upload one of a portal's own pictures: the guide's photograph, or a
       * stage's. `fieldName` is the worker's `files` key (its `pictures`
       * route); the re-forward goes this way for the hero's reason.
       */
      uploadPortalPicture: (
        organizationId: string,
        pageId: string,
        picture: PortalPictureTarget,
        file: File
      ): Promise<{ pictureUrl: string }> =>
        forwardMultipartUpload<{ pictureUrl: string }>({
          url: `${serverApiUrl(platform, 'access')}${portalPicturePath(
            organizationId,
            pageId,
            picture
          )}`,
          fieldName: 'picture',
          file,
          fallbackFilename: 'picture',
          sessionCookie,
          failureMessage: 'Picture upload failed',
        }),

      /** Take that picture away; the same answer when there is none. */
      deletePortalPicture: (
        organizationId: string,
        pageId: string,
        picture: PortalPictureTarget
      ) =>
        request<void>(
          'access',
          portalPicturePath(organizationId, pageId, picture),
          { method: 'DELETE' }
        ),

      /**
       * Upload a FREE-PLACEMENT page image (contract amendment A3,
       * Codex-61zsk.10) — not another named still slot like the three above.
       * The kit's block inspector puts the returned `key` into whatever prop
       * it belongs to and saves the page normally; there is deliberately no
       * `deletePageImage` sibling, because there is no column to clear —
       * `saveJourneyPage`'s own save-time diff is what notices a dropped
       * reference and queues it for the orphan sweep.
       *
       * Same `forwardMultipartUpload` re-forward as `uploadJourneyHeroImage`
       * above, for the same reason: a plain re-forward of a `File` from web
       * to worker LOSES the filename in workerd and the worker 400s.
       * `fieldName: 'image'` MUST match the worker's `files` key
       * (`workers/content-api/src/routes/journeys.ts`, the `images` route).
       */
      uploadPageImage: (
        organizationId: string,
        pageId: string,
        file: File
      ): Promise<PageImageUpload> =>
        forwardMultipartUpload<PageImageUpload>({
          url: `${serverApiUrl(
            platform,
            'access'
          )}/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/images?organizationId=${encodeURIComponent(organizationId)}`,
          fieldName: 'image',
          file,
          fallbackFilename: 'page-image',
          sessionCookie,
          failureMessage: 'Page image upload failed',
        }),

      /**
       * Upload the course's SIGNATURE image — the third still-image slot, and the
       * one `guide.letter` needs to render what its name describes
       * (Codex-wqxv4 option A, contract A32).
       *
       * Third sibling of `uploadJourneyCover` and `uploadJourneyHeroImage`, kept
       * separate for the same reasons: the three write different columns, land
       * under different R2 prefixes, and the worker declares a different
       * multipart field for the cover than for these two.
       *
       * `fieldName: 'image'` MUST match the worker's `files` key, and
       * `fallbackFilename` MUST be present — a plain re-forward of a `File` from
       * web to worker LOSES the filename in workerd and the worker 400s, which
       * is a production-only failure.
       */
      uploadJourneySignatureImage: (
        organizationId: string,
        pageId: string,
        file: File
      ): Promise<{ signatureImageUrl: string }> =>
        forwardMultipartUpload<{ signatureImageUrl: string }>({
          url: `${serverApiUrl(
            platform,
            'access'
          )}/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/signature-image?organizationId=${encodeURIComponent(
            organizationId
          )}`,
          fieldName: 'image',
          file,
          fallbackFilename: 'signature',
          sessionCookie,
          failureMessage: 'Signature upload failed',
        }),

      /**
       * Clear the course's signature. The guide then signs off with the typeset
       * name: the upload is the signature's only source (Codex-61zsk.47).
       */
      deleteJourneySignatureImage: (organizationId: string, pageId: string) =>
        request<void>(
          'access',
          `/api/journeys/studio/journeys/${encodeURIComponent(
            pageId
          )}/signature-image?organizationId=${encodeURIComponent(
            organizationId
          )}`,
          { method: 'DELETE' }
        ),
    },

    /**
     * The portal maker (content-api, `routes/portal-maker.ts`). `space` only
     * says which space is meant: the worker asks the session who may.
     */
    portals: {
      list: (space: string, page: number) =>
        request<PaginatedListResponse<PortalRow>>(
          'access',
          portalsPath(space, '', { page: String(page) })
        ),
      earnings: (space: string, period: PortalPeriod) =>
        request<PortalEarnings[]>(
          'access',
          portalsPath(space, '/earnings', { period })
        ),
      pieces: (space: string, query: Record<string, string>) =>
        request<PaginatedListResponse<PortalPiece>>(
          'access',
          portalsPath(space, '/pieces', query)
        ),
      make: (space: string, from: { title: string } | { doc: PortalDoc }) =>
        request<PortalMade>('access', portalsPath(space), {
          method: 'POST',
          body: JSON.stringify(from),
        }),
      open: (space: string, id: string) =>
        request<StoredPortal>('access', portalsPath(space, `/${id}`)),
      saveDraft: (
        space: string,
        id: string,
        draft: { rev: number; doc: PortalDoc; changes: number }
      ) =>
        request<PortalDraftSaved>(
          'access',
          portalsPath(space, `/${id}/draft`),
          {
            method: 'PUT',
            body: JSON.stringify(draft),
          }
        ),
      discardDraft: (space: string, id: string, rev: number) =>
        request<StoredPortal>(
          'access',
          portalsPath(space, `/${id}/draft`, { rev: String(rev) }),
          { method: 'DELETE' }
        ),
      /** ecom-api's: it will set prices, and content-api never may. */
      publish: (
        space: string,
        id: string,
        asked: { rev: number; liveRev: string }
      ) =>
        request<PortalWentLive>(
          'ecom',
          `/studio/portals/${id}/publish?${new URLSearchParams({ organizationId: space })}`,
          { method: 'POST', body: JSON.stringify(asked) }
        ),
      sell: (space: string, id: string, on: boolean) =>
        request<PortalSale>('access', portalsPath(space, `/${id}/sale`), {
          method: 'PUT',
          body: JSON.stringify({ on }),
        }),
      showOnFront: (space: string, id: string, on: boolean) =>
        request<PortalOnFront>('access', portalsPath(space, `/${id}/front`), {
          method: 'PUT',
          body: JSON.stringify({ on }),
        }),
      remove: (space: string, id: string) =>
        request<null>('access', portalsPath(space, `/${id}`), {
          method: 'DELETE',
        }),
      changeAddress: (space: string, id: string, slug: string) =>
        request<{ slug: string }>(
          'access',
          portalsPath(space, `/${id}/address`),
          { method: 'PUT', body: JSON.stringify({ slug }) }
        ),
      people: (space: string, id: string, period: PortalPeriod) =>
        request<PortalPeople>(
          'access',
          portalsPath(space, `/${id}/people`, { period })
        ),
      keepPicture: (
        space: string,
        id: string,
        picture: { for: string; stageId?: string },
        file: File
      ) =>
        forwardMultipartUpload<PortalPictureKept>({
          url: `${serverApiUrl(platform, 'access')}${portalsPath(space, `/${id}/pictures`, { for: picture.for, ...(picture.stageId && { stageId: picture.stageId }) })}`,
          fieldName: 'picture',
          file,
          fallbackFilename: 'picture',
          sessionCookie,
          failureMessage: 'The picture could not be kept',
        }),
      keepDrawings: (
        space: string,
        id: string,
        {
          paper,
          dark,
          ...of
        }: { key: string; inks: string } & Record<'paper' | 'dark', File>
      ) =>
        forwardMultipartParts<{ drawn: string }>({
          url: `${serverApiUrl(platform, 'access')}${portalsPath(space, `/${id}/drawings`, of)}`,
          parts: [
            { fieldName: 'paper', file: paper, fallbackFilename: 'paper.webp' },
            { fieldName: 'dark', file: dark, fallbackFilename: 'dark.webp' },
          ],
          sessionCookie,
          failureMessage: 'The drawings could not be kept',
        }),
    },

    /**
     * Organization endpoints
     */
    org: {
      /**
       * Create a new organization
       */
      create: (data: { name: string; slug: string; description?: string }) =>
        request<OrganizationData>('org', '/api/organizations', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Update organization identity fields (hero title + subheading).
       *
       * Wires the existing PATCH /api/organizations/:id endpoint
       * (requireOrgManagement). `slug` is intentionally NOT exposed here —
       * changing it swaps the org's subdomain (and triggers a dev-domain
       * rename), which must never happen from a hero-text edit form.
       */
      update: (
        id: string,
        data: { name?: string; description?: string | null }
      ) =>
        request<OrganizationData>('org', `/api/organizations/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(data),
        }),

      /**
       * Check if an organization slug is available
       */
      checkSlug: (slug: string) =>
        request<CheckSlugResponse>(
          'org',
          `/api/organizations/check-slug/${encodeURIComponent(slug)}`
        ),

      /**
       * Get organization by slug
       */
      getBySlug: (slug: string) =>
        request<OrganizationData>(
          'org',
          `/api/organizations/slug/${encodeURIComponent(slug)}`
        ),

      /**
       * Get organization settings
       */
      getSettings: (id: string) =>
        request<AllSettingsResponse>(
          'org',
          `/api/organizations/${id}/settings`
        ),

      /**
       * Update organization settings
       * Note: This maps to a hypothetical PATCH endpoint or requires individual PUTs.
       * Typing as generic object/unknown for now to match flexibility,
       * but ideally should be specific endpoints.
       */
      updateSettings: (id: string, data: unknown) =>
        request<unknown>('org', `/api/organizations/${id}/settings`, {
          method: 'PATCH',
          body: JSON.stringify(data),
        }),

      /**
       * Update branding settings (primary color)
       */
      updateBranding: (id: string, data: UpdateBrandingInput) =>
        request<BrandingSettingsResponse>(
          'org',
          `/api/organizations/${id}/settings/branding`,
          {
            method: 'PUT',
            body: JSON.stringify(data),
          }
        ),

      /**
       * Upload organization logo (multipart - uses raw fetch for FormData, then unwraps procedure envelope)
       */
      uploadLogo: (id: string, file: File): Promise<BrandingSettingsResponse> =>
        forwardMultipartUpload<BrandingSettingsResponse>({
          url: `${serverApiUrl(platform, 'org')}/api/organizations/${id}/settings/branding/logo`,
          fieldName: 'logo',
          file,
          fallbackFilename: 'logo',
          sessionCookie,
          failureMessage: 'Logo upload failed',
        }),

      /**
       * Delete organization logo
       */
      deleteLogo: (id: string) =>
        request<BrandingSettingsResponse>(
          'org',
          `/api/organizations/${id}/settings/branding/logo`,
          {
            method: 'DELETE',
          }
        ),

      /**
       * Upload (or replace) the Front's own picture (Codex-4mxee.12.3):
       * raster only, stored at four widths and a share size by the worker.
       */
      uploadFrontPicture: (
        id: string,
        file: File
      ): Promise<BrandingSettingsResponse> =>
        forwardMultipartUpload<BrandingSettingsResponse>({
          url: `${serverApiUrl(platform, 'org')}/api/organizations/${id}/settings/branding/front-picture`,
          fieldName: 'picture',
          file,
          fallbackFilename: 'picture',
          sessionCookie,
          failureMessage: 'Picture upload failed',
        }),

      /**
       * The world's poster the studio baked (Codex-4mxee.12.3): its two
       * shapes and its share picture, under the colours it was drawn in.
       */
      uploadFrontPoster: (
        id: string,
        colours: string,
        files: { wide: File; tall: File; share: File }
      ): Promise<BrandingSettingsResponse> =>
        forwardMultipartParts<BrandingSettingsResponse>({
          url: `${serverApiUrl(platform, 'org')}/api/organizations/${id}/settings/branding/front-poster?colours=${encodeURIComponent(colours)}`,
          parts: (['wide', 'tall', 'share'] as const).map((field) => ({
            fieldName: field,
            file: files[field],
            fallbackFilename: `${field}.webp`,
          })),
          sessionCookie,
          failureMessage: 'Poster upload failed',
        }),

      /** Take the Front's own picture away. */
      deleteFrontPicture: (id: string) =>
        request<BrandingSettingsResponse>(
          'org',
          `/api/organizations/${id}/settings/branding/front-picture`,
          { method: 'DELETE' }
        ),

      /**
       * Link a media item as the org's intro video
       */
      linkIntroVideo: (id: string, mediaItemId: string) =>
        request<BrandingSettingsResponse>(
          'org',
          `/api/organizations/${id}/settings/branding/intro-video`,
          {
            method: 'POST',
            body: JSON.stringify({ mediaItemId }),
          }
        ),

      /**
       * The org's intro film as the brand studio shows it (Codex-376dl): the
       * pick and which version visitors get. Null when none is picked.
       */
      getIntroFilm: (id: string) =>
        request<StudioIntroFilm | null>(
          'org',
          `/api/organizations/${id}/settings/branding/intro-video`
        ),

      /**
       * Take the intro film off the landing page; the media item is kept
       */
      unlinkIntroVideo: (id: string) =>
        request<BrandingSettingsResponse>(
          'org',
          `/api/organizations/${id}/settings/branding/intro-video`,
          {
            method: 'DELETE',
          }
        ),

      /**
       * Get current user's organizations
       */
      getMyOrganizations: () =>
        request<OrganizationWithRole[]>(
          'org',
          '/api/organizations/my-organizations'
        ),

      /**
       * Get public branding by slug (no auth required)
       *
       * Returns minimal branding fields: { logoUrl, primaryColorHex }
       */
      getPublicBranding: (slug: string) =>
        request<PublicBrandingResponse>(
          'org',
          `/api/organizations/public/${encodeURIComponent(slug)}`
        ),

      /**
       * Get public org info by slug (no auth required)
       *
       * Returns org identity + branding for the org layout.
       * Works across subdomains without session cookies.
       *
       * Not read, or only a part of it: the last good answer this isolate
       * has, marked `partial` (`last-good-org`).
       */
      getPublicInfo: (slug: string) =>
        orLastGoodOrg(slug, () =>
          request<OrganizationData>(
            'org',
            `/api/organizations/public/${encodeURIComponent(slug)}/info`
          )
        ),

      /**
       * Get public creators for an organization (no auth required)
       *
       * Returns paginated public creator profiles for display on org pages.
       * Only active members with owner/admin/creator roles are included.
       *
       * @param slug - Organization slug
       * @param params - Optional URL search params (page, limit)
       * @returns Paginated list of public creator profiles
       */
      getPublicCreators: (slug: string, params?: URLSearchParams) =>
        request<
          PaginatedListResponse<{
            id: string;
            name: string;
            username: string | null;
            avatarUrl: string | null;
            bio: string | null;
            socialLinks: {
              website?: string;
              twitter?: string;
              youtube?: string;
              instagram?: string;
            } | null;
            role: string;
            joinedAt: string;
            contentCount: number;
            recentContent: {
              title: string;
              slug: string;
              thumbnailUrl: string | null;
              contentType: string;
            }[];
            organizations: {
              name: string;
              slug: string;
              logoUrl: string | null;
            }[];
          }>
        >(
          'org',
          `/api/organizations/public/${encodeURIComponent(slug)}/creators${params ? `?${params}` : ''}`
        ),

      /**
       * Get public aggregate statistics for an organization.
       * Returns content counts by type, total duration, creator count, and views.
       */
      getPublicStats: (slug: string) =>
        request<OrganizationPublicStatsResponse>(
          'org',
          `/api/organizations/public/${encodeURIComponent(slug)}/stats`
        ),

      /** The questions a space wrote for under its plans: none when it wrote none. */
      getPublicPricingQuestions: (slug: string) =>
        request<{ questions: import('@codex/validation').PricingFaqItem[] }>(
          'org',
          `/api/organizations/public/${encodeURIComponent(slug)}/pricing-questions`
        ),

      /**
       * Get current user's membership in an organization
       *
       * Returns the authenticated user's role and status within the org.
       * Used for access control and role-based UI rendering.
       *
       * @param id - Organization UUID
       * @param options.fresh - Read the membership from the database, never
       *   organization-api's cached copy (Codex-4mxee.10.18 step 12): for a
       *   read that must see a write a moment old (the studio guard's retry,
       *   membership-retry.ts)
       * @returns Membership data with role, status, joinedAt, and the caller's
       *   open ownership offer for this org (`pendingOwnershipOffer`, null when
       *   none — Codex-2hxff.2)
       *
       * @example
       * ```typescript
       * const membership = await api.org.getMyMembership(orgId);
       * if (membership?.role === 'admin') {
       *   // Show admin controls
       * }
       * ```
       */
      getMyMembership: (id: string, options?: { fresh?: boolean }) =>
        request<MyMembershipWithOwnership>(
          'org',
          `/api/organizations/${id}/members/my-membership${options?.fresh ? '?fresh=true' : ''}`
        ),

      /**
       * Update contact settings (platform name, support email, social URLs, etc.)
       */
      updateContactSettings: (id: string, data: UpdateContactInput) =>
        request<ContactSettingsResponse>(
          'org',
          `/api/organizations/${id}/settings/contact`,
          {
            method: 'PUT',
            body: JSON.stringify(data),
          }
        ),

      /**
       * Update feature settings (subscriptions, purchases, signups)
       */
      updateFeatures: (id: string, data: UpdateFeaturesInput) =>
        request<FeatureSettingsResponse>(
          'org',
          `/api/organizations/${id}/settings/features`,
          {
            method: 'PUT',
            body: JSON.stringify(data),
          }
        ),

      /**
       * Get organization members
       *
       * @param id - Organization UUID
       * @param params - Optional pagination/filter params
       * @returns Paginated list of members
       */
      getMembers: (id: string, params?: URLSearchParams) =>
        request<PaginatedListResponse<OrgMemberItem>>(
          'org',
          `/api/organizations/${id}/members${params ? `?${params}` : ''}`
        ),

      /**
       * Invite a member to the organization
       *
       * @param id - Organization UUID
       * @param data - Email and role
       */
      inviteMember: (id: string, data: { email: string; role: string }) =>
        request<unknown>('org', `/api/organizations/${id}/members/invite`, {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Update a member's role
       *
       * @param id - Organization UUID
       * @param userId - Member's user ID
       * @param data - New role
       */
      updateMemberRole: (id: string, userId: string, data: { role: string }) =>
        request<unknown>('org', `/api/organizations/${id}/members/${userId}`, {
          method: 'PATCH',
          body: JSON.stringify(data),
        }),

      /**
       * Remove a member from the organization
       *
       * @param id - Organization UUID
       * @param userId - Member's user ID
       */
      removeMember: (id: string, userId: string) =>
        request<void>('org', `/api/organizations/${id}/members/${userId}`, {
          method: 'DELETE',
        }),

      /**
       * What removing a member would unwind, as counts (Codex-2hxff.64).
       * Owner/admin only, like the removal itself. Not cached by the worker.
       *
       * @param id - Organization UUID
       * @param userId - Member's user ID
       */
      getDeparturePreview: (id: string, userId: string) =>
        request<DeparturePreview>(
          'org',
          `/api/organizations/${id}/members/${userId}/departure-preview`
        ),

      /**
       * Follow an organization (idempotent)
       */
      follow: (id: string) =>
        request<null>('org', `/api/organizations/${id}/followers`, {
          method: 'POST',
        }),

      /**
       * Unfollow an organization (idempotent)
       */
      unfollow: (id: string) =>
        request<null>('org', `/api/organizations/${id}/followers`, {
          method: 'DELETE',
        }),

      /**
       * Check if authenticated user is following an organization
       */
      isFollowing: (id: string) =>
        request<{ following: boolean }>(
          'org',
          `/api/organizations/${id}/followers/me`
        ),

      /**
       * Get follower count for an organization (public)
       */
      getFollowerCount: (id: string) =>
        request<{ count: number }>(
          'org',
          `/api/organizations/${id}/followers/count`
        ),
    },

    /**
     * Organisation ownership transfer (organization-api, Codex-2hxff.2).
     *
     * One owner per organisation; the owner offers ownership to an active
     * admin or creator, who accepts or declines. Role rules live in the
     * service, so every route returns 403/409/422 codes the UI maps to copy.
     *
     * The withdraw / accept / decline routes declare NO `input.body`, so they
     * are sent with no body at all — a body on a route that declares none is
     * never read, and `procedure()` treats a declared body as mandatory.
     */
    ownership: {
      /** The ownership card's view; fields are omitted per viewer. */
      get: (orgId: string) =>
        request<OwnershipView>('org', `/api/organizations/${orgId}/ownership`),

      /** Owner only. `confirmName` must equal the org name (trimmed, any case). */
      offer: (
        orgId: string,
        data: { recipientUserId: string; confirmName: string }
      ) =>
        request<OwnershipOffer>(
          'org',
          `/api/organizations/${orgId}/ownership/offers`,
          { method: 'POST', body: JSON.stringify(data) }
        ),

      /** Owner only. */
      withdraw: (orgId: string, offerId: string) =>
        request<OwnershipOffer>(
          'org',
          `/api/organizations/${orgId}/ownership/offers/${offerId}/withdraw`,
          { method: 'POST' }
        ),

      /** The offer's recipient only. The caller becomes the owner. */
      accept: (orgId: string, offerId: string) =>
        request<OwnershipAccepted>(
          'org',
          `/api/organizations/${orgId}/ownership/offers/${offerId}/accept`,
          { method: 'POST' }
        ),

      /** The offer's recipient only. */
      decline: (orgId: string, offerId: string) =>
        request<OwnershipOffer>(
          'org',
          `/api/organizations/${orgId}/ownership/offers/${offerId}/decline`,
          { method: 'POST' }
        ),
    },

    /**
     * E-commerce / checkout endpoints
     */
    checkout: {
      /**
       * Create Stripe checkout session
       */
      create: (data: CreateCheckoutInput) =>
        request<CheckoutResponse>('ecom', '/checkout/create', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      createPortalSession: (data: CreatePortalSessionInput) =>
        request<{ url: string }>('ecom', '/checkout/portal-session', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Create a Stripe Checkout session for a ONE-OFF course purchase
       * (SPEC §7 path 1 — `POST /checkout/course`, auth required).
       *
       * The price, org and payout recipient are all resolved SERVER-SIDE from
       * the course row — the client supplies only the id and its redirect URLs,
       * so a tampered client can never influence what is charged.
       */
      course: (data: {
        courseId: string;
        successUrl: string;
        cancelUrl: string;
      }) =>
        request<CheckoutResponse>('ecom', '/checkout/course', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Create a Stripe Checkout session for a COURSE-SPECIFIC subscription
       * (SPEC §7 path 3 — `POST /checkout/course-subscription`, auth required).
       * The plan + Stripe Price are resolved server-side from the courseId.
       *
       * `billingInterval` is `'month' | 'year'` — the route validates against
       * `billingIntervalEnum`, so the plan-row vocabulary (`priceMonthly` /
       * `priceAnnual`, and `OfferPath.billingInterval`) must be MAPPED here, not
       * forwarded. This was typed `'monthly' | 'annual'` when the method was
       * added with no callers; its first real call would have been a 400.
       */
      courseSubscription: (data: {
        courseId: string;
        billingInterval: 'month' | 'year';
        successUrl: string;
        cancelUrl: string;
      }) =>
        request<CheckoutResponse>('ecom', '/checkout/course-subscription', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Verify Stripe checkout session status
       *
       * Called on the checkout success page to confirm payment.
       * Returns session status, purchase record, and content details (or
       * the course, for a course purchase), and `duplicatePayment` for a
       * second payment that is being refunded.
       *
       * @param sessionId - Stripe checkout session ID (cs_xxx)
       */
      verify: (sessionId: string) =>
        request<CheckoutSessionVerifyResult>(
          'ecom',
          `/checkout/verify?session_id=${encodeURIComponent(sessionId)}`
        ),

      /**
       * Record the purchase a paid Checkout session stands for, on arrival
       * (`POST /checkout/complete`; Codex-2hxff.22, "Unlock on arrival").
       * It runs the webhook's own completion, so whichever comes second finds
       * it done. Answers as `verify` does, read after.
       *
       * @param sessionId - Stripe checkout session ID (cs_xxx)
       */
      complete: (sessionId: string) =>
        request<CheckoutSessionVerifyResult>('ecom', '/checkout/complete', {
          method: 'POST',
          body: JSON.stringify({ sessionId }),
        }),

      /**
       * Verify a course-plan Checkout session
       * (`GET /checkout/course-subscription/verify`). The journey success
       * page reads `subscription` once our row exists, and its `duplicateOf`
       * for a second subscription that is being refunded.
       */
      verifyCourseSubscription: (sessionId: string) =>
        request<CourseSubscriptionCheckoutVerifyResult>(
          'ecom',
          `/checkout/course-subscription/verify?session_id=${encodeURIComponent(sessionId)}`
        ),
    },

    /**
     * Course monetization reads (ecom-api `/courses`).
     */
    courses: {
      /**
       * The AUTHORITATIVE offer for a course — every acquisition path that is
       * actually available, composed from real DB state (SPEC §7):
       * `purchase` from `courses.price_cents`, `subscription` from the active
       * `course_subscription_plans` row, `tiers` from
       * `course_tier_access ⋈ subscription_tiers`, plus `entitled` for the
       * viewer.
       *
       * This is what the journey sell page + checkout MUST read. The landing
       * page's `offer` bag and the `invite` section's authored `offers` are
       * PRESENTATION only — they may tease a path, but they can neither create
       * one nor set its price. Auth is optional: anonymous callers get the same
       * paths with `entitled: false`.
       */
      offer: (courseId: string) =>
        request<CourseOffer>(
          'ecom',
          `/courses/${encodeURIComponent(courseId)}/offer`
        ),

      // ── Studio monetisation WRITES (Codex-2pryk.2.4.1 routes) ─────────────
      //
      // The three mutations that make `offer` above return more than
      // `paths: ['purchase']`. They live on ecom-api (not content-api, where the
      // sibling journey-studio writes are) because plan creation calls Stripe and
      // only ecom-api is given `STRIPE_SECRET_KEY` in production.
      //
      // Each is org-guarded by `requireOrgManagement` on `?organizationId=`, and
      // each service method re-resolves the course by `(id, organizationId)` — so
      // `courseId` may safely come from the builder's loaded draft: the worst a
      // tampered value can do is address another course in an org the caller
      // already manages (no escalation), and a foreign course 404s.

      /**
       * Create or re-price the course's subscription plan (GBP pence). Idempotent
       * — a save button must survive a double press, so the first call creates the
       * Stripe Product + monthly/annual Prices and later calls re-price the same
       * plan row (and RE-LIST it if it had been withdrawn).
       *
       * 422 `CONNECT_ACCOUNT_NOT_READY` when the org has no onboarded Connect
       * account: a course subscription pays out to the org, so it cannot be sold
       * before payouts work. Callers must render that as payout guidance, not as a
       * generic failure.
       */
      upsertSubscriptionPlan: (
        organizationId: string,
        courseId: string,
        prices: { priceMonthly: number; priceAnnual: number }
      ) =>
        request<CourseSubscriptionPlan>(
          'ecom',
          `/studio/courses/${encodeURIComponent(
            courseId
          )}/subscription-plan?organizationId=${encodeURIComponent(
            organizationId
          )}`,
          { method: 'PUT', body: JSON.stringify(prices) }
        ),

      /**
       * Withdraw the subscription as a way in. `getCourseOffer` stops offering it
       * and new checkouts are refused; EXISTING subscribers keep renewing and keep
       * their entitlement (only `isActive` flips — the row is retained because
       * their `course_subscriptions.planId` FK points at it).
       *
       * Idempotent: no live plan is a 204, not a 404.
       */
      withdrawSubscriptionPlan: (organizationId: string, courseId: string) =>
        request<null>(
          'ecom',
          `/studio/courses/${encodeURIComponent(
            courseId
          )}/subscription-plan?organizationId=${encodeURIComponent(
            organizationId
          )}`,
          { method: 'DELETE' }
        ),

      /**
       * Set the EXACT set of org tiers that unlock this course (SPEC §7, "not just
       * min-tier"). A TOTAL write: tiers absent from `tierIds` lose access and
       * `[]` clears tier access entirely — so the panel's checkbox group has one
       * unambiguous meaning and two concurrent saves cannot interleave into a set
       * neither creator chose. 403 if any tier belongs to another org.
       */
      setTierAccess: (
        organizationId: string,
        courseId: string,
        tierIds: string[]
      ) =>
        request<null>(
          'ecom',
          `/studio/courses/${encodeURIComponent(
            courseId
          )}/tier-access?organizationId=${encodeURIComponent(organizationId)}`,
          { method: 'PUT', body: JSON.stringify({ tierIds }) }
        ),

      /**
       * How the course plan's price changes are going (Codex-2hxff.86), for
       * the Offer panel's note. As `tiers.priceChanges`, scoped to the
       * organisation and the course.
       */
      planPriceChanges: (organizationId: string, courseId: string) =>
        request<PaginatedListResponse<PriceChangeProgress>>(
          'ecom',
          `/studio/courses/${encodeURIComponent(
            courseId
          )}/subscription-plan/price-changes?organizationId=${encodeURIComponent(
            organizationId
          )}`
        ),
    },

    /**
     * Analytics endpoints (Admin API)
     */

    /**
     * Get revenue stats
     * Returns { totalRevenueCents, totalPurchases, averageOrderValueCents, ... }
     */
    analytics: {
      /**
       * Get revenue statistics with optional period-over-period comparison.
       *
       * Query parameters (from AdminRevenueQueryInput):
       * - startDate: ISO date string, e.g., '2025-01-01' (optional)
       * - endDate: ISO date string, e.g., '2025-01-31' (optional)
       * - compareFrom / compareTo: ISO date strings for comparison period (both-or-neither)
       *
       * When compareFrom/compareTo are provided, `previous` is populated on the response.
       * Maximum date range is 365 days per window (enforced by backend).
       */
      getRevenue: (params?: URLSearchParams) =>
        request<RevenueStats>(
          'admin',
          `/api/admin/analytics/revenue${params ? `?${params}` : ''}`
        ),

      /**
       * Get top content ranked by revenue with optional per-row trend delta.
       *
       * Query parameters (from AdminTopContentQueryInput):
       * - limit: number of items (1-100, default: 10)
       * - startDate / endDate: ISO date strings (optional)
       * - compareFrom / compareTo: ISO date strings for trend-delta comparison (both-or-neither)
       *
       * Per-row fields include `thumbnailUrl`, `viewsInPeriod`, and `trendDelta`
       * (null when comparison not requested).
       */
      getTopContent: (params?: URLSearchParams) =>
        request<PaginatedListResponse<TopContentItem>>(
          'admin',
          `/api/admin/analytics/top-content${params ? `?${params}` : ''}`
        ),

      /**
       * Get subscriber statistics (active / new / churned) with optional
       * period-over-period comparison.
       *
       * Query parameters (from AdminSubscribersQueryInput):
       * - startDate / endDate / compareFrom / compareTo (all optional, ISO strings)
       *
       * When compareFrom/compareTo are provided, `previous` is populated on the response.
       */
      getSubscribers: (params?: URLSearchParams) =>
        request<SubscriberStats>(
          'admin',
          `/api/admin/analytics/subscribers${params ? `?${params}` : ''}`
        ),

      /**
       * Get follower statistics (total / new) with optional period-over-period
       * comparison. Note: unfollows hard-delete rows, so `totalFollowers` is an
       * approximation for historical windows.
       *
       * Query parameters (from AdminFollowersQueryInput):
       * - startDate / endDate / compareFrom / compareTo (all optional, ISO strings)
       */
      getFollowers: (params?: URLSearchParams) =>
        request<FollowerStats>(
          'admin',
          `/api/admin/analytics/followers${params ? `?${params}` : ''}`
        ),

      /**
       * Get per-content engagement metrics (views, watch time, completion %)
       * with optional per-row watch-time trend delta.
       *
       * Query parameters (from AdminContentPerformanceQueryInput):
       * - limit: number of items (1-100, default: 10)
       * - startDate / endDate / compareFrom / compareTo (all optional, ISO strings)
       *
       * LEFT-JOIN semantics — content with zero playback still appears (zeroed).
       */
      getContentPerformance: (params?: URLSearchParams) =>
        request<PaginatedListResponse<ContentPerformanceItem>>(
          'admin',
          `/api/admin/analytics/content-performance${params ? `?${params}` : ''}`
        ),

      /**
       * Get combined dashboard statistics (revenue, customers, top content).
       *
       * Query parameters (from adminDashboardStatsQuerySchema):
       * - organizationId: UUID (required)
       */
      getDashboardStats: (params?: URLSearchParams) =>
        request<DashboardStats>(
          'admin',
          `/api/admin/analytics/dashboard-stats${params ? `?${params}` : ''}`
        ),

      /**
       * Get "Revenue by creator" for Studio > Analytics (Codex-zsh2p, owner
       * decisions 2026-10-26).
       *
       * One row per creator who holds an active agreement in the
       * organisation, earned a slice in the window, or is still owed money:
       *  - `earnedCents` — their cut of the window's sales, every kind, sent
       *    or not, after refunds. The owner pool is not a creator's cut.
       *  - `subscriptionShare` / `salesShare` — an `AgreementShare`: `none`
       *    (no agreement, shown "None"), `unreadable` (shown "—") or a
       *    display percentage.
       *  - `lastPayoutAt` — ISO string or null.
       *  - `pendingPayoutCents` — owed from this organisation, not yet sent.
       *
       * An organisation with no such creator receives `items: []`.
       *
       * Query parameters (from `adminRevenueByCreatorQuerySchema`):
       * - `startDate` / `endDate` — ISO strings (optional, both-or-neither;
       *   without them, the last 30 days; max 365-day range)
       */
      getRevenueByCreator: (params?: URLSearchParams) =>
        request<PaginatedListResponse<CreatorRevenueSplitItem>>(
          'admin',
          `/api/admin/analytics/revenue-by-creator${params ? `?${params}` : ''}`
        ),
    },

    /**
     * Media endpoints (content-api worker)
     */
    media: {
      /**
       * Create a new media item (returns presigned upload info)
       *
       * @param data - Media item creation input (title, mediaType, mimeType, fileSizeBytes, r2Key)
       * @returns Created media item
       */
      create: (data: Record<string, unknown>) =>
        request<ServedMediaItem & { presignedUrl: string | null }>(
          'content',
          '/api/media',
          {
            method: 'POST',
            body: JSON.stringify(data),
          }
        ),

      /**
       * List media items with filters and pagination
       *
       * Query parameters (from MediaQueryInput, Codex-a6ofh.1.4):
       * - page: number (default: 1)
       * - limit: number (1-100, default: 24)
       * - search: title or description, ≤255 (optional; gate it, Codex-k618q)
       * - status: 'uploading' | 'uploaded' | 'transcoding' | 'ready' | 'failed',
       *   or a group: 'processing' | 'attention' | 'attachable' (MEDIA_STATUS_GROUPS) (optional)
       * - mediaType: 'video' | 'audio' (optional)
       * - usage: 'any' | 'used' | 'unused' (default: 'any')
       * - sortBy: 'createdAt' | 'uploadedAt' | 'title' | 'durationSeconds' |
       *   'fileSizeBytes' (optional)
       * - sortOrder: 'asc' | 'desc' (optional)
       *
       * Each row also carries its poster's CDN URL, or null with none: the
       * route resolves `thumbnailKey` (workers/content-api/src/routes/media.ts).
       * And `usage`, how many places use it (Codex-6sbn1), for the library
       * chip (`MediaItemWithRelations.usage`).
       */
      list: (params?: URLSearchParams) =>
        request<
          PaginatedListResponse<
            MediaItemWithRelations & { thumbnailUrl: string | null }
          >
        >('content', `/api/media${params ? `?${params}` : ''}`),

      /**
       * The whole library in four numbers (Codex-a6ofh.1.6): the library
       * header ("12 items · 6.4 GB") and its needs-attention line.
       */
      summary: () =>
        request<MediaLibrarySummary>('content', '/api/media/summary'),

      /**
       * Get a single media item by ID. It carries its poster's CDN URL, or
       * null with none, as the list rows do (the route resolves
       * `thumbnailKey`, Codex-a6ofh.1.8).
       */
      get: (id: string) =>
        request<MediaItemWithRelations & { thumbnailUrl: string | null }>(
          'content',
          `/api/media/${id}`
        ),

      /**
       * Update media item metadata
       */
      update: (id: string, data: unknown) =>
        request<ServedMediaItem>('content', `/api/media/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(data),
        }),

      /**
       * Where a media item is used (Codex-6sbn1): the list the delete dialog
       * and the library chip's popover draw, and the fingerprint the delete
       * sends back. Never cached: it is the delete's guard.
       */
      usage: (id: string) =>
        request<MediaUsage>('content', `/api/media/${id}/usage`),

      /**
       * The owner's own media, signed to play for 15 minutes (Codex-a6ofh.1.5):
       * the media drawer's preview. Never cached; a 422 means not ready yet.
       */
      preview: (id: string) =>
        request<MediaPreviewResponse>('content', `/api/media/${id}/preview`),

      /**
       * Soft delete a media item. `usage` is the fingerprint of the uses the
       * dialog showed; the worker refuses with 409 `MEDIA_IN_USE` when
       * something published uses the item, or `MEDIA_USAGE_CHANGED` when the
       * uses differ from what the fingerprint described.
       */
      delete: (id: string, usage?: string) =>
        request<void>(
          'content',
          `/api/media/${id}${usage ? `?usage=${encodeURIComponent(usage)}` : ''}`,
          { method: 'DELETE' }
        ),

      /**
       * A one-minute ticket for the studio's live status socket, and the URL
       * to open it on (media-api's own public origin). Single-use: every
       * connect needs a fresh one.
       */
      statusTicket: () =>
        request<MediaStatusTicket>('media', '/api/media-status/ticket', {
          method: 'POST',
        }),

      /**
       * The creator's Try again: claims the item for one more attempt. The
       * RunPod call runs after the reply; the live channel reports how it went.
       */
      retryTranscoding: (id: string) =>
        request<{ message: string; mediaId: string }>(
          'media',
          `/api/transcoding/retry/${id}`,
          { method: 'POST' }
        ),

      /**
       * Mark upload as complete and trigger transcoding
       */
      /**
       * `durationSeconds` is the CLIENT's own `loadedmetadata` measurement of
       * the file it just uploaded. It is sent so the runtime badge exists
       * immediately instead of only after RunPod calls back; the worker stores
       * it only when it has none, so the transcoded figure still wins.
       *
       * The body is always sent, even when the measurement failed, so the
       * route has one shape to parse rather than two.
       */
      uploadComplete: (id: string, durationSeconds?: number | null) =>
        request<{ success: boolean; status: string }>(
          'content',
          `/api/media/${id}/upload-complete`,
          {
            method: 'POST',
            body: JSON.stringify(durationSeconds ? { durationSeconds } : {}),
            headers: { 'Content-Type': 'application/json' },
          }
        ),

      /**
       * Upload a media file to R2 via the content-api worker.
       * Fallback for local dev when presigned URLs are unavailable.
       */
      upload: (id: string, file: File): Promise<{ success: boolean }> => {
        const url = `${serverApiUrl(platform, 'content')}/api/media/${id}/upload`;
        return fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': file.type,
            'X-Filename': encodeURIComponent(file.name),
            ...(sessionCookie
              ? {
                  Cookie: `${COOKIES.SESSION_NAME}=${sessionCookie}; better-auth.session_token=${sessionCookie}`,
                }
              : {}),
          },
          body: file,
        }).then(async (res) => {
          if (!res.ok) throw new ApiError(res.status, 'Upload failed');
          return res.json() as Promise<{ success: boolean }>;
        });
      },
    },

    /**
     * Admin endpoints
     */
    admin: {
      /**
       * Get customers list
       * Returns PaginatedListResponse with customer items
       *
       * Query parameters (standard pagination):
       * - page: number (default: 1)
       * - limit: number (1-100, default: 20)
       *
       * @example
       * ```typescript
       * const params = new URLSearchParams();
       * params.set('page', '2');
       * params.set('limit', '50');
       * const customers = await api.admin.getCustomers(params);
       * ```
       *
       * @see {@link AdminCustomerListQueryInput}
       */
      listContent: (params?: URLSearchParams) =>
        request<
          PaginatedListResponse<{ id: string; title: string; status: string }>
        >('admin', `/api/admin/content${params ? `?${params}` : ''}`),

      getCustomers: (params?: URLSearchParams) =>
        request<PaginatedListResponse<CustomerListItem>>(
          'admin',
          `/api/admin/customers${params ? `?${params}` : ''}`
        ),

      /**
       * Get activity feed
       * Returns { items: [...], pagination: {...} }
       *
       * Query parameters (from AdminActivityQueryInput):
       * - page: number (default: 1)
       * - limit: number (1-100, default: 20)
       * - type: 'purchase' | 'content_published' | 'member_joined' (optional)
       *
       * @example
       * ```typescript
       * const params = new URLSearchParams();
       * params.set('type', 'purchase');
       * params.set('limit', '10');
       * const activity = await api.admin.getActivity(params);
       * ```
       *
       * @see {@link AdminActivityQueryInput}
       */
      getActivity: (params?: URLSearchParams) =>
        request<ActivityFeedResponse>(
          'admin',
          `/api/admin/activity${params ? `?${params}` : ''}`
        ),

      /**
       * Get customer details with purchase history
       *
       * @param customerId - Customer's user UUID
       * @returns Customer profile with aggregated stats and purchase history
       */
      getCustomerDetail: (customerId: string, params?: URLSearchParams) =>
        request<CustomerDetails>(
          'admin',
          `/api/admin/customers/${customerId}${params ? `?${params}` : ''}`
        ),

      /**
       * Grant complimentary content access to a customer
       *
       * Used for refunds, promotions, and support.
       * Writes a `grant` entitlement (not a purchase), so revenue analytics stay
       * accurate. Content a grant cannot open is refused with a 422.
       *
       * @param customerId - Customer's user UUID
       * @param contentId - Content UUID to grant access to
       * @returns Success indicator
       */
      grantContentAccess: (
        customerId: string,
        contentId: string,
        params?: URLSearchParams
      ) =>
        request<{ success: boolean }>(
          'admin',
          `/api/admin/customers/${customerId}/grant-access/${contentId}${params ? `?${params}` : ''}`,
          { method: 'POST' }
        ),

      /**
       * List this organisation's support grants for one customer, newest
       * first, live and revoked both (Codex-2hxff.21). Backs the "Access
       * grants" section of the Studio customer drawer.
       *
       * @param customerId - Customer's user UUID
       * @param organizationId - The studio's organisation (resolves the policy)
       */
      listCustomerGrants: (
        customerId: string,
        organizationId: string,
        { page, limit }: { page: number; limit: number }
      ) =>
        request<PaginatedListResponse<CustomerGrant>>(
          'admin',
          withOrg(
            `/api/admin/customers/${customerId}/grants`,
            organizationId,
            new URLSearchParams({ page: String(page), limit: String(limit) })
          )
        ),

      /**
       * Revoke one support grant (Codex-2hxff.21). 204 with no body, so it
       * resolves to `null`; revoking an already revoked grant is the same 204.
       * A purchase entitlement or another organisation's grant is a 404.
       *
       * @param customerId - Customer's user UUID
       * @param entitlementId - The grant's id, from `listCustomerGrants`
       * @param organizationId - The studio's organisation (resolves the policy)
       */
      revokeCustomerGrant: (
        customerId: string,
        entitlementId: string,
        organizationId: string
      ) =>
        request<null>(
          'admin',
          withOrg(
            `/api/admin/customers/${customerId}/grants/${entitlementId}`,
            organizationId
          ),
          { method: 'DELETE' }
        ),
    },

    /**
     * Support refunds (admin-api, `platform_owner` only; Codex-2hxff.28).
     * The /admin pages: find a charge, refund it, settle the queue. Nothing
     * here is cached on either side: every number moves with a refund, a
     * webhook or a payout run. Amounts are pence; the currency is GBP.
     */
    support: {
      /**
       * Charges found by an exact key: an email, a purchase or subscription
       * id, or a Stripe `sub_`, `pi_`, `ch_` or `py_` id. `lookup` travels in
       * the query string; `request()` logs the path without it.
       */
      searchCharges: ({ lookup, page, limit }: SupportChargeSearchQuery) =>
        request<PaginatedListResponse<ChargeSummary>>(
          'admin',
          `/api/admin/support/charges?${new URLSearchParams({
            lookup,
            page: String(page),
            limit: String(limit),
          })}`
        ),

      /** The charge, its split and history, its refunds and chargebacks: one answer. */
      getCharge: (chargeId: string) =>
        request<ChargeDetail>(
          'admin',
          `/api/admin/support/charges/${encodeURIComponent(chargeId)}`
        ),

      /** What refunding `amountCents` would take from each slice. Writes nothing. */
      previewRefund: (chargeId: string, amountCents: number) =>
        request<RefundPreview>(
          'admin',
          `/api/admin/support/charges/${encodeURIComponent(chargeId)}/refund-preview?${new URLSearchParams(
            { amountCents: String(amountCents) }
          )}`
        ),

      /**
       * Refund the charge. A repeat of the same decision answers
       * `replayed: true` and makes no second refund.
       */
      issueRefund: (chargeId: string, body: SupportIssueRefundInput) =>
        request<SupportRefundResult>(
          'admin',
          `/api/admin/support/charges/${encodeURIComponent(chargeId)}/refunds`,
          { method: 'POST', body: JSON.stringify(body) }
        ),

      /**
       * Mark what a lost chargeback left owed on a blocked payment as paid
       * another way (owner D61). A repeat answers `alreadyMarked: true`.
       */
      markPaidAnotherWay: (
        chargeId: string,
        body: SupportPaidAnotherWayInput
      ) =>
        request<PaidAnotherWayResult>(
          'admin',
          `/api/admin/support/charges/${encodeURIComponent(chargeId)}/paid-another-way`,
          { method: 'POST', body: JSON.stringify(body) }
        ),

      /** The queue's three counts, for the nav badge. */
      getQueueCounts: () =>
        request<SupportQueueCounts>('admin', '/api/admin/support/queue/counts'),

      /** Failed refunds waiting for a person, oldest first. */
      listFailedRefunds: ({ page, limit }: SupportQueueQuery) =>
        request<PaginatedListResponse<FailedRefundItem>>(
          'admin',
          `/api/admin/support/queue/failed-refunds?${new URLSearchParams({
            page: String(page),
            limit: String(limit),
          })}`
        ),

      /**
       * Creator debts, one row per person, oldest first: what Stripe holds
       * as a negative balance, and any debt Stripe refused.
       */
      listCreatorDebts: ({ page, limit }: SupportQueueQuery) =>
        request<PaginatedListResponse<CreatorDebtPerson>>(
          'admin',
          `/api/admin/support/queue/creator-debts?${new URLSearchParams({
            page: String(page),
            limit: String(limit),
          })}`
        ),

      /** Settle a failed refund (`refundId` is our row's uuid, not Stripe's `re_`). */
      resolveFailedRefund: (
        refundId: string,
        body: SupportResolveFailedRefundInput
      ) =>
        request<ResolvedFailedRefund>(
          'admin',
          `/api/admin/support/refunds/${encodeURIComponent(refundId)}/resolve`,
          { method: 'POST', body: JSON.stringify(body) }
        ),

      /** Settle a creator debt. `dispute_won` is never accepted. */
      resolveCreatorDebt: (
        reviewId: string,
        body: SupportResolveCreatorDebtInput
      ) =>
        request<ResolvedCreatorDebt>(
          'admin',
          `/api/admin/support/creator-debts/${encodeURIComponent(reviewId)}/resolve`,
          { method: 'POST', body: JSON.stringify(body) }
        ),

      /** Money owed back to payees after a late take-back, oldest first. */
      listOwedToCreators: ({ page, limit }: SupportQueueQuery) =>
        request<PaginatedListResponse<OwedToCreatorItem>>(
          'admin',
          `/api/admin/support/queue/owed-to-creators?${new URLSearchParams({
            page: String(page),
            limit: String(limit),
          })}`
        ),

      /** Re-pay it, count it against its own open debt, or mark it not owed. */
      resolveOwedToCreator: (
        creditId: string,
        body: SupportResolveCreditInput
      ) =>
        request<ResolvedOwedToCreator>(
          'admin',
          `/api/admin/support/owed-to-creators/${encodeURIComponent(creditId)}/resolve`,
          { method: 'POST', body: JSON.stringify(body) }
        ),

      /** "Check Stripe again": asks Stripe once. The route takes no body. */
      checkOwedToCreator: (creditId: string) =>
        request<CheckedOwedToCreator>(
          'admin',
          `/api/admin/support/owed-to-creators/${encodeURIComponent(creditId)}/check`,
          { method: 'POST' }
        ),

      /**
       * Fee rises that haven't started, oldest first, with how many are told
       * (Codex-2hxff.33). Each stays until its date.
       */
      listFeeChanges: ({ page, limit }: SupportQueueQuery) =>
        request<PaginatedListResponse<FeeChangeCard>>(
          'admin',
          `/api/admin/support/queue/fee-changes?${new URLSearchParams({
            page: String(page),
            limit: String(limit),
          })}`
        ),

      /** The people a fee rise is waiting for: their email failed or may not have gone. */
      listFeeNotices: ({ page, limit }: SupportQueueQuery) =>
        request<PaginatedListResponse<FeeNoticeItem>>(
          'admin',
          `/api/admin/support/queue/fee-notices?${new URLSearchParams({
            page: String(page),
            limit: String(limit),
          })}`
        ),

      /** Support told them another way (a note is required); may date the rise. */
      markToldAnotherWay: (
        noticeId: string,
        body: SupportToldAnotherWayInput
      ) =>
        request<ToldAnotherWayResult>(
          'admin',
          `/api/admin/support/fee-notices/${encodeURIComponent(noticeId)}/told-another-way`,
          { method: 'POST', body: JSON.stringify(body) }
        ),

      /**
       * Subscribers held from a new price, and those Retry queued, oldest
       * first (Codex-2hxff.85, .86).
       */
      listHeldPriceMoves: ({ page, limit }: SupportQueueQuery) =>
        request<PaginatedListResponse<HeldPriceMove>>(
          'admin',
          `/api/admin/support/queue/price-moves?${new URLSearchParams({
            page: String(page),
            limit: String(limit),
          })}`
        ),

      /** Price changes the run stopped: every first email was refused. */
      listStoppedPriceChanges: ({ page, limit }: SupportQueueQuery) =>
        request<PaginatedListResponse<StoppedPriceChange>>(
          'admin',
          `/api/admin/support/queue/price-changes-stopped?${new URLSearchParams(
            { page: String(page), limit: String(limit) }
          )}`
        ),

      /** Queue a held move for the next run. The route takes no body. */
      retryPriceMove: (moveId: string) =>
        request<PriceMoveRetried>(
          'admin',
          `/api/admin/support/price-moves/${encodeURIComponent(moveId)}/retry`,
          { method: 'POST' }
        ),

      /** Take a held move off the list without a retry. It moves nobody. */
      closePriceMove: (moveId: string, body: SupportClosePriceMoveInput) =>
        request<HeldPriceMove>(
          'admin',
          `/api/admin/support/price-moves/${encodeURIComponent(moveId)}/close`,
          { method: 'POST', body: JSON.stringify(body) }
        ),

      /** After the cause is fixed, the next run restarts it. No body. */
      restartPriceChange: (changeId: string) =>
        request<PriceChangeRestarted>(
          'admin',
          `/api/admin/support/price-changes/${encodeURIComponent(changeId)}/restart`,
          { method: 'POST' }
        ),
    },

    /**
     * The caller's own fee notices (ecom-api, Codex-2hxff.33): the Studio note
     * about a fee rise that hasn't started.
     */
    fees: {
      /**
       * With `organizationId`, the owner's rows for that organisation
       * (Billing, Payouts); without, the caller's creator rows everywhere
       * (Earnings).
       */
      upcoming: (organizationId?: string) =>
        request<PaginatedListResponse<UpcomingFeeChange>>(
          'ecom',
          organizationId
            ? `/fees/upcoming?${new URLSearchParams({ organizationId })}`
            : '/fees/upcoming'
        ),
    },

    /**
     * Subscription tier endpoints (organization-api worker)
     */
    tiers: {
      /**
       * List active tiers for an org (public, no auth required)
       */
      list: (orgId: string) =>
        request<SubscriptionTier[]>('org', `/api/organizations/${orgId}/tiers`),

      /**
       * Create a subscription tier. `copyAccessFromTierId` ("Include
       * everything from…", Codex-2hxff.91) copies that tier's films and courses
       * in the same server command; a replayed `submissionId` copies nothing
       * again. The response is the tier, as before: the dialog takes the
       * copied counts from {@link TierAccessSummary}.
       */
      create: (orgId: string, data: CreateTierInput) =>
        request<SubscriptionTier>('org', `/api/organizations/${orgId}/tiers`, {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Update a subscription tier
       */
      update: (orgId: string, tierId: string, data: UpdateTierInput) =>
        request<SubscriptionTier>(
          'org',
          `/api/organizations/${orgId}/tiers/${tierId}`,
          {
            method: 'PATCH',
            body: JSON.stringify(data),
          }
        ),

      /**
       * Delete a subscription tier (soft delete). `choice` says what happens
       * to the films and courses ONLY in this tier (Codex-2hxff.91): keep them
       * subscribers-only with no tier (closed, never free), or move them to
       * one or more other tiers. Without a choice the worker refuses (context
       * code `TIER_HAS_ONLY_ITEMS`) whenever such items exist, so read
       * {@link TierDeleteImpact} first. 204 on success.
       */
      delete: (orgId: string, tierId: string, choice?: DeleteTierChoice) => {
        const params = new URLSearchParams();
        if (choice) {
          params.set('onlyHere', choice.onlyHere);
          if (choice.onlyHere === 'move') {
            params.set('moveTo', choice.moveTo.join(','));
          }
        }
        const qs = params.toString();
        return request<void>(
          'org',
          `/api/organizations/${orgId}/tiers/${tierId}${qs ? `?${qs}` : ''}`,
          { method: 'DELETE' }
        );
      },

      /**
       * Per-tier film and course counts, the guidance-note gaps, and the
       * org's eligible / closed / ineligible film counts (Codex-2hxff.91).
       */
      accessSummary: (orgId: string) =>
        request<TierAccessSummary>(
          'org',
          `/api/organizations/${orgId}/tiers/access-summary`
        ),

      /** What deleting this tier would leave only here, and its live subscribers. */
      deleteImpact: (orgId: string, tierId: string) =>
        request<TierDeleteImpact>(
          'org',
          `/api/organizations/${orgId}/tiers/${tierId}/delete-impact`
        ),

      /** One page of the tier checklist ("What's in {tier}"). */
      items: (
        orgId: string,
        tierId: string,
        query: Partial<PlanItemsQueryInput> = {}
      ) => {
        const params = new URLSearchParams();
        if (query.kind) params.set('kind', query.kind);
        if (query.filter) params.set('filter', query.filter);
        if (query.cheaperTierId) {
          params.set('cheaperTierId', query.cheaperTierId);
        }
        // The checklist gates its box already; below the floor, send no search.
        const search = gateSearchQuery(query.search);
        if (search) params.set('search', search);
        if (query.page) params.set('page', String(query.page));
        if (query.limit) params.set('limit', String(query.limit));
        const qs = params.toString();
        return request<PaginatedListResponse<PlanItemRow>>(
          'org',
          `/api/organizations/${orgId}/tiers/${tierId}/items${qs ? `?${qs}` : ''}`
        );
      },

      /**
       * The checklist's save: a DELTA of adds and removes (at most
       * `PLAN_ITEMS_DELTA_MAX` changes), idempotent, so a resend lands the
       * same state.
       */
      setItems: (orgId: string, tierId: string, delta: PlanItemsDeltaInput) =>
        request<PlanItemsDeltaResult>(
          'org',
          `/api/organizations/${orgId}/tiers/${tierId}/items`,
          { method: 'POST', body: JSON.stringify(delta) }
        ),

      /**
       * How the tiers' price changes are going (Codex-2hxff.86): who has been
       * emailed, moved and held, per change and interval. Owner/admin only,
       * uncached. Running and stopped changes, and those done or replaced in
       * the last 14 days, newest first, one page.
       */
      priceChanges: (orgId: string) =>
        request<PaginatedListResponse<PriceChangeProgress>>(
          'org',
          `/api/organizations/${orgId}/tiers/price-changes`
        ),

      /**
       * Reorder tiers
       */
      reorder: (orgId: string, tierIds: string[]) =>
        request<void>('org', `/api/organizations/${orgId}/tiers/reorder`, {
          method: 'POST',
          body: JSON.stringify({ tierIds }),
        }),
    },

    /**
     * Subscription endpoints (ecom-api worker)
     */
    subscription: {
      /**
       * Create a subscription checkout session
       */
      checkout: (data: CreateSubscriptionCheckoutInput) =>
        request<SubscriptionCheckoutResponse>(
          'ecom',
          '/subscriptions/checkout',
          {
            method: 'POST',
            body: JSON.stringify(data),
          }
        ),

      /**
       * Verify a Stripe subscription-mode Checkout session.
       * Called by the /subscription/success page to poll until the webhook
       * has written the subscription row. Mirrors `checkout.verify` above.
       * A duplicate's `subscription.duplicateOf` names the one the user keeps.
       */
      verify: (sessionId: string) =>
        request<SubscriptionCheckoutVerifyResult>(
          'ecom',
          `/subscriptions/verify?session_id=${encodeURIComponent(sessionId)}`
        ),

      /**
       * Get user's current subscription for an org
       */
      getCurrent: (organizationId: string) =>
        request<CurrentSubscription | null>(
          'ecom',
          withOrg('/subscriptions/current', organizationId)
        ),

      /**
       * Get all user's active subscriptions
       */
      getMine: () =>
        request<UserOrgSubscription[]>('ecom', '/subscriptions/mine'),

      /**
       * Preview the proration that a tier change would produce, without
       * mutating the subscription. Powers the confirmation dialog.
       */
      previewTierChange: (data: ChangeTierInput) =>
        request<TierChangePreview>(
          'ecom',
          '/subscriptions/preview-tier-change',
          {
            method: 'POST',
            body: JSON.stringify(data),
          }
        ),

      /**
       * Change subscription tier (upgrade/downgrade)
       */
      changeTier: (data: ChangeTierInput) =>
        request<CurrentSubscription>('ecom', '/subscriptions/change-tier', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Cancel subscription at period end
       */
      cancel: (data: CancelSubscriptionInput) =>
        // Null: it ended at once, for a payment was due or it was paused.
        request<CurrentSubscription | null>('ecom', '/subscriptions/cancel', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Reactivate a subscription set to cancel at period end
       */
      reactivate: (data: ReactivateSubscriptionInput) =>
        request<CurrentSubscription>('ecom', '/subscriptions/reactivate', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Resume a PAUSED subscription (user-initiated, parallel to reactivate
       * but for the paused→active path rather than cancelling→active).
       */
      resume: (data: ResumeSubscriptionInput) =>
        request<CurrentSubscription>('ecom', '/subscriptions/resume', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Get subscription stats for an org (admin)
       */
      getStats: (organizationId: string) =>
        request<SubscriptionStats>(
          'ecom',
          withOrg('/subscriptions/stats', organizationId)
        ),

      /**
       * List subscribers for an org (studio Subscribers page — Codex-1csms).
       * Returns the joined SubscriberListItem shape (user + tier flattened in).
       * The worker re-derives scope from membership; the URL `organizationId`
       * is used only to resolve org context for the procedure helper.
       */
      getSubscribers: (organizationId: string, params?: URLSearchParams) =>
        request<PaginatedListResponse<SubscriberListItem>>(
          'ecom',
          withOrg('/subscriptions/subscribers', organizationId, params)
        ),

      /**
       * List sales for the studio ledger (Codex-1csms). Org-scoped inverse
       * of /purchases. See `packages/purchase/src/services/purchase-service.ts`
       * `listSales` for the data contract.
       */
      listSales: (organizationId: string, params?: URLSearchParams) =>
        request<PaginatedListResponse<SaleListItem>>(
          'ecom',
          withOrg('/sales', organizationId, params)
        ),

      /**
       * Aggregate KPIs (gross/net/refunded/count) for the studio Sales
       * ledger header tiles (Codex-1csms).
       */
      getSalesStats: (organizationId: string, params?: URLSearchParams) =>
        request<SalesStats>(
          'ecom',
          withOrg('/sales/stats', organizationId, params)
        ),

      /**
       * The signed-in creator's own sales outside any organisation
       * (Codex-2hxff.21): `GET /sales/me`. The same `SaleListItem` and the
       * same filters as `listSales`, but no org context — the worker scopes
       * to orgless purchases of the caller's content.
       */
      listMySales: (params?: URLSearchParams) =>
        request<PaginatedListResponse<SaleListItem>>(
          'ecom',
          `/sales/me${params?.toString() ? `?${params.toString()}` : ''}`
        ),

      /**
       * KPI tiles for the solo-creator Sales page (Codex-2hxff.21):
       * `GET /sales/me/stats`, the `getSalesStats` shape under the
       * `listMySales` scope.
       */
      getMySalesStats: (params?: URLSearchParams) =>
        request<SalesStats>(
          'ecom',
          `/sales/me/stats${params?.toString() ? `?${params.toString()}` : ''}`
        ),

      /**
       * List pending + resolved creator payouts for an org (owner only,
       * paginated). Backs the studio payouts table (Codex-zqaxo).
       *
       * Forwards `organizationId` in the query string as the route
       * contract requires it, but the worker re-derives the scope from
       * the authenticated membership — never trusts the URL value.
       */
      listPayouts: (organizationId: string, params?: URLSearchParams) =>
        request<PaginatedListResponse<PayoutWithCreator>>(
          'ecom',
          withOrg('/subscriptions/payouts', organizationId, params)
        ),

      /**
       * Aggregate KPI numbers for the studio payouts page header
       * (Codex-05vp8). Lifetime totals + a windowed `earnedInPeriod`.
       * Owner-only; same scoping invariant as `listPayouts`.
       */
      getPayoutSummary: (organizationId: string, params?: URLSearchParams) =>
        request<PayoutSummary>(
          'ecom',
          withOrg('/subscriptions/payouts/summary', organizationId, params)
        ),

      /**
       * Per-creator payout breakdown for the studio payouts right rail
       * (Codex-6nt4l). Returns one entry per user who received a
       * `creator_payout` or `organization_fee` row under the current
       * filters; `platform_fee` rows are excluded. Owner-only.
       *
       * Returns a plain array (not paginated) — the rail surfaces every
       * matched creator under the filter, not a page slice.
       */
      getPayoutsByCreatorBreakdown: (
        organizationId: string,
        params?: URLSearchParams
      ) =>
        request<CreatorPayoutBreakdown[]>(
          'ecom',
          withOrg('/subscriptions/payouts/by-creator', organizationId, params)
        ),

      // ── Creator-self-scoped /me routes (Codex-69t7c.7 / WP7) ─────────────
      // These routes are scoped to the SESSION USER only — they return the
      // acting creator's OWN payouts across ALL orgs that paid them.
      // NEVER forward organizationId / userId (IDOR prevention, epic D8).

      /**
       * List the current creator's own payouts (paginated).
       * GET /subscriptions/me/payouts — self-scoped, no org context.
       * Returns `{ items: CreatorPayoutRow[], pagination }` envelope: no
       * creator or subscriber identity, and each row's bank date and
       * take-back.
       */
      getMyPayouts: (params?: URLSearchParams) =>
        request<PaginatedListResponse<CreatorPayoutRow>>(
          'ecom',
          `/subscriptions/me/payouts${params?.toString() ? `?${params.toString()}` : ''}`
        ),

      /**
       * KPI numbers for the creator earnings hub (earned in period, total
       * earned, in transit, needs-attention). userId-scoped across all orgs.
       * GET /subscriptions/me/earnings-summary — single-item `{data}` envelope.
       */
      getMyEarningsSummary: (params?: URLSearchParams) =>
        request<CreatorEarningsSummary>(
          'ecom',
          `/subscriptions/me/earnings-summary${params?.toString() ? `?${params.toString()}` : ''}`
        ),

      // ── Waiting moves and course subscriptions (Codex-2hxff.16, .52) ────

      /**
       * Undo a move to a cheaper plan before the renewal it lands on: the
       * member stays on their plan and nothing is charged. With nothing
       * waiting it changes nothing. After that renewal: 409
       * `MOVE_ALREADY_LANDED` in `details.code`.
       */
      keepCurrentPlan: (data: { organizationId: string }) =>
        request<CurrentSubscription>(
          'ecom',
          '/subscriptions/keep-current-plan',
          {
            method: 'POST',
            body: JSON.stringify(data),
          }
        ),

      /**
       * The user's own course subscriptions for Account › Subscriptions:
       * live, not ended, not a duplicate, newest first. Paginated.
       */
      listMyCourseSubscriptions: (params?: URLSearchParams) =>
        request<PaginatedListResponse<UserCourseSubscription>>(
          'ecom',
          `/subscriptions/courses/mine${params?.toString() ? `?${params.toString()}` : ''}`
        ),

      /** Cancel one of the user's course subscriptions at period end. No body. */
      cancelCourseSubscription: (courseSubscriptionId: string) =>
        request<UserCourseSubscription>(
          'ecom',
          `/subscriptions/courses/${encodeURIComponent(courseSubscriptionId)}/cancel`,
          { method: 'POST' }
        ),

      /**
       * Undo a course subscription's cancel before the period ends. No body.
       * 409 `COURSE_NOT_ON_SALE` when the course is no longer offered.
       */
      reactivateCourseSubscription: (courseSubscriptionId: string) =>
        request<UserCourseSubscription>(
          'ecom',
          `/subscriptions/courses/${encodeURIComponent(courseSubscriptionId)}/reactivate`,
          { method: 'POST' }
        ),

      // ── Your membership inside the org (Codex-4mxee.10.7) ───────────────

      /**
       * The card each of the user's live plans at the org pays with: the
       * membership and each course plan, one each (two plans can pay with
       * two cards), and when Stripe next retries a payment that is due.
       * Stripe reads: never cached.
       */
      getPlanPaymentMethods: (organizationId: string) =>
        request<PlanPaymentMethod[]>(
          'ecom',
          withOrg('/subscriptions/payment-method', organizationId)
        ),

      /**
       * Every plan's invoices at the org, as one list, newest first. Pass a
       * page's `nextCursor` back as `cursor` for the next (Stripe cannot
       * count them, so there are no page numbers).
       */
      listPlanInvoices: (
        organizationId: string,
        page: { limit?: number; cursor?: string } = {}
      ) => {
        const params = new URLSearchParams();
        if (page.limit) params.set('limit', String(page.limit));
        if (page.cursor) params.set('cursor', page.cursor);
        return request<PlanInvoicePage>(
          'ecom',
          withOrg('/subscriptions/invoices', organizationId, params)
        );
      },

      /**
       * What moving a course plan to the other billing costs. Pass its
       * `prorationDate`, `quote` and `newRecurringAmountCents` back to
       * `changeCoursePlanBilling` unchanged.
       */
      previewCoursePlanBillingChange: (
        courseSubscriptionId: string,
        data: { organizationId: string; billingInterval: 'month' | 'year' }
      ) =>
        request<CoursePlanBillingPreview>(
          'ecom',
          `/subscriptions/courses/${encodeURIComponent(courseSubscriptionId)}/preview-billing-change`,
          { method: 'POST', body: JSON.stringify(data) }
        ),

      /**
       * Make the change the preview showed; answers with the plan's card.
       * 409 `TIER_CHANGE_PREVIEW_EXPIRED` when the preview went stale, 402
       * `PAYMENT_REQUIRED` when the card was declined (nothing changed).
       */
      changeCoursePlanBilling: (
        courseSubscriptionId: string,
        data: ChangeCoursePlanBillingInput
      ) =>
        request<UserCourseSubscription>(
          'ecom',
          `/subscriptions/courses/${encodeURIComponent(courseSubscriptionId)}/change-billing`,
          { method: 'POST', body: JSON.stringify(data) }
        ),

      /**
       * Stay yearly: call off a waiting move to monthly; answers with the
       * plan's card. Nothing waiting changes nothing.
       */
      keepCoursePlanBilling: (
        courseSubscriptionId: string,
        data: { organizationId: string }
      ) =>
        request<UserCourseSubscription>(
          'ecom',
          `/subscriptions/courses/${encodeURIComponent(courseSubscriptionId)}/keep-current-billing`,
          { method: 'POST', body: JSON.stringify(data) }
        ),
    },

    /**
     * Stripe Connect endpoints (ecom-api worker)
     */
    connect: {
      /**
       * The org's payout status — read-only, for any member. GET
       * /connect/organization-status. Status fields only: the account holder's
       * own details and dashboard link are reachable only through /me below
       * (Codex-2hxff.1).
       */
      getOrganizationStatus: (organizationId: string) =>
        request<OrganizationPayoutStatusResponse>(
          'ecom',
          `/connect/organization-status?organizationId=${encodeURIComponent(organizationId)}`
        ),

      // ── Creator-self-scoped /me routes (Codex-69t7c.3 / WP3) ──────────────
      // These routes are scoped to the SESSION USER only. No org context.
      // NEVER forward organizationId / userId — the backend derives identity
      // from the session cookie (IDOR prevention, epic decision D8).

      /**
       * Create (or reuse) the current creator's Connect account and return
       * the Stripe onboarding URL. POST /connect/me/onboard — 201.
       */
      onboardMe: (data: ConnectMeOnboardInput) =>
        request<ConnectOnboardResponse>('ecom', '/connect/me/onboard', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      /**
       * Get the current creator's Connect account status.
       * GET /connect/me/status — self-scoped, no body/query params.
       */
      getMyStatus: () =>
        request<ConnectAccountStatusResponse>('ecom', '/connect/me/status'),

      /**
       * Force a Stripe status sync for the current creator, then return
       * the refreshed status payload. POST /connect/me/sync — no body.
       */
      syncMyStatus: () =>
        request<ConnectAccountStatusResponse>('ecom', '/connect/me/sync', {
          method: 'POST',
        }),

      /**
       * Get a Stripe Express dashboard login link for the current creator.
       * POST /connect/me/dashboard — no body.
       */
      getMyDashboardLink: () =>
        request<ConnectDashboardResponse>('ecom', '/connect/me/dashboard', {
          method: 'POST',
        }),

      /**
       * The current creator's Stripe balance: the next bank payout, a
       * take-back the balance is covering, and a balance below zero
       * (Codex-2hxff.29, .30). GET /connect/me/balance — self-scoped, cached
       * 10 minutes by ecom-api. 404 when the user has no Connect account, so
       * call it only when connected; 503 when Stripe can't be read.
       */
      getMyBalance: () =>
        request<MyStripeBalance>('ecom', '/connect/me/balance'),
    },

    /**
     * Revenue-share agreements (ecom-api worker)
     *
     * Owner-facing: settings → revenue-share tab proposes/counters/accepts
     * agreements with team creators. Creator-facing: /studio/negotiations
     * (WP-8, separate WP) consumes `listForCreator`.
     */
    agreements: {
      /**
       * Owner-view list of active agreements for an org. Worker re-derives
       * scope from authenticated membership — `organizationId` in the
       * query is used only to resolve the `procedure()` membership gate.
       *
       * Each row carries `creatorSharePercent`, its accepted proposal's
       * share (`null` when that link is missing). Display reads that, never
       * the legacy `organizationFeePercentage` (Codex-fazy6).
       */
      list: (
        organizationId: string,
        params?: { revenueType?: 'subscription' | 'content_purchase' }
      ) => {
        const search = new URLSearchParams();
        if (params?.revenueType) search.set('revenueType', params.revenueType);
        return request<PaginatedListResponse<AgreementWithShare>>(
          'ecom',
          withOrg('/agreements', organizationId, search)
        );
      },

      /**
       * Owner-view open proposals on this org (WP-9 — Codex-k9no0).
       * Optional `proposedByRole` filter narrows to "counter-proposals
       * from creators waiting on owner action" in a single round-trip.
       * Same `requireOrgManagement` gate as `list`.
       */
      listPending: (
        organizationId: string,
        params?: { proposedByRole?: 'owner' | 'creator' }
      ) => {
        const search = new URLSearchParams();
        if (params?.proposedByRole) {
          search.set('proposedByRole', params.proposedByRole);
        }
        return request<PaginatedListResponse<AgreementProposal>>(
          'ecom',
          withOrg('/agreements/pending', organizationId, search)
        );
      },

      /**
       * Owner-view negotiation thread for one (creator, revenueType) on
       * this org. Empty array if no thread exists.
       */
      getThread: (
        organizationId: string,
        creatorId: string,
        revenueType: 'subscription' | 'content_purchase'
      ) => {
        const search = new URLSearchParams({ revenueType });
        return request<AgreementProposal[]>(
          'ecom',
          withOrg(
            `/agreements/threads/${encodeURIComponent(creatorId)}`,
            organizationId,
            search
          )
        );
      },

      /**
       * Creator-view: my agreements across every org, with anonymised peer
       * aggregates. Worker scopes on `ctx.user.id`.
       *
       * The worker also still sends the legacy `organizationFeePercentage`.
       * It is left out of this type, and of `getCreatorPortfolio`'s, so
       * nothing here can rebuild a share from it (Codex-fazy6).
       */
      listForCreator: () =>
        request<
          PaginatedListResponse<{
            id: string;
            organizationId: string;
            creatorId: string;
            revenueType: string;
            status: string;
            effectiveFrom: string | Date;
            effectiveUntil: string | Date | null;
            /** Basis points, from the accepted proposal; `null` = missing. */
            creatorSharePercent: number | null;
            currentProposalId: string | null;
            terminatedAt: string | Date | null;
            peers: { count: number; aggregateSharePercent: number };
          }>
        >('ecom', '/agreements/me'),

      /**
       * Creator-view portfolio aggregator (WP-8). Returns active +
       * pending-action-required + waiting-on-org + past in one round-trip.
       * Anonymisation contract preserved: peer aggregates only, never peer
       * identifiers.
       */
      getCreatorPortfolio: () =>
        request<{
          active: Array<{
            id: string;
            organizationId: string;
            organizationName: string | null;
            creatorId: string;
            revenueType: string;
            status: string;
            effectiveFrom: string | Date;
            effectiveUntil: string | Date | null;
            /** Basis points, from the accepted proposal; `null` = missing. */
            creatorSharePercent: number | null;
            currentProposalId: string | null;
            terminatedAt: string | Date | null;
            peers: { count: number; aggregateSharePercent: number };
          }>;
          pendingActionRequired: Array<{
            proposalId: string;
            organizationId: string;
            organizationName: string | null;
            revenueType: string;
            proposedSharePercent: number;
            proposedTermMonths: number | null;
            proposedByRole: string;
            roundNumber: number;
            createdAt: string | Date;
            note: string | null;
            threadProposalId: string;
          }>;
          pendingWaitingOnOrg: Array<{
            proposalId: string;
            organizationId: string;
            organizationName: string | null;
            revenueType: string;
            proposedSharePercent: number;
            proposedTermMonths: number | null;
            proposedByRole: string;
            roundNumber: number;
            createdAt: string | Date;
            note: string | null;
            threadProposalId: string;
          }>;
          past: Array<{
            proposalId: string;
            organizationId: string;
            organizationName: string | null;
            revenueType: string;
            status: string;
            proposedSharePercent: number;
            proposedByRole: string;
            roundNumber: number;
            endedAt: string | Date | null;
            declineReason: string | null;
          }>;
        }>('ecom', '/agreements/me/portfolio'),

      /**
       * Creator-view negotiation thread by ANY proposal id within the
       * thread. Worker enumerates threads where the caller is the named
       * creator (including pending-only threads without an active row).
       */
      getMyThread: (proposalId: string) =>
        request<AgreementProposal[]>(
          'ecom',
          `/agreements/me/threads/${encodeURIComponent(proposalId)}`
        ),

      /**
       * Round 1 owner-initiated proposal. `organizationId` lives in the
       * query string (procedure() resolveOrganizationId only reads query
       * fallback; body org would 400 with ORG_CONTEXT_REQUIRED).
       */
      propose: (
        organizationId: string,
        input: {
          creatorId: string;
          revenueType: 'subscription' | 'content_purchase';
          sharePercent: number;
          termMonths: number;
          note?: string;
          effectiveFrom?: string | Date;
        }
      ) =>
        request<AgreementProposal>(
          'ecom',
          `/agreements/propose?organizationId=${encodeURIComponent(organizationId)}`,
          {
            method: 'POST',
            body: JSON.stringify(input),
          }
        ),

      /** Counter an open proposal — service flips role from parent. */
      counter: (
        proposalId: string,
        input: {
          sharePercent: number;
          termMonths: number;
          note?: string;
        }
      ) =>
        request<AgreementProposal>(
          'ecom',
          `/agreements/${encodeURIComponent(proposalId)}/counter`,
          {
            method: 'POST',
            body: JSON.stringify(input),
          }
        ),

      /** Accept an open proposal — service performs atomic 6-step write. */
      accept: (proposalId: string) =>
        request<CreatorOrganizationAgreement>(
          'ecom',
          `/agreements/${encodeURIComponent(proposalId)}/accept`,
          {
            method: 'POST',
            body: JSON.stringify({}),
          }
        ),

      /** Decline an open proposal — optional reason captured for audit. */
      decline: (proposalId: string, input?: { reason?: string }) =>
        request<AgreementProposal>(
          'ecom',
          `/agreements/${encodeURIComponent(proposalId)}/decline`,
          {
            method: 'POST',
            body: JSON.stringify(input ?? {}),
          }
        ),

      /** Withdraw a proposal — only the proposing side may withdraw. */
      withdraw: (proposalId: string) =>
        request<AgreementProposal>(
          'ecom',
          `/agreements/${encodeURIComponent(proposalId)}/withdraw`,
          {
            method: 'POST',
            body: JSON.stringify({}),
          }
        ),

      /** Terminate an active agreement — either party may terminate. */
      terminate: (agreementId: string, input?: { reason?: string }) =>
        request<CreatorOrganizationAgreement>(
          'ecom',
          `/agreements/${encodeURIComponent(agreementId)}/terminate`,
          {
            method: 'POST',
            body: JSON.stringify(input ?? {}),
          }
        ),
    },
  };
}
