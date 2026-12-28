/**
 * User content-library aggregation for ContentAccessService.
 *
 * Extracted from ContentAccessService (Codex-2pryk.1.1) — behaviour-preserving.
 * Builds a user's library across five source arms (purchased — purchases and
 * support grants — membership, subscription, engaged-free, engaged-followers),
 * then merges, dedupes, sorts, and paginates.
 */

import {
  ACCESS_GRANTING_SUBSCRIPTION_STATUSES,
  CONTENT_ACCESS_TYPE,
  CONTENT_STATUS,
  ITEM_UNAVAILABLE_REFUND_REASON,
  ORGANIZATION_TEAM_ROLES,
  PURCHASE_STATUS,
} from '@codex/constants';
import { articleReadingSeconds } from '@codex/content';
import { type DatabaseClient, toIso } from '@codex/database';
import {
  categories,
  content,
  contentCategories,
  contentTierAccess,
  courseStages,
  courses,
  entitlements,
  mediaItems,
  organizationFollowers,
  organizationMemberships,
  organizations,
  orgVisits,
  practiceCompletions,
  purchases,
  stagePractices,
  subscriptions,
  videoPlayback,
} from '@codex/database/schema';
import type { ObservabilityClient } from '@codex/observability';
import type { ListUserLibraryInput } from '@codex/validation';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  notExists,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { readOnOfferOrKept } from '../kept-practices';
import { resolvePracticeThumbnail } from '../practice-thumbnail';
import { type PurchaseVerifier, resolveDisputePause } from './access-decision';
import { coursesOpenTo } from './entitlements-resolver';

/**
 * Is this content on offer to a subscription whose current period began at
 * `periodStart`? Published content always is. Content taken off sale because
 * its creator left the organisation (Codex-2hxff.64) stays on offer until the
 * subscriber's next renewal — while `off_sale_at >= periodStart` — the rule
 * `decideContentAccess` applies to the subscription arms. Anything else that
 * is unpublished (an ordinary draft has no `off_sale_at`) is not.
 *
 * Raw `sql`, never drizzle's `or()`, which is typed `SQL | undefined`: `and()`
 * drops an undefined argument silently, and losing this would list drafts.
 */
function onOfferToSubscriptionPeriod(periodStart: Date): SQL {
  return sql`(${content.status} = ${CONTENT_STATUS.PUBLISHED} OR (${content.offSaleAt} IS NOT NULL AND ${content.offSaleAt} >= ${periodStart}))`;
}

/**
 * An article's reading time from the body its row read, by the public list's
 * own rule; null for any other kind. Saved's rows use it too.
 */
export function libraryReadingSeconds(row: {
  contentType: string | null;
  contentBody: string | null;
  contentBodyJson: unknown;
}): number | null {
  if (row.contentType !== 'written') return null;
  return articleReadingSeconds({
    contentBody: row.contentBody,
    contentBodyJson:
      (row.contentBodyJson as Record<string, unknown> | null) ?? null,
  });
}

/**
 * User library item with content, access type, purchase, and progress
 * information.
 *
 * Declared as a `type` alias, NOT an `interface`, and it must stay one.
 * Consumers such as the web app's `LibraryPageView` accept a loose
 * `{ [key: string]: unknown; content: { id: string } }` shape, and TypeScript
 * only infers the implicit index signature that makes that assignment legal for
 * object type ALIASES — an interface is open to declaration merging, so it never
 * gets one. Converting this back to an interface breaks those call sites with a
 * confusing "index signature is missing" error far from the change.
 */
export type UserLibraryItem = {
  content: {
    id: string;
    slug: string;
    title: string;
    description: string;
    thumbnailUrl: string | null;
    contentType: string;
    durationSeconds: number;
    organizationId: string | null;
    organizationSlug: string | null;
    /**
     * The piece's topics (Codex-4mxee.3.5), as the public list's items carry
     * them: the slugs of the live categories it is filed under in its own
     * space (its org's, or a personal piece's creator's own), in topic order.
     * For the library's topic filter and a topic's Carry on. Rows the
     * browser stored before this field existed lack it; read it as `[]`.
     */
    categorySlugs?: string[];
    /**
     * When the piece was published (ISO), for Your library's Newest order
     * (Codex-4mxee.7.2), as H's library has it. `null` for one never
     * published (still listed while a subscription keeps an off-sale piece
     * on offer). Rows the browser stored before this field existed lack it;
     * `LIBRARY_SCHEMA_VERSION` refetches them.
     */
    publishedAt?: string | null;
    /**
     * An article's reading time in seconds ("6 min read"), by the public
     * list's own rule (`articleReadingSeconds`, @codex/content); null for
     * anything else, or an article with nothing written. Codex-4mxee.7.2.
     */
    readingSeconds?: number | null;
  };
  /**
   * How the user has access:
   * - `'purchased'`     — completed purchase row exists, or a live support
   *                       grant (`entitlements.source = 'grant'`)
   * - `'membership'`    — user holds an org management role (owner/admin/creator)
   * - `'subscription'`  — active subscription gates `subscribers`/tier-paid content
   * - `'free'`          — `accessType='free'` content the user has *engaged with*
   *                       (a `videoPlayback` row exists)
   * - `'followers'`     — `accessType='followers'` content the user can access
   *                       (follower row OR active subscription) AND has engaged with
   */
  accessType:
    | 'purchased'
    | 'membership'
    | 'subscription'
    | 'free'
    | 'followers';
  purchase: {
    purchasedAt: string;
    priceCents: number;
    /**
     * When a chargeback on this purchase opened; set while it is open AND a
     * dispute is why the item is refused (`resolveDisputePause`,
     * Codex-2hxff.60), so the content page shows the dispute notice. The
     * item stays on the shelf, paused: a win clears the mark, and a loss
     * refunds the purchase, which then leaves the shelf. `null` for a
     * support grant, while a subscription, a grant or a staff role still
     * opens the item, and while it is refused for a reason no dispute
     * explains. Decided at fetch time: the client keeps the row until the
     * next library version bump.
     */
    disputedAt: string | null;
  } | null;
  progress: {
    positionSeconds: number;
    durationSeconds: number;
    completed: boolean;
    percentComplete: number;
    updatedAt: string;
    /**
     * When this person marked the practice done (`practice_completions`, the
     * source of truth for course progress), or `null`. Separate from
     * `completed`, the 95% playback flag: a practice marked done half played
     * is finished, so Continue skips it (Codex-bvctn). Rows the browser stored
     * before this field existed lack it; read it as truthy or not.
     */
    practiceCompletedAt: string | null;
    /**
     * When this person removed the piece from Continue (`video_playback.
     * dismissed_at`), or `null`; cleared by their next progress save
     * (Codex-4mxee.3.3). Continue skips it; the `in_progress` filter still
     * lists it, since it is still under way. Rows the browser stored before
     * this field existed lack it; read it as truthy or not.
     */
    dismissedAt: string | null;
    /**
     * How often this person has started the piece again. A browser that knows
     * a lower count holds a place from before that, and takes this one. Rows
     * stored before this field existed, and an older worker's, lack it.
     */
    restarts?: number;
  } | null;
  /**
   * When this person marked it done, or `null`: the same date as
   * `progress.practiceCompletedAt`, on the row itself, because a practice can
   * be ticked and never played, and then it has no `progress`. (None is made
   * up for it: a place at 0 would be a place.) Rows the browser stored before
   * this field existed, and an older worker's, lack it.
   */
  practiceCompletedAt?: string | null;
  /**
   * The portal(s) this practice sits inside, resolved through
   * `stage_practices → course_stages → courses`. Empty when the practice
   * stands alone.
   *
   * Deliberately SEPARATE from `accessType`. Provenance ("this lives inside
   * the Descent portal") and access route ("you can open it because you're a
   * member") are orthogonal facts, and a member needs both: the same practice
   * can be reachable via membership AND belong to a portal. Folding a
   * `course:` variant into `accessType` — which is what the frontend's badge
   * helper originally anticipated — would have made the two mutually
   * exclusive and silently dropped the access route.
   *
   * Ordered by title so the rendered badge is stable across requests.
   */
  journeys: Array<{ id: string; title: string; slug: string }>;
  /**
   * When this person last pressed "Clear your history" at the piece's org
   * (`org_visits.history_cleared_at`, ISO), or `null`. Your library's History
   * and the sidebar's list only what was finished after it (Codex-4mxee.7.2).
   * Rows the browser stored before this field existed lack it; read it as
   * never cleared.
   */
  historyClearedAt?: string | null;
};

/**
 * User library response with pagination
 */
export interface UserLibraryResponse {
  items: UserLibraryItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * List user's purchased/accessible content library with playback progress.
 *
 * @returns Paginated list of content with progress
 */
export async function listUserLibrary(
  deps: {
    db: DatabaseClient;
    obs: ObservabilityClient;
    /**
     * The env-owned CDN base. An item with no custom thumbnail carries only
     * its video poster's R2 KEY, which needs this in front to be a URL
     * (Codex-kk9nv.6). Absent, that item draws its no-picture state.
     */
    r2PublicUrlBase?: string;
    /** For the access decision a disputed purchase's row is checked against. */
    purchaseService: PurchaseVerifier;
  },
  userId: string,
  input: ListUserLibraryInput
): Promise<UserLibraryResponse> {
  const { db, obs, r2PublicUrlBase, purchaseService } = deps;

  // Without the CDN base, every tile that has only a video poster draws its
  // no-picture state. Say so, or a config regression blanks them unnoticed.
  if (!r2PublicUrlBase) {
    obs.warn('Library poster thumbnails suppressed: no R2_PUBLIC_URL_BASE', {
      userId,
    });
  }

  obs.info('Listing user library', {
    userId,
    page: input.page,
    filter: input.filter,
    sortBy: input.sortBy,
    contentType: input.contentType,
    accessType: input.accessType,
    search: input.search,
  });

  const offset = (input.page - 1) * input.limit;

  // One clock for the whole request, passed as a parameter rather than
  // `NOW()` — Step 4c/4d below explains why.
  const asOf = new Date();

  // ── Step 1: Resolve active membership org IDs ─────────────────────
  const membershipConditions = [
    eq(organizationMemberships.userId, userId),
    eq(organizationMemberships.status, 'active'),
  ];
  if (input.organizationId) {
    membershipConditions.push(
      eq(organizationMemberships.organizationId, input.organizationId)
    );
  }

  // Skip the membership lookup when the caller filters to a bucket that
  // doesn't need it. The membership arm needs it; engaged-free and
  // engaged-followers also reference `managementOrgIds` for cross-arm
  // exclusion, so they must NOT skip.
  const activeMemberships =
    input.accessType === 'purchased' || input.accessType === 'subscription'
      ? []
      : await db.query.organizationMemberships.findMany({
          where: and(
            ...membershipConditions,
            inArray(organizationMemberships.role, ORGANIZATION_TEAM_ROLES)
          ),
          columns: { organizationId: true, role: true },
        });

  // Only management roles (owner/admin/creator) populate the library's
  // "membership" bucket. Regular 'member' / 'subscriber' roles are handled
  // by the subscription query (if subscribed) — they don't pull content
  // into library just for existing.
  const managementOrgIds = activeMemberships.map((m) => m.organizationId);

  // ── Step 1b: Resolve active subscriptions with tier info ─────────
  // Skip when filtering to a bucket that doesn't need subscription tier
  // info. The engaged-followers arm uses an `EXISTS subscription` predicate
  // inline (cheaper than reading + serialising tier rows here), so it can
  // skip too. Engaged-free also doesn't reference subscriptions.
  const activeSubscriptions =
    input.accessType === 'purchased' ||
    input.accessType === 'membership' ||
    input.accessType === 'free' ||
    input.accessType === 'followers'
      ? []
      : await db.query.subscriptions.findMany({
          where: and(
            eq(subscriptions.userId, userId),
            inArray(subscriptions.status, [
              ...ACCESS_GRANTING_SUBSCRIPTION_STATUSES,
            ]),
            // Paused while a chargeback on one of its invoices is open.
            isNull(subscriptions.disputedAt),
            gt(subscriptions.currentPeriodEnd, new Date()),
            ...(input.organizationId
              ? [eq(subscriptions.organizationId, input.organizationId)]
              : [])
          ),
        });

  // ── Step 1c: The portals open to them, for the free and followers arms ──
  // A free piece taken into a portal keeps its free mark and opens only inside
  // one, so it is listed to the people inside and to nobody else.
  const [openCourses, onOfferOrKept] = await Promise.all([
    input.accessType === 'all' ||
    input.accessType === 'free' ||
    input.accessType === 'followers'
      ? coursesOpenTo(db, userId).then((open) => [...open])
      : [],
    readOnOfferOrKept(db, userId),
  ]);

  // ── Step 2: Build shared filter conditions ────────────────────────
  const buildContentFilters = () => {
    // A deleted organisation's content is gone to every arm (owner decision,
    // 2026-10-25: "Nobody"; Codex-7ncbh), so it leaves the shelf too rather
    // than linger as a card that 404s. An anti-join, as content-service's
    // orgIsLive, so it holds whatever each union branch joins; orgless
    // content has no org row to match and stays.
    const conditions: SQL[] = [
      notExists(
        db
          .select({ one: sql`1` })
          .from(organizations)
          .where(
            and(
              eq(organizations.id, content.organizationId),
              isNotNull(organizations.deletedAt)
            )
          )
      ),
    ];
    if (input.contentType && input.contentType !== 'all') {
      conditions.push(eq(content.contentType, input.contentType));
    }
    if (input.search) {
      const pattern = `%${input.search.replace(/%/g, '\\%').replace(/_/g, '\\_')}%`;
      const searchCondition = or(
        ilike(content.title, pattern),
        ilike(content.description ?? '', pattern)
      );
      if (searchCondition) conditions.push(searchCondition);
    }
    return conditions;
  };

  // A practice this person marked done is finished, however far its playback
  // got, and with none at all (Codex-bvctn). Correlated on `content.id`, which
  // every arm joins, so it holds in each arm's rows and count alike.
  const markedDone = sql`EXISTS (
    SELECT 1 FROM ${practiceCompletions}
    WHERE ${practiceCompletions.userId} = ${userId}
      AND ${practiceCompletions.contentId} = ${content.id}
  )`;

  const buildProgressFilters = () => {
    const conditions: SQL[] = [];
    if (input.filter === 'completed') {
      conditions.push(
        sql`(${videoPlayback.completed} IS TRUE OR ${markedDone})`
      );
    } else if (input.filter === 'in_progress') {
      conditions.push(gt(videoPlayback.positionSeconds, 0));
      const notCompleted = or(
        isNull(videoPlayback.completed),
        eq(videoPlayback.completed, false)
      );
      if (notCompleted) conditions.push(notCompleted);
      conditions.push(sql`NOT ${markedDone}`);
    } else if (input.filter === 'not_started') {
      const noProgress = or(
        isNull(videoPlayback.positionSeconds),
        eq(videoPlayback.positionSeconds, 0)
      );
      if (noProgress) conditions.push(noProgress);
      const notCompleted = or(
        isNull(videoPlayback.completed),
        eq(videoPlayback.completed, false)
      );
      if (notCompleted) conditions.push(notCompleted);
      conditions.push(sql`NOT ${markedDone}`);
    }
    return conditions;
  };

  const contentFilters = buildContentFilters();
  const progressFilters = buildProgressFilters();

  // A support grant is live while not revoked and not past an optional
  // expiry — the access resolver's `liveGrant`. Raw `sql`, not drizzle's
  // `or()`, which is typed `SQL | undefined`.
  const liveGrantAsOf = sql`(${entitlements.revokedAt} IS NULL AND (${entitlements.expiresAt} IS NULL OR ${entitlements.expiresAt} > ${asOf}))`;

  // ── Shared cross-arm exclusion: "not already acquired" ─────────────
  //
  // Every non-purchase arm excludes content the user has bought (or is
  // mid-buying), or holds a live support grant for, so `queryPurchased` stays
  // the single owner of those rows and the accessType tag is never wrong.
  // Both `completed` (webhook landed) and `pending` (Stripe redirect beat the
  // webhook) count as "already owned". A blocked sale is never one
  // (Codex-z1t3c): it is `pending` only until its refund lands, grants
  // nothing, and its item is one the purchase could not open, so it must not
  // hide the item from an arm that still opens it (a follower's
  // followers-only item, a team member's team-only one). IS DISTINCT FROM,
  // so a purchase with no refund reason still counts.
  //
  // MUST be NOT EXISTS, never `id NOT IN (SELECT content_id ...)`.
  // `purchases.content_id` is NULL for COURSE purchases (those rows carry
  // `course_id` instead), so the NOT IN form returned a NULL from its
  // subquery, and SQL's three-valued logic collapses
  // `x NOT IN (NULL)` → `NOT (x = NULL)` → `NULL` → not TRUE — filtering out
  // EVERY row. One journey purchase therefore blanked the entire library
  // across the membership, subscription, free, and followers arms at once.
  // The correlated NOT EXISTS below is null-safe: a NULL `content_id` simply
  // never equals `content.id`, so it matches nothing and the row survives.
  const notAcquired = sql`(NOT EXISTS (
    SELECT 1 FROM ${purchases}
    WHERE ${purchases.customerId} = ${userId}
      AND ${purchases.contentId} = ${content.id}
      AND ${purchases.status} IN (${PURCHASE_STATUS.COMPLETED}, ${PURCHASE_STATUS.PENDING})
      AND ${purchases.refundReason} IS DISTINCT FROM ${ITEM_UNAVAILABLE_REFUND_REASON}
  ) AND NOT EXISTS (
    SELECT 1 FROM ${entitlements}
    WHERE ${entitlements.userId} = ${userId}
      AND ${entitlements.contentId} = ${content.id}
      AND ${entitlements.source} = 'grant'
      AND ${liveGrantAsOf}
  ))`;

  // The person's own visit row at the piece's org (one per person per org,
  // so the join never repeats a row): when they last cleared their History
  // there. A personal piece has no org, so no row (Codex-4mxee.7.2).
  const historyClearedJoin = and(
    eq(orgVisits.userId, userId),
    eq(orgVisits.organizationId, content.organizationId)
  );

  // ── Helper: map a row to UserLibraryItem ──────────────────────────
  const mapProgress = (row: {
    progressPositionSeconds: number | null;
    progressDurationSeconds: number | null;
    progressCompleted: boolean | null;
    progressUpdatedAt: Date | null;
    progressDismissedAt: Date | null;
    progressRestarts: number | null;
  }): UserLibraryItem['progress'] => {
    if (!row.progressUpdatedAt) return null;
    const pos = row.progressPositionSeconds ?? 0;
    const dur = row.progressDurationSeconds ?? 0;
    return {
      positionSeconds: pos,
      durationSeconds: dur,
      completed: row.progressCompleted ?? false,
      percentComplete: dur > 0 ? Math.round((pos / dur) * 100) : 0,
      updatedAt: toIso(row.progressUpdatedAt),
      // Set by `finishPage` once the page is final.
      practiceCompletedAt: null,
      dismissedAt: toIso(row.progressDismissedAt),
      restarts: row.progressRestarts ?? 0,
    };
  };

  /**
   * Is the item paused by a payment dispute? The predicate the stream names
   * its refusal with answers, so the card is dimmed exactly when the content
   * page shows the dispute notice. If it fails, the row keeps its mark (the
   * purchase IS disputed) and the page still loads; the failure is logged.
   */
  const pausedByDispute = async (contentId: string): Promise<boolean> => {
    try {
      return (
        (await resolveDisputePause(
          { db, purchaseService },
          userId,
          contentId
        )) != null
      );
    } catch (error) {
      obs.error(
        'Library: access check failed for a disputed purchase; shown paused',
        {
          userId,
          contentId,
          error: error instanceof Error ? error.message : String(error),
        }
      );
      return true;
    }
  };

  // ── Step 3: Query purchased items ─────────────────────────────────
  // "Purchased" is what the user acquired one-off: completed purchases AND
  // live support grants (`entitlements.source = 'grant'`, Codex-2hxff.21),
  // which stand in for a purchase. One UNION ALL feeds one paginated query, so
  // `accessType = 'purchased'` pages over both. A grant on an item the user
  // also bought is dropped inside the union — the purchase row carries the
  // price paid — so the arm's count is honest.
  const queryPurchased = async () => {
    if (
      input.accessType === 'membership' ||
      input.accessType === 'subscription' ||
      input.accessType === 'free' ||
      input.accessType === 'followers'
    ) {
      return { items: [] as UserLibraryItem[], count: 0 };
    }

    // One completed purchase per item (uq_purchases_completed_customer_content): no second-copy check.
    const purchasedRows = db
      .select({
        contentId: purchases.contentId,
        acquiredAt: purchases.createdAt,
        amountPaidCents: purchases.amountPaidCents,
        disputedAt: purchases.disputedAt,
      })
      .from(purchases)
      .where(
        and(
          eq(purchases.customerId, userId),
          eq(purchases.status, PURCHASE_STATUS.COMPLETED),
          ...(input.organizationId
            ? [eq(purchases.organizationId, input.organizationId)]
            : [])
        )
      );

    // Deleted content leaves the shelf.
    const grantedRows = db
      .select({
        contentId: entitlements.contentId,
        acquiredAt: entitlements.grantedAt,
        amountPaidCents: sql<number>`0`,
        // A grant is never disputed.
        disputedAt: sql<Date | null>`NULL`,
      })
      .from(entitlements)
      .innerJoin(content, eq(content.id, entitlements.contentId))
      .where(
        and(
          eq(entitlements.userId, userId),
          eq(entitlements.source, 'grant'),
          liveGrantAsOf,
          isNull(content.deletedAt),
          ...(input.organizationId
            ? [eq(entitlements.organizationId, input.organizationId)]
            : []),
          sql`NOT EXISTS (
            SELECT 1 FROM ${purchases}
            WHERE ${purchases.customerId} = ${userId}
              AND ${purchases.contentId} = ${entitlements.contentId}
              AND ${purchases.status} = ${PURCHASE_STATUS.COMPLETED}
          )`
        )
      );

    const acquired = purchasedRows.unionAll(grantedRows).as('acquired');

    const conditions = [...contentFilters, ...progressFilters];

    const sortClause =
      input.sortBy === 'title'
        ? content.title
        : input.sortBy === 'duration'
          ? sql`COALESCE(${mediaItems.durationSeconds}, 0)`
          : acquired.acquiredAt;

    const baseFrom = db
      .select({
        contentId: content.id,
        contentSlug: content.slug,
        contentTitle: content.title,
        contentDescription: content.description,
        contentThumbnailUrl: content.thumbnailUrl,
        contentType: content.contentType,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        mediaDurationSeconds: mediaItems.durationSeconds,
        orgId: content.organizationId,
        orgSlug: organizations.slug,
        contentPublishedAt: content.publishedAt,
        contentBody: content.contentBody,
        contentBodyJson: content.contentBodyJson,
        purchasedAt: acquired.acquiredAt,
        amountPaidCents: acquired.amountPaidCents,
        disputedAt: acquired.disputedAt,
        progressPositionSeconds: videoPlayback.positionSeconds,
        progressDurationSeconds: videoPlayback.durationSeconds,
        progressCompleted: videoPlayback.completed,
        progressUpdatedAt: videoPlayback.updatedAt,
        progressDismissedAt: videoPlayback.dismissedAt,
        progressRestarts: videoPlayback.restarts,
        historyClearedAt: orgVisits.historyClearedAt,
      })
      .from(acquired)
      .innerJoin(content, eq(content.id, acquired.contentId))
      .leftJoin(mediaItems, eq(mediaItems.id, content.mediaItemId))
      .leftJoin(organizations, eq(organizations.id, content.organizationId))
      .leftJoin(
        videoPlayback,
        and(
          eq(videoPlayback.contentId, content.id),
          eq(videoPlayback.userId, userId)
        )
      )
      .leftJoin(orgVisits, historyClearedJoin);

    const countQuery = db
      .select({ count: sql<number>`count(*)::int` })
      .from(acquired)
      .innerJoin(content, eq(content.id, acquired.contentId))
      .leftJoin(mediaItems, eq(mediaItems.id, content.mediaItemId))
      .leftJoin(
        videoPlayback,
        and(
          eq(videoPlayback.contentId, content.id),
          eq(videoPlayback.userId, userId)
        )
      )
      .where(and(...conditions));

    const dataQuery = baseFrom
      .where(and(...conditions))
      .orderBy(input.sortBy === 'title' ? sortClause : desc(sortClause))
      .limit(input.limit)
      .offset(offset);

    const [countResult, rows] = await Promise.all([countQuery, dataQuery]);

    const items: UserLibraryItem[] = rows.map((row) => ({
      content: {
        id: row.contentId,
        slug: row.contentSlug,
        title: row.contentTitle,
        description: row.contentDescription || '',
        thumbnailUrl: resolvePracticeThumbnail(
          row.contentThumbnailUrl,
          row.mediaThumbnailKey,
          r2PublicUrlBase
        ),
        contentType: row.contentType ?? 'video',
        durationSeconds: row.mediaDurationSeconds ?? 0,
        organizationId: row.orgId,
        organizationSlug: row.orgSlug ?? null,
        publishedAt: toIso(row.contentPublishedAt),
        readingSeconds: libraryReadingSeconds(row),
      },
      accessType: 'purchased' as const,
      // A grant reads as a £0 purchase made when it was granted.
      purchase: {
        purchasedAt: row.purchasedAt.toISOString(),
        priceCents: row.amountPaidCents,
        disputedAt: toIso(row.disputedAt),
      },
      progress: mapProgress(row),
      historyClearedAt: toIso(row.historyClearedAt),
      // Populated by `attachJourneyProvenance` once the page is final — one
      // lookup for the page beats one per arm.
      journeys: [],
    }));

    // A disputed purchase is paused only while a dispute is why the item is
    // refused (Codex-2hxff.60): a covering subscription, a support grant or a
    // staff role keeps it playing, and a refusal no dispute explains (say the
    // item became course-only) shows its own gate, so neither card may say
    // "paused". Disputed rows only, in parallel.
    await Promise.all(
      items.map(async ({ content: item, purchase }) => {
        if (purchase?.disputedAt && !(await pausedByDispute(item.id))) {
          purchase.disputedAt = null;
        }
      })
    );

    return { items, count: countResult[0]?.count ?? 0 };
  };

  // ── Step 4: Query membership items ─────────────────────────────────
  // Library membership = content the user has via a MANAGEMENT relationship
  // with an org (owner/admin/creator). Free + follower content from orgs the
  // user merely follows is publicly browseable and does not belong in
  // "my library" — followers haven't acquired anything, they're just opted-in
  // to see it on the org's pages. Including it here would pollute every
  // subscriber's/follower's library with the full free catalogue.
  const queryMembership = async () => {
    if (
      input.accessType === 'purchased' ||
      input.accessType === 'subscription' ||
      input.accessType === 'free' ||
      input.accessType === 'followers' ||
      managementOrgIds.length === 0
    ) {
      return { items: [] as UserLibraryItem[], count: 0 };
    }

    // Management roles see ALL content from orgs they manage.
    const membershipContentFilter = inArray(
      content.organizationId,
      managementOrgIds
    );

    const conditions = [
      membershipContentFilter,
      eq(content.status, CONTENT_STATUS.PUBLISHED),
      isNull(content.deletedAt),
      // Cross-arm exclusion — see `notAcquired`. Without it a
      // mid-flight purchase leaks into membership with the wrong accessType.
      notAcquired,
      ...contentFilters,
      ...progressFilters,
    ];

    const sortClause =
      input.sortBy === 'title'
        ? content.title
        : input.sortBy === 'duration'
          ? sql`COALESCE(${mediaItems.durationSeconds}, 0)`
          : content.createdAt;

    const baseFrom = db
      .select({
        contentId: content.id,
        contentSlug: content.slug,
        contentTitle: content.title,
        contentDescription: content.description,
        contentThumbnailUrl: content.thumbnailUrl,
        contentType: content.contentType,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        mediaDurationSeconds: mediaItems.durationSeconds,
        orgId: content.organizationId,
        orgSlug: organizations.slug,
        contentPublishedAt: content.publishedAt,
        contentBody: content.contentBody,
        contentBodyJson: content.contentBodyJson,
        contentCreatedAt: content.createdAt,
        progressPositionSeconds: videoPlayback.positionSeconds,
        progressDurationSeconds: videoPlayback.durationSeconds,
        progressCompleted: videoPlayback.completed,
        progressUpdatedAt: videoPlayback.updatedAt,
        progressDismissedAt: videoPlayback.dismissedAt,
        progressRestarts: videoPlayback.restarts,
        historyClearedAt: orgVisits.historyClearedAt,
      })
      .from(content)
      .leftJoin(mediaItems, eq(mediaItems.id, content.mediaItemId))
      .leftJoin(organizations, eq(organizations.id, content.organizationId))
      .leftJoin(
        videoPlayback,
        and(
          eq(videoPlayback.contentId, content.id),
          eq(videoPlayback.userId, userId)
        )
      )
      .leftJoin(orgVisits, historyClearedJoin);

    const countQuery = db
      .select({ count: sql<number>`count(*)::int` })
      .from(content)
      .leftJoin(mediaItems, eq(mediaItems.id, content.mediaItemId))
      .leftJoin(
        videoPlayback,
        and(
          eq(videoPlayback.contentId, content.id),
          eq(videoPlayback.userId, userId)
        )
      )
      .where(and(...conditions));

    const dataQuery = baseFrom
      .where(and(...conditions))
      .orderBy(input.sortBy === 'title' ? sortClause : desc(sortClause))
      .limit(input.limit)
      .offset(offset);

    const [countResult, rows] = await Promise.all([countQuery, dataQuery]);

    const items: UserLibraryItem[] = rows.map((row) => ({
      content: {
        id: row.contentId,
        slug: row.contentSlug,
        title: row.contentTitle,
        description: row.contentDescription || '',
        thumbnailUrl: resolvePracticeThumbnail(
          row.contentThumbnailUrl,
          row.mediaThumbnailKey,
          r2PublicUrlBase
        ),
        contentType: row.contentType ?? 'video',
        durationSeconds: row.mediaDurationSeconds ?? 0,
        organizationId: row.orgId,
        organizationSlug: row.orgSlug ?? null,
        publishedAt: toIso(row.contentPublishedAt),
        readingSeconds: libraryReadingSeconds(row),
      },
      accessType: 'membership' as const,
      purchase: null,
      progress: mapProgress(row),
      historyClearedAt: toIso(row.historyClearedAt),
      // Populated by `attachJourneyProvenance` once the page is final — one
      // lookup for the page beats one per arm.
      journeys: [],
    }));

    return { items, count: countResult[0]?.count ?? 0 };
  };

  // ── Step 4b: Query subscription items ───────────────────────────
  const querySubscription = async () => {
    if (
      input.accessType === 'purchased' ||
      input.accessType === 'membership' ||
      input.accessType === 'free' ||
      input.accessType === 'followers' ||
      activeSubscriptions.length === 0
    ) {
      return { items: [] as UserLibraryItem[], count: 0 };
    }

    // Build a tier-aware filter (Codex-2hxff.91): for each subscription,
    // include content from that org TICKED for the subscription's own tier
    // (`content_tier_access`, a set — a dearer tier is not implied). The same
    // table the decision reads, so the shelf and the player cannot disagree.
    //
    // For each sub: content.organizationId = sub.orgId AND
    //   content.id IN (ticks of sub.tierId in sub.orgId)
    //
    // Since each subscription may be to a different org with a different tier,
    // we build an OR of per-subscription conditions.
    //
    // Publication is decided PER SUBSCRIPTION too, because it depends on the
    // subscription's period (Codex-2hxff.64): an item taken off sale when its
    // creator left the org stays in the library until this subscription's next
    // renewal — the same rule `decideContentAccess` applies, so the shelf never
    // lists an item the player would refuse, nor hides one it would play.
    const subConditions = activeSubscriptions.map((sub) =>
      and(
        eq(content.organizationId, sub.organizationId),
        // (tier_id, content_id) index-only.
        sql`${content.id} IN (
          SELECT ${contentTierAccess.contentId} FROM ${contentTierAccess}
          WHERE ${contentTierAccess.tierId} = ${sub.tierId}
            AND ${contentTierAccess.organizationId} = ${sub.organizationId}
        )`,
        onOfferToSubscriptionPeriod(sub.currentPeriodStart)
      )
    );

    // `or()` is `SQL | undefined`, and `and()` drops an undefined argument
    // WITHOUT COMPLAINT — losing this predicate would return every org's
    // tier-gated content, so the absent case returns empty instead. The
    // `activeSubscriptions.length === 0` guard above already makes it
    // unreachable; this keeps that true if the guard ever moves.
    const subscribedOrgScope = or(...subConditions);
    if (!subscribedOrgScope) {
      return { items: [] as UserLibraryItem[], count: 0 };
    }

    const conditions = [
      // Content a subscription grants access to = anything behind the TIER
      // SWITCH (Codex-2hxff.91). Subscribers-only content and paid content
      // that is also in tiers BOTH carry it. Paid content without it is
      // gated behind purchase — never appears here. The per-subscription
      // ticks (subConditions) decide which items this user's tier includes.
      eq(content.isTierGated, true),
      // The decision refuses course-only content before any tier arm, so the
      // shelf must not list it either (census §7.14).
      eq(content.courseOnly, false),
      isNull(content.deletedAt),
      // Must belong to one of the user's subscribed orgs (with tier check),
      // and be on offer to that subscription — published, or off sale within
      // its current period (see `subConditions`).
      subscribedOrgScope,
      // Cross-arm exclusion — see `notAcquired`. Matters most in
      // this arm: paid + tier-gated content qualifies for BOTH it and the
      // purchased arm (see 1b6f14a0), so without the exclusion a mid-flight
      // purchase surfaces with the wrong accessType until the webhook lands.
      notAcquired,
      // Exclude content from management orgs (owner/admin/creator see
      // all their org's content via the membership query).
      ...(managementOrgIds.length > 0
        ? [
            sql`${content.organizationId} NOT IN (${sql.join(
              managementOrgIds.map((id) => sql`${id}`),
              sql`, `
            )})`,
          ]
        : []),
      ...contentFilters,
      ...progressFilters,
    ];

    const sortClause =
      input.sortBy === 'title'
        ? content.title
        : input.sortBy === 'duration'
          ? sql`COALESCE(${mediaItems.durationSeconds}, 0)`
          : content.createdAt;

    const baseFrom = db
      .select({
        contentId: content.id,
        contentSlug: content.slug,
        contentTitle: content.title,
        contentDescription: content.description,
        contentThumbnailUrl: content.thumbnailUrl,
        contentType: content.contentType,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        mediaDurationSeconds: mediaItems.durationSeconds,
        orgId: content.organizationId,
        orgSlug: organizations.slug,
        contentPublishedAt: content.publishedAt,
        contentBody: content.contentBody,
        contentBodyJson: content.contentBodyJson,
        contentCreatedAt: content.createdAt,
        progressPositionSeconds: videoPlayback.positionSeconds,
        progressDurationSeconds: videoPlayback.durationSeconds,
        progressCompleted: videoPlayback.completed,
        progressUpdatedAt: videoPlayback.updatedAt,
        progressDismissedAt: videoPlayback.dismissedAt,
        progressRestarts: videoPlayback.restarts,
        historyClearedAt: orgVisits.historyClearedAt,
      })
      .from(content)
      .leftJoin(mediaItems, eq(mediaItems.id, content.mediaItemId))
      .leftJoin(organizations, eq(organizations.id, content.organizationId))
      .leftJoin(
        videoPlayback,
        and(
          eq(videoPlayback.contentId, content.id),
          eq(videoPlayback.userId, userId)
        )
      )
      .leftJoin(orgVisits, historyClearedJoin);

    const countQuery = db
      .select({ count: sql<number>`count(*)::int` })
      .from(content)
      .leftJoin(mediaItems, eq(mediaItems.id, content.mediaItemId))
      .leftJoin(
        videoPlayback,
        and(
          eq(videoPlayback.contentId, content.id),
          eq(videoPlayback.userId, userId)
        )
      )
      .where(and(...conditions));

    const dataQuery = baseFrom
      .where(and(...conditions))
      .orderBy(input.sortBy === 'title' ? sortClause : desc(sortClause))
      .limit(input.limit)
      .offset(offset);

    const [countResult, rows] = await Promise.all([countQuery, dataQuery]);

    const items: UserLibraryItem[] = rows.map((row) => ({
      content: {
        id: row.contentId,
        slug: row.contentSlug,
        title: row.contentTitle,
        description: row.contentDescription || '',
        thumbnailUrl: resolvePracticeThumbnail(
          row.contentThumbnailUrl,
          row.mediaThumbnailKey,
          r2PublicUrlBase
        ),
        contentType: row.contentType ?? 'video',
        durationSeconds: row.mediaDurationSeconds ?? 0,
        organizationId: row.orgId,
        organizationSlug: row.orgSlug ?? null,
        publishedAt: toIso(row.contentPublishedAt),
        readingSeconds: libraryReadingSeconds(row),
      },
      accessType: 'subscription' as const,
      purchase: null,
      progress: mapProgress(row),
      historyClearedAt: toIso(row.historyClearedAt),
      // Populated by `attachJourneyProvenance` once the page is final — one
      // lookup for the page beats one per arm.
      journeys: [],
    }));

    return { items, count: countResult[0]?.count ?? 0 };
  };

  // ── Step 4c/4d: Relationship-based free + followers buckets ─────
  // Free and followers buckets are both gated by *relationship*, not
  // engagement. The relationship is "user has a follower row OR an active
  // in-period subscription to the org" — i.e. the user has explicitly opted
  // in to seeing this org's content — or, for the pieces it holds, a portal
  // that is open to them. Differences between the two buckets:
  //
  //   - free arm:        content.accessType = 'free'
  //   - followers arm:   content.accessType = 'followers'
  //
  // Same relationship predicate, same JOIN shape, same cross-arm exclusions.
  // The shared builder below avoids 200 lines of near-duplicate SQL plumbing.
  //
  // Why dropping the engagement gate matters: the user already opted in by
  // following or subscribing. Requiring them to additionally press play
  // before content shows up in their library makes follow/subscribe feel
  // empty until they navigate elsewhere first. Aligns with user expectation
  // that "I follow this org → its content shows in my library."
  //
  // Volume guard: relationship-bound — if you don't follow / subscribe to
  // any org and are in no portal, both buckets are empty for non-management orgs.
  //
  // THE PERIOD BOUND IS A PARAMETER, NOT `NOW()`, AND THE REASON IS NOT STYLE.
  // Hyperdrive decides whether a query may be cached by TEXT-MATCHING it for
  // non-deterministic function names — it does not parse SQL to do so, and
  // Cloudflare's changelog notes that even a mention inside a SQL COMMENT marks
  // the whole query uncacheable. This is the library read path, so it is the query
  // that most wants caching, and it was the ONLY site in packages/ or workers/
  // that tripped the rule (swept for NOW / CURRENT_TIMESTAMP / CURRENT_DATE /
  // LOCALTIMESTAMP, in predicates and in SQL comments alike).
  //
  // The semantic difference is one clock and sub-second: Postgres would evaluate
  // `NOW()` per statement from the database's clock, this evaluates once per
  // request from the worker's. For "is this subscription period still open" that is
  // immaterial — periods run in days — but it is stated because a future predicate
  // where it is NOT immaterial must not copy the pattern blindly.
  //
  // Correct on the current neon-http driver too, so it does not wait for
  // Hyperdrive (Codex-s1i7h). `asOf` is declared at the top of the function:
  // the grant liveness in Step 3 and `notAcquired` read it too.

  const grantingStatusList = sql.join(
    ACCESS_GRANTING_SUBSCRIPTION_STATUSES.map((status) => sql`${status}`),
    sql`, `
  );
  const relationshipPredicate = or(
    sql`EXISTS (SELECT 1 FROM ${organizationFollowers}
                WHERE ${organizationFollowers.organizationId} = ${content.organizationId}
                  AND ${organizationFollowers.userId} = ${userId})`,
    sql`EXISTS (SELECT 1 FROM ${subscriptions}
                WHERE ${subscriptions.userId} = ${userId}
                  AND ${subscriptions.organizationId} = ${content.organizationId}
                  AND ${subscriptions.status} IN (${grantingStatusList})
                  AND ${subscriptions.disputedAt} IS NULL
                  AND ${subscriptions.currentPeriodEnd} > ${asOf})`
  );

  if (!relationshipPredicate) {
    // Unreachable: both arguments above are SQL literals, so drizzle's `or()`
    // cannot return undefined. Guarded because `and()` drops an undefined
    // argument SILENTLY — losing this predicate would hand every user every
    // org's free and follower-gated content. That is a broken invariant, not
    // an empty result, so it throws rather than returning nothing.
    throw new Error('[library] relationship predicate collapsed to undefined');
  }

  // Follower-gated content taken off sale when its creator left the org
  // (Codex-2hxff.64) stays for a SUBSCRIBER until their next renewal — the
  // `followers_subscription` arm of `decideContentAccess`. A follow alone is
  // not a payment, so a non-subscribed follower does not keep it. Same
  // subscription predicate as `relationshipPredicate`, plus the period test.
  const offSaleWithinSubscribedPeriod = sql`(${content.offSaleAt} IS NOT NULL
    AND EXISTS (SELECT 1 FROM ${subscriptions}
                WHERE ${subscriptions.userId} = ${userId}
                  AND ${subscriptions.organizationId} = ${content.organizationId}
                  AND ${subscriptions.status} IN (${grantingStatusList})
                  AND ${subscriptions.disputedAt} IS NULL
                  AND ${subscriptions.currentPeriodEnd} > ${asOf}
                  AND ${content.offSaleAt} >= ${subscriptions.currentPeriodStart}))`;

  // In a portal open to them, as the decision has it: in a stage that is still
  // there, of one that is not deleted (`contentInOpenPortal`), or of any when
  // the piece opens only in portals (`contentReachableViaOwnedCourse`).
  const inTheirPortal =
    openCourses.length === 0
      ? sql`false`
      : sql`EXISTS (
          SELECT 1 FROM ${stagePractices}
          INNER JOIN ${courseStages} ON ${courseStages.id} = ${stagePractices.stageId}
          INNER JOIN ${courses} ON ${courses.id} = ${courseStages.courseId}
          WHERE ${stagePractices.contentId} = ${content.id}
            AND ${courseStages.deletedAt} IS NULL
            AND ${onOfferOrKept}
            AND ${inArray(courseStages.courseId, openCourses)}
            AND (${content.courseOnly} OR ${courses.deletedAt} IS NULL)
        )`;
  const notShutInAPortal = sql`(${content.courseOnly} = false OR ${inTheirPortal})`;
  // Being in a portal that holds the piece is a relationship too: somebody who
  // bought one may have stopped following the space, and what they are part-way
  // through in it is still theirs to carry on with.
  const theirs = sql`(${relationshipPredicate} OR ${inTheirPortal})`;

  const buildRelationshipQuery = async (
    bucketAccessType:
      | typeof CONTENT_ACCESS_TYPE.FREE
      | typeof CONTENT_ACCESS_TYPE.FOLLOWERS,
    tag: 'free' | 'followers'
  ) => {
    const conditions = [
      bucketAccessType === CONTENT_ACCESS_TYPE.FREE
        ? eq(content.isFree, true)
        : eq(content.isFollowerGated, true),
      notShutInAPortal,
      // Free content is on offer only while published. Follower-gated content
      // is also on offer to a subscriber while it is off sale within their
      // period (see `offSaleWithinSubscribedPeriod`).
      bucketAccessType === CONTENT_ACCESS_TYPE.FREE
        ? sql`(${content.status} = ${CONTENT_STATUS.PUBLISHED} AND ${theirs})`
        : sql`((${content.status} = ${CONTENT_STATUS.PUBLISHED} AND ${theirs}) OR ${offSaleWithinSubscribedPeriod})`,
      isNull(content.deletedAt),
      sql`${content.organizationId} IS NOT NULL`,
      // Cross-arm exclusion — see `notAcquired`. Defensive here:
      // free/followers items shouldn't be priced, but a flag-flip
      // (paid → free) could create overlap. Keeps the priority contract
      // explicit rather than relying on the flags staying clean.
      notAcquired,
      // Cross-arm exclusion: management orgs are surfaced by queryMembership
      // which returns ALL of an org's content for owners/admins/creators.
      ...(managementOrgIds.length > 0
        ? [
            sql`${content.organizationId} NOT IN (${sql.join(
              managementOrgIds.map((id) => sql`${id}`),
              sql`, `
            )})`,
          ]
        : []),
      ...(input.organizationId
        ? [eq(content.organizationId, input.organizationId)]
        : []),
      ...contentFilters,
      ...progressFilters,
    ];

    const sortClause =
      input.sortBy === 'title'
        ? content.title
        : input.sortBy === 'duration'
          ? sql`COALESCE(${mediaItems.durationSeconds}, 0)`
          : content.createdAt;

    const baseFrom = db
      .select({
        contentId: content.id,
        contentSlug: content.slug,
        contentTitle: content.title,
        contentDescription: content.description,
        contentThumbnailUrl: content.thumbnailUrl,
        contentType: content.contentType,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        mediaDurationSeconds: mediaItems.durationSeconds,
        orgId: content.organizationId,
        orgSlug: organizations.slug,
        contentPublishedAt: content.publishedAt,
        contentBody: content.contentBody,
        contentBodyJson: content.contentBodyJson,
        progressPositionSeconds: videoPlayback.positionSeconds,
        progressDurationSeconds: videoPlayback.durationSeconds,
        progressCompleted: videoPlayback.completed,
        progressUpdatedAt: videoPlayback.updatedAt,
        progressDismissedAt: videoPlayback.dismissedAt,
        progressRestarts: videoPlayback.restarts,
        historyClearedAt: orgVisits.historyClearedAt,
      })
      .from(content)
      .leftJoin(mediaItems, eq(mediaItems.id, content.mediaItemId))
      .leftJoin(organizations, eq(organizations.id, content.organizationId))
      .leftJoin(
        videoPlayback,
        and(
          eq(videoPlayback.contentId, content.id),
          eq(videoPlayback.userId, userId)
        )
      )
      .leftJoin(orgVisits, historyClearedJoin);

    const countQuery = db
      .select({ count: sql<number>`count(*)::int` })
      .from(content)
      .leftJoin(mediaItems, eq(mediaItems.id, content.mediaItemId))
      .leftJoin(
        videoPlayback,
        and(
          eq(videoPlayback.contentId, content.id),
          eq(videoPlayback.userId, userId)
        )
      )
      .where(and(...conditions));

    const dataQuery = baseFrom
      .where(and(...conditions))
      .orderBy(input.sortBy === 'title' ? sortClause : desc(sortClause))
      .limit(input.limit)
      .offset(offset);

    const [countResult, rows] = await Promise.all([countQuery, dataQuery]);

    const items: UserLibraryItem[] = rows.map((row) => ({
      content: {
        id: row.contentId,
        slug: row.contentSlug,
        title: row.contentTitle,
        description: row.contentDescription || '',
        thumbnailUrl: resolvePracticeThumbnail(
          row.contentThumbnailUrl,
          row.mediaThumbnailKey,
          r2PublicUrlBase
        ),
        contentType: row.contentType ?? 'video',
        durationSeconds: row.mediaDurationSeconds ?? 0,
        organizationId: row.orgId,
        organizationSlug: row.orgSlug ?? null,
        publishedAt: toIso(row.contentPublishedAt),
        readingSeconds: libraryReadingSeconds(row),
      },
      accessType: tag,
      purchase: null,
      progress: mapProgress(row),
      historyClearedAt: toIso(row.historyClearedAt),
      // Populated by `attachJourneyProvenance` once the page is final — one
      // lookup for the page beats one per arm.
      journeys: [],
    }));

    return { items, count: countResult[0]?.count ?? 0 };
  };

  const queryFreeRelationship = async () => {
    if (input.accessType !== 'all' && input.accessType !== 'free') {
      return { items: [] as UserLibraryItem[], count: 0 };
    }
    return buildRelationshipQuery(CONTENT_ACCESS_TYPE.FREE, 'free');
  };

  const queryFollowersRelationship = async () => {
    if (input.accessType !== 'all' && input.accessType !== 'followers') {
      return { items: [] as UserLibraryItem[], count: 0 };
    }
    return buildRelationshipQuery(CONTENT_ACCESS_TYPE.FOLLOWERS, 'followers');
  };

  // ── Step 5: Execute all queries in parallel ──────────────────────
  const [
    purchaseResult,
    membershipResult,
    subscriptionResult,
    freeResult,
    followersResult,
  ] = await Promise.all([
    queryPurchased(),
    queryMembership(),
    querySubscription(),
    queryFreeRelationship(),
    queryFollowersRelationship(),
  ]);

  // ── Step 5b: Portal provenance for the FINAL page ────────────────
  //
  // Runs once, on the page that is actually being returned, rather than
  // per-arm: five arms each fetch up to `limit` rows but at most `limit`
  // survive the merge, so joining provenance inside every arm would do up to
  // 5x the work and throw most of it away. One `IN (page ids)` lookup instead.
  //
  // A practice can appear in several portals (`stage_practices` is keyed
  // `(stage_id, content_id)` and a portal has many stages), so this collects
  // ALL of them rather than assuming one. Deleted stages and deleted portals
  // are filtered out — an archived portal must not keep branding a practice.
  const attachJourneyProvenance = async (
    pageItems: UserLibraryItem[]
  ): Promise<UserLibraryItem[]> => {
    if (pageItems.length === 0) return pageItems;

    const contentIds = pageItems.map((i) => i.content.id);
    const rows = await db
      .selectDistinct({
        contentId: stagePractices.contentId,
        courseId: courses.id,
        courseTitle: courses.title,
        courseSlug: courses.slug,
      })
      .from(stagePractices)
      .innerJoin(
        courseStages,
        and(
          eq(courseStages.id, stagePractices.stageId),
          isNull(courseStages.deletedAt)
        )
      )
      .innerJoin(
        courses,
        and(eq(courses.id, courseStages.courseId), isNull(courses.deletedAt))
      )
      .where(and(inArray(stagePractices.contentId, contentIds), onOfferOrKept));

    if (rows.length === 0) return pageItems;

    const byContentId = new Map<string, UserLibraryItem['journeys']>();
    for (const row of rows) {
      const list = byContentId.get(row.contentId);
      const entry = {
        id: row.courseId,
        title: row.courseTitle,
        slug: row.courseSlug,
      };
      if (list) list.push(entry);
      else byContentId.set(row.contentId, [entry]);
    }
    for (const list of byContentId.values()) {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }

    return pageItems.map((item) => {
      const journeys = byContentId.get(item.content.id);
      return journeys ? { ...item, journeys } : item;
    });
  };

  // ── Step 5c: Practice completions for the FINAL page ─────────────
  //
  // When this person marked each practice done (Codex-bvctn), one
  // `IN (page ids)` lookup for the page, as provenance above. Answered as a
  // map: `finishPage` puts the date on the row, and on its progress if any.
  const readPracticeCompletions = async (
    pageItems: UserLibraryItem[]
  ): Promise<ReadonlyMap<string, string>> => {
    if (pageItems.length === 0) return new Map();

    const rows = await db
      .select({
        contentId: practiceCompletions.contentId,
        completedAt: practiceCompletions.completedAt,
      })
      .from(practiceCompletions)
      .where(
        and(
          eq(practiceCompletions.userId, userId),
          inArray(
            practiceCompletions.contentId,
            pageItems.map((i) => i.content.id)
          )
        )
      );

    return new Map(
      rows.map((row) => [row.contentId, row.completedAt.toISOString()])
    );
  };

  // ── Step 5d: Topics for the FINAL page (Codex-4mxee.3.5) ─────────
  //
  // Each piece's topic slugs, one `IN (page ids)` lookup, as provenance
  // above. Filed in its own space only, the rule the studio files by: its
  // org's categories, or a personal piece's creator's own personal ones (a
  // piece moved to another space keeps old join rows that name nothing).
  // Sets `categorySlugs` on each item's own `content` object, which
  // provenance's `{ ...item }` copy shares, so the three run in parallel.
  const attachTopicSlugs = async (
    pageItems: UserLibraryItem[]
  ): Promise<void> => {
    if (pageItems.length === 0) return;

    const rows = await db
      .select({ contentId: contentCategories.contentId, slug: categories.slug })
      .from(contentCategories)
      .innerJoin(content, eq(content.id, contentCategories.contentId))
      .innerJoin(categories, eq(categories.id, contentCategories.categoryId))
      .where(
        and(
          inArray(
            contentCategories.contentId,
            pageItems.map((i) => i.content.id)
          ),
          // `sql`, not and()/or(): those answer `SQL | undefined`, and and()
          // drops an undefined argument silently.
          sql`(${isNull(categories.deletedAt)} and (${eq(categories.organizationId, content.organizationId)} or (${content.organizationId} is null and ${categories.organizationId} is null and ${categories.creatorId} = ${content.creatorId})))`
        )
      )
      .orderBy(asc(categories.sortOrder), asc(categories.name));

    const slugsById = new Map<string, string[]>();
    for (const row of rows) {
      const list = slugsById.get(row.contentId);
      if (list) list.push(row.slug);
      else slugsById.set(row.contentId, [row.slug]);
    }
    for (const { content: item } of pageItems) {
      item.categorySlugs = slugsById.get(item.id) ?? [];
    }
  };

  const finishPage = async (
    pageItems: UserLibraryItem[]
  ): Promise<UserLibraryItem[]> => {
    const [items, doneAt] = await Promise.all([
      attachJourneyProvenance(pageItems),
      readPracticeCompletions(pageItems),
      attachTopicSlugs(pageItems),
    ]);
    return items.map((item) => {
      const practiceCompletedAt = doneAt.get(item.content.id) ?? null;
      return {
        ...item,
        practiceCompletedAt,
        progress: item.progress && { ...item.progress, practiceCompletedAt },
      };
    });
  };

  // ── Step 6: Merge, sort, and paginate ─────────────────────────────
  // Source priority (first-match-wins on overlap):
  //   purchased > membership > subscription > free > followers
  // Cross-arm exclusion clauses already minimise overlap; the explicit
  // dedup-by-contentId step below hardens this contract for future arms.
  const sources = [
    purchaseResult,
    membershipResult,
    subscriptionResult,
    freeResult,
    followersResult,
  ];
  const activeSources = sources.filter((s) => s.count > 0);

  // When a specific accessType filter is applied or only one source has
  // items, the DB already handled pagination — return directly.
  const filteredAccessType =
    input.accessType === 'purchased' ||
    input.accessType === 'membership' ||
    input.accessType === 'subscription' ||
    input.accessType === 'free' ||
    input.accessType === 'followers';

  if (filteredAccessType || activeSources.length <= 1) {
    const result = filteredAccessType
      ? input.accessType === 'purchased'
        ? purchaseResult
        : input.accessType === 'membership'
          ? membershipResult
          : input.accessType === 'subscription'
            ? subscriptionResult
            : input.accessType === 'free'
              ? freeResult
              : followersResult
      : (activeSources[0] ?? purchaseResult);
    return {
      items: await finishPage(result.items),
      pagination: {
        page: input.page,
        limit: input.limit,
        total: result.count,
        totalPages: Math.max(1, Math.ceil(result.count / input.limit)),
      },
    };
  }

  // Multiple sources have items — merge sort (each fetched with LIMIT/OFFSET
  // from their own source, so we merge and trim to page size). Cross-arm
  // exclusion clauses (`NOT IN purchases`, `NOT IN management orgs`, etc.)
  // already make arms disjoint at the DB layer, so summed counts are honest.
  // The dedup pass below preserves the priority contract defensively for
  // any future arm that forgets an exclusion clause.
  const totalCount = sources.reduce((sum, s) => sum + s.count, 0);
  const seen = new Set<string>();
  const dedupedItems: UserLibraryItem[] = [];
  for (const source of sources) {
    for (const item of source.items) {
      if (seen.has(item.content.id)) continue;
      seen.add(item.content.id);
      dedupedItems.push(item);
    }
  }

  if (input.sortBy === 'title') {
    dedupedItems.sort((a, b) => a.content.title.localeCompare(b.content.title));
  } else if (input.sortBy === 'duration') {
    dedupedItems.sort(
      (a, b) =>
        (b.content.durationSeconds ?? 0) - (a.content.durationSeconds ?? 0)
    );
  } else {
    dedupedItems.sort((a, b) => {
      const dateA = a.purchase?.purchasedAt ?? '';
      const dateB = b.purchase?.purchasedAt ?? '';
      return dateB.localeCompare(dateA);
    });
  }

  // Trim to page size (each source may have returned up to limit items)
  const items = await finishPage(dedupedItems.slice(0, input.limit));

  return {
    items,
    pagination: {
      page: input.page,
      limit: input.limit,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / input.limit)),
    },
  };
}
