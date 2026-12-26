/**
 * CourseJourneyService (Codex-2pryk · Round-D · Codex-776gg · SPEC §11 / §14).
 *
 * The MEMBER-SURFACE read side of a course — everything the dashboard and the
 * in-course player need AFTER entitlement is decided. This is deliberately
 * separate from:
 *   - the entitlement DECISION (`ContentAccessService.canEnterCourse` / `canView`),
 *   - the streaming URL mint (`ContentAccessService.getStreamingUrl`),
 *   - the monetization OFFER (`CourseAccessService.getCourseOffer`).
 *
 * It owns only the curriculum + progress projections (SPEC §11):
 *   - {@link getCourseBySlug}       — resolve a course summary from (orgId, slug).
 *   - {@link getCourseDashboard}    — enrollment + ordered stages + the
 *     `practice_completions ⋈ stage_practices` rollup scoped to the user.
 *   - {@link getInCoursePractice}   — one practice + the ordered playlist +
 *     server-known completions + resume position (the signed stream URL is
 *     composed by the route via `ContentAccessService`, the single signing
 *     authority — this service NEVER signs).
 *   - {@link recordPracticeCompletion} — idempotent completion write (the
 *     `uq_practice_completion_user_content` index makes a repeat a no-op).
 *
 * Reads are per-request, user-scoped, and never cross-user cached (HARDENING §E).
 * The routes gate the dashboard/practice reads on `canEnterCourse` upstream, so
 * this service composes the shapes and does NOT re-run the entitlement decision.
 */

import {
  CONTENT_STATUS,
  closesWhenInPortal,
  isContentReleased,
  leavesLibraryOnSave,
  MEDIA_TYPES,
  ORGANIZATION_TEAM_ROLES,
} from '@codex/constants';
import { articleReadingSeconds } from '@codex/content';
import {
  practiceOnOffer,
  scopedNotDeleted,
  stageOnOffer,
} from '@codex/database';
import type { CourseGuide } from '@codex/database/schema';
import {
  content,
  courseEnrollments,
  courseStages,
  courses,
  courseTestimonials,
  landingPages,
  mediaItems,
  organizationMemberships,
  organizations,
  practiceCompletions,
  stagePractices,
  videoPlayback,
} from '@codex/database/schema';
import type { OrphanedFileService } from '@codex/image-processing';
import {
  droppedPageImageKeys,
  pageIdOfPageImageKey,
  pageImageObjectKeys,
  recordOrphansOrLog,
  stagePictureFiles,
} from '@codex/image-processing';
import {
  BaseService,
  ConflictError,
  ForbiddenError,
  InternalServiceError,
  NotFoundError,
  PreconditionFailedError,
  type ServiceConfig,
  ValidationError,
} from '@codex/service-errors';
import type {
  BrandTokenOverrides,
  CompletionSource,
  ContentCourseLink,
  ContentCourseLinks,
  ContentPortalUse,
  ContentPortalUses,
  CourseCardSummary,
  CourseDashboardData,
  CourseOfferCache,
  CourseSellPreview,
  CourseSellPreviewClip,
  CoverEngraving,
  EditorCurriculum,
  EditorPracticeView,
  EditorStageView,
  EnrolledCourseProgress,
  EnrolledCourseSummary,
  EnrolledJourneyCard,
  InCoursePracticeData,
  JourneyCardView,
  JourneyCoursePage,
  JourneyCourseSummary,
  JourneyEnrollment,
  JourneyFilmsAttached,
  JourneyListItem,
  JourneyNextPractice,
  JourneyPageRecord,
  JourneyPractice,
  JourneyProgressStatus,
  JourneySellMedia,
  JourneyStage,
  JourneyStageView,
  JourneyTestimonialView,
  PageOffer,
  PageSection,
  PageSeo,
  PageStatus,
  PlaylistEntry,
  PortalEntry,
  PortalPracticeNames,
  PortalWorldId,
  PracticeCompletionRecord,
  PracticeContentType,
  PracticeTick,
  SectionDesign,
} from '@codex/shared-types';
import {
  coverEngravingKeys,
  isPortalWorldId,
  PAGE_STYLE_IDS,
  readCoverEngraving,
} from '@codex/validation';
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { CourseMediaDeletedError, type CourseMediaSlot } from '../errors';
import { previewLength } from '../preview-length';
import {
  type DisputeHold,
  resolveCourseDisputePauses,
} from './content-access/access-decision';
import {
  hasCourseEntitlement,
  resolveCourseEntitlementsBatch,
} from './content-access/entitlements-resolver';
import {
  assertCourseCreatorCanBePaid,
  courseEarnsMoney,
} from './course-payouts';
import {
  loadNextPractices,
  loadPieceTopics,
  loadPortalTierIds,
  loadPortalTopicSlugs,
  type NextPracticeRow,
  type PickedNextPractice,
} from './journey-card-fields';
import { onOfferOrKeptBy } from './kept-practices';
import { pageRevision } from './page-revision';
import { touchPortalActivity } from './portal-activity';
import {
  addressLeadsElsewhere,
  keepAddress,
  keepPublicAddresses,
  movedAddress,
} from './portal-addresses';
import { settleFinishedPortals, unfinishPortals } from './portal-finished';
import { onThePath, pageAnswers, portalsOffering } from './portal-path';
import {
  type PortalPictureTarget,
  readPortalPicture,
  type StoredPortalPicture,
  writePortalPicture,
} from './portal-pictures';
import { practiceNamesOfPortals } from './portal-practice-names';
import { resolvePracticeThumbnail } from './practice-thumbnail';
import { findPreviewOnlyMedia, fullFilmEligible } from './sales-films';

/**
 * Narrow a stored `content.contentType` varchar to the practice union. The DB
 * CHECK (`content_type IN ('video','audio','written')`) guarantees one of these;
 * fall back to `'video'` for any legacy/unexpected value (mirrors the library
 * aggregation's defensive default rather than throwing on a read path).
 */
function toPracticeContentType(value: string | null): PracticeContentType {
  return value === 'audio' || value === 'written' ? value : 'video';
}

/** What {@link closesWhenInPortal} reads of a piece. */
const ACCESS_FLAG_COLUMNS = {
  courseOnly: content.courseOnly,
  isPurchasable: content.isPurchasable,
  isTierGated: content.isTierGated,
  isFollowerGated: content.isFollowerGated,
  isTeamOnly: content.isTeamOnly,
};

/**
 * A stage's own media item (`course_stages.media_id`), for the ON clause of a
 * left join: a deleted item lends no picture and never drops its stage, as a
 * practice's media does (Codex-4mxee.3.4).
 */
function stageMediaJoin() {
  return and(
    eq(mediaItems.id, courseStages.mediaId),
    isNull(mediaItems.deletedAt)
  );
}

/**
 * A portal found by a search (Codex-4mxee.3.5): its title, a live stage's
 * name or a published practice's title holds `q`, case-insensitively. Each
 * EXISTS is correlated on the outer query's `courses` row, so only this
 * portal's stages and practices are looked at. `q` is escaped for ILIKE (the
 * backslash first, then `%` and `_`), so each matches only itself. Raw `sql`,
 * never drizzle's `or()`, which is typed `SQL | undefined`: `and()` would drop
 * a lost condition silently and answer every portal.
 */
function portalMatchesSearch(q: string): SQL {
  const pattern = `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
  return sql`(${landingPages.title} ILIKE ${pattern} OR EXISTS (SELECT 1 FROM ${courseStages} WHERE ${courseStages.courseId} = ${courses.id} AND ${stageOnOffer()} AND ${courseStages.name} ILIKE ${pattern}) OR EXISTS (SELECT 1 FROM ${stagePractices} INNER JOIN ${courseStages} ON ${courseStages.id} = ${stagePractices.stageId} AND ${courseStages.deletedAt} IS NULL AND ${practiceOnOffer()} INNER JOIN ${content} ON ${content.id} = ${stagePractices.contentId} AND ${content.status} = ${CONTENT_STATUS.PUBLISHED} AND ${content.deletedAt} IS NULL WHERE ${courseStages.courseId} = ${courses.id} AND ${content.title} ILIKE ${pattern}))`;
}

/** A portal's picked next practice on the wire, or null (Codex-4mxee.3.4). */
function toNextPractice(
  picked: PickedNextPractice<NextPracticeRow> | undefined
): JourneyNextPractice | null {
  if (!picked) return null;
  const { practice, stage } = picked;
  return {
    contentId: practice.contentId,
    slug: practice.slug,
    title: practice.title,
    contentType: toPracticeContentType(practice.contentType),
    durationSeconds: practice.durationSeconds ?? null,
    stageId: stage.id,
    stageName: stage.name,
    stageNumber: stage.number,
  };
}

/**
 * Narrow a stored `content.status` varchar to the shared {@link PageStatus}
 * union. The DB CHECK guarantees one of these; fall back to `'draft'` for any
 * legacy/unexpected value (defensive, mirrors {@link toPracticeContentType}).
 */
function toPageStatus(value: string | null): PageStatus {
  return value === 'published' || value === 'archived' ? value : 'draft';
}

/** Where a piece sits in one course: {@link ContentCourseLink}'s place fields. */
type CoursePlace = Pick<ContentCourseLink, 'stage' | 'position' | 'total'>;

/**
 * Resolve a stored `courses.coverImageKey` to its public CDN URL (Codex-eqh0z).
 *
 * Same raw-key → CDN-URL convention as `resolveCategoryCoverUrl` in
 * `content-api/routes/category-cover-url.ts`: `ImageProcessingService.
 * processCourseCover` writes `{sm,md,lg}.webp` under the base key, and cards
 * serve the `md` variant. The base is env-owned, so the ROUTE supplies it and
 * the service resolves — the same split `getCourseSellPreview` already uses.
 *
 * Returns null when there is no cover OR no configured base, so a client never
 * receives a raw R2 key and never receives a half-formed URL. A null cover is a
 * legitimate state: the card renders its typographic fallback.
 */
function resolveCourseCoverUrl(
  coverImageKey: string | null | undefined,
  r2PublicUrlBase: string | undefined
): string | null {
  return coverImageKey && r2PublicUrlBase
    ? `${r2PublicUrlBase}/${coverImageKey}/md.webp`
    : null;
}

/** The drawings of one portal's cover: which portal, which cover, which word. */
interface CoverDrawing {
  courseId: string;
  coverImageKey: string;
  word: string;
}

/** The drawings a course row names, or null when its cover has none. */
function drawingOf(
  courseId: string,
  row: { coverImageKey: string | null; coverEngraving: string | null }
): CoverDrawing | null {
  const { coverImageKey, coverEngraving } = row;
  return coverImageKey && coverEngraving
    ? { courseId, coverImageKey, word: coverEngraving }
    : null;
}

/** Drawings of a cover the portal no longer has. */
const COVER_CHANGED =
  'The cover has changed since this was drawn. Draw it again.';

/**
 * Resolve a cover's two drawings to their public CDN URLs, by the convention
 * of {@link resolveCourseCoverUrl}: null when it has not been drawn, when it
 * has no cover, or with no configured base. Both addresses, never one.
 */
function resolveCoverEngraving(
  row:
    | { coverImageKey?: string | null; coverEngraving?: string | null }
    | undefined,
  r2PublicUrlBase: string | undefined
): CoverEngraving | null {
  const drawn = readCoverEngraving(row?.coverEngraving);
  if (!drawn || !row?.coverImageKey || !row.coverEngraving || !r2PublicUrlBase)
    return null;
  const keys = coverEngravingKeys(row.coverImageKey, row.coverEngraving);
  return {
    paper: `${r2PublicUrlBase}/${keys.paper}`,
    dark: `${r2PublicUrlBase}/${keys.dark}`,
    inks: drawn.inks,
  };
}

/**
 * Resolve a stored `courses.heroImageKey` to its public CDN URL (Codex-490z7,
 * contract amendment A32).
 *
 * Same raw-key → CDN-URL convention as {@link resolveCourseCoverUrl}, with ONE
 * difference: the hero serves the **lg** variant, not `md`. A cover fills a card;
 * a hero paints edge to edge, and handing a 400px image to a full-bleed section
 * is visibly soft. `ImageProcessingService.processCourseHero` writes {sm,md,lg}
 * under the base key and returns the `lg` URL for exactly this reason.
 *
 * Returns null when there is no uploaded hero OR no configured base, so a client
 * never receives a raw R2 key and never a half-formed URL. A null hero is a
 * legitimate state — A32's chain then falls through to `heroMediaId`'s poster
 * frame and finally to the section's synthetic plate.
 */
function resolveCourseHeroUrl(
  heroImageKey: string | null | undefined,
  r2PublicUrlBase: string | undefined
): string | null {
  return heroImageKey && r2PublicUrlBase
    ? `${r2PublicUrlBase}/${heroImageKey}/lg.webp`
    : null;
}

/**
 * Resolve a stored `courses.signatureImageKey` to its public CDN URL
 * (Codex-wqxv4's named-slot half).
 *
 * Same raw-key → CDN-URL convention as {@link resolveCourseCoverUrl} and
 * {@link resolveCourseHeroUrl}. The variant is **md**: `GuideSection` sizes the
 * mark by HEIGHT off the heading scale with `width: auto`, which puts a wide
 * signature around 200–400 CSS px, so `sm` is soft on retina and `lg` is 800px
 * for a mark never painted that wide. `ImageProcessingService.
 * processCourseSignature` writes {sm,md,lg} under the base key and returns `md`
 * for exactly this reason.
 *
 * Returns null when there is no uploaded signature OR no configured base, so a
 * client never receives a raw R2 key and never a half-formed URL. Null is a
 * legitimate state: the letter then signs off with its typeset name alone.
 */
function resolveCourseSignatureUrl(
  signatureImageKey: string | null | undefined,
  r2PublicUrlBase: string | undefined
): string | null {
  return signatureImageKey && r2PublicUrlBase
    ? `${r2PublicUrlBase}/${signatureImageKey}/md.webp`
    : null;
}

/**
 * Which films the streamed sell preview can carry, from the course's own
 * columns (Codex-61zsk.40). ONE-SIDED: it applies the gates
 * {@link CourseJourneyService.getCourseSellPreview} applies before resolving
 * anything (the media ref set, the course PUBLISHED, a CDN base configured), and
 * nothing it would need a `media_items` join for. So a `false` is certain and a
 * `true` is a promise the stream can still break (a preview never transcoded).
 * See `JourneyFilmsAttached`.
 */
function resolveFilmsAttached(
  course: {
    status: string;
    introVideoMediaId: string | null;
    previewVideoMediaId: string | null;
    heroMediaId: string | null;
  },
  r2PublicUrlBase: string | undefined
): JourneyFilmsAttached {
  const servable =
    course.status === CONTENT_STATUS.PUBLISHED && Boolean(r2PublicUrlBase);
  return {
    intro: servable && course.introVideoMediaId !== null,
    reel: servable && course.previewVideoMediaId !== null,
    hero: servable && course.heroMediaId !== null,
  };
}

/**
 * The world a portal's page chose (`landing_pages.design.world`,
 * Codex-4mxee.10.3), read on the same row each card read already joins. A
 * column expression, not the whole `design` bag, so a card list never ships
 * every page's look. NULL when the page chose none (or, on a left join,
 * there is no page).
 */
const pageWorld = sql<string | null>`(${landingPages.design} ->> 'world')`;

/**
 * Whether the page says its cover carries its own lettering
 * (`landing_pages.design.lettered`, Codex-4mxee.10.2): true only for a stored
 * JSON `true` (the save refuses anything but a boolean); false when unset or,
 * on a left join, there is no page.
 */
const pageLettered = sql<boolean>`coalesce((${landingPages.design} -> 'lettered') = 'true'::jsonb, false)`;

/** A stored world the platform knows, else null (which reads as Mist). */
function readPortalWorld(value: string | null): PortalWorldId | null {
  return isPortalWorldId(value) ? value : null;
}

/**
 * Whether a stored page `design` is the page kit's: a v2 Style id under
 * `style`. Anything else — the legacy axes object, or NULL from before the
 * column existed — is a legacy row.
 */
function isPageKitDesign(design: unknown): boolean {
  if (typeof design !== 'object' || design === null) return false;
  const style: unknown = (design as { style?: unknown }).style;
  return (PAGE_STYLE_IDS as readonly unknown[]).includes(style);
}

/**
 * The most page images one save may nominate for cleanup. A save that drops
 * more nominates the first this many and logs the rest, which then stay in R2:
 * the safe direction for a bound whose job is to keep any one page from
 * flooding the orphan queue every tenant's cleanup shares.
 */
const MAX_PAGE_IMAGES_NOMINATED_PER_SAVE = 100;

/**
 * How far somebody is in a portal, for every card of it. Finished stays
 * finished when practices are added later, so it can be `completed` with one
 * still to do; and one with everything done is `completed` before its day is
 * written (`portal-finished.ts`).
 */
function progressStatus(
  finishedOn: Date | null,
  done: number,
  total: number
): JourneyProgressStatus {
  if (finishedOn || (total > 0 && done >= total)) return 'completed';
  return done > 0 ? 'in-progress' : 'not-started';
}

/**
 * Summarise the member-library journey-card rollup from the SAME curriculum +
 * completion shapes the dashboard uses (`practice_completions ⋈ stage_practices`,
 * SPEC §11). Flattens the curriculum in course order (stage → practice
 * `sortOrder`) so `nextPractice*` is the first incomplete step to resume.
 */
function rollUpEnrollment(
  stages: readonly JourneyStage[],
  completions: readonly PracticeCompletionRecord[],
  finishedOn: Date | null
): EnrolledCourseProgress {
  const completedIds = new Set(completions.map((c) => c.contentId));
  const ordered = [...stages]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((s) => [...s.practices].sort((a, b) => a.sortOrder - b.sortOrder));

  const total = ordered.length;
  const done = ordered.filter((p) => completedIds.has(p.contentId)).length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  const status = progressStatus(finishedOn, done, total);

  const next = ordered.find((p) => !completedIds.has(p.contentId)) ?? null;
  // ISO-8601 strings sort lexicographically, so a string max == the latest date.
  const lastCompletedAt = completions.reduce<string | null>(
    (max, c) => (max === null || c.completedAt > max ? c.completedAt : max),
    null
  );

  return {
    done,
    total,
    percent,
    status,
    lastCompletedAt,
    nextPracticeSlug: next?.slug ?? null,
    nextPracticeTitle: next?.title ?? null,
  };
}

/**
 * Adds ONE optional field over the base config: an orphan-record PRODUCER for
 * the media-api `OrphanedFileCleanupDO` sweep (Codex-61zsk.10), mirroring how
 * `ImageProcessingService` takes the same dependency. Optional because most
 * call sites (every read, every write that isn't `saveJourneyPage`) never
 * touch it — only `saveJourneyPage`'s page-image orphan scan does.
 */
/** A course's sell-media slots as `cascadeCourseFromPage` reads them. */
interface CourseSellMediaSlots {
  introVideoMediaId: string | null;
  previewVideoMediaId: string | null;
  guideVideoMediaId: string | null;
  heroMediaId: string | null;
  guide: CourseGuide | null;
}

interface CourseJourneyServiceConfig extends ServiceConfig {
  orphanedFileService?: OrphanedFileService;
  /**
   * A course's price is in its offer: {@link updateJourneyOffer} bumps it
   * once it has committed (Codex-4mxee.10.18 step 8). Every builder says
   * which: `undefined` bumps nothing (a unit test).
   */
  offers: CourseOfferCache | undefined;
}

export class CourseJourneyService extends BaseService {
  private orphanedFileService?: OrphanedFileService;
  private readonly offers: CourseOfferCache | undefined;

  constructor(config: CourseJourneyServiceConfig) {
    super(config);
    this.orphanedFileService = config.orphanedFileService;
    this.offers = config.offers;
  }

  /**
   * The transaction-capable WS client. The registry injects `getSharedDb()` (the
   * WS driver) as `this.db`, but `BaseService.db`'s static type doesn't expose the
   * full interactive-transaction signature — this narrow getter recovers it for
   * the create/save write paths (mirrors `CourseAccessService.txDb`), avoiding an
   * `as any` blast at each call site.
   */
  private get txDb(): typeof import('@codex/database').dbWs {
    return this.db as typeof import('@codex/database').dbWs;
  }

  /**
   * Resolve the public course summary for `(organizationId, slug)`. Scoped to
   * PUBLISHED, non-deleted courses (member/public surface). Returns `null` when
   * no such course exists — the route maps that to `{ data: null }`.
   *
   * `withdrawn` finds one that was published and is not now, instead. Only for
   * a caller that then asks `canEnterCourse` (Codex-ew28o): the public is never
   * told what a creator took down.
   */
  async getCourseBySlug(
    organizationId: string,
    slug: string,
    { withdrawn = false }: { withdrawn?: boolean } = {}
  ): Promise<JourneyCourseSummary | null> {
    try {
      const [row] = await this.db
        .select({
          id: courses.id,
          slug: courses.slug,
          title: courses.title,
          organizationSlug: organizations.slug,
        })
        .from(courses)
        .leftJoin(organizations, eq(organizations.id, courses.organizationId))
        .where(
          and(
            eq(courses.organizationId, organizationId),
            eq(courses.slug, slug),
            withdrawn
              ? isNotNull(courses.publishedAt)
              : eq(courses.status, CONTENT_STATUS.PUBLISHED),
            isNull(courses.deletedAt)
          )
        )
        .limit(1);

      if (!row) return null;
      return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        organizationSlug: row.organizationSlug ?? null,
      };
    } catch (error) {
      this.handleError(error, 'getCourseBySlug');
    }
  }

  /**
   * Where a portal that has left this address is now, or null. Asked only when
   * nothing answers at the address itself. A portal that is off every list is
   * told only to somebody who may enter it, as {@link getCourseBySlug} is.
   */
  async getMovedAddress(
    organizationId: string,
    slug: string,
    userId: string | null
  ): Promise<{ slug: string } | null> {
    try {
      const moved = await movedAddress(this.db, organizationId, slug);
      if (!moved) return null;
      const told =
        moved.open ||
        (userId !== null &&
          (await hasCourseEntitlement(this.db, userId, moved.courseId)));
      return told ? { slug: moved.slug } : null;
    } catch (error) {
      this.handleError(error, 'getMovedAddress');
    }
  }

  /**
   * Resolve the PUBLISHED course(s) that include a content item as a practice —
   * the standalone content page's journey cross-link (Codex-2pryk.3.10, F19/F20).
   *
   * Walks `stage_practices → course_stages → courses` for `contentId`, scoped to
   * PUBLISHED, non-deleted courses whose stage is non-deleted. Fully PUBLIC: NO
   * `canView` / entitlement gate — it reveals only published-course public chrome
   * (title/slug/org), never body or stream, so it is safe to serve anonymously
   * (mirrors {@link getCourseBySlug} / the public sales-page reads). A practice
   * can appear in several stages of the same course, so rows are deduped by
   * course id. Returns `{ courses: [] }` when the item belongs to no published
   * course (→ the FE omits the cross-link).
   *
   * Each course also carries its cover and where the piece sits in it
   * (Codex-4mxee.9, the piece page's portal rows), from
   * {@link loadContentPlaces}, and what it takes as the portal card says it
   * (its price and the tiers that include it, {@link loadPortalTierIds}).
   * Still nothing per viewer: whether it is open to you is the page's call.
   */
  async getContentCourses(
    contentId: string,
    /** Env-owned; resolves each course's cover. Omitted → no covers. */
    r2PublicUrlBase?: string
  ): Promise<ContentCourseLinks> {
    try {
      const rows = await this.db
        .select({
          id: courses.id,
          slug: courses.slug,
          title: courses.title,
          organizationSlug: organizations.slug,
          organizationId: courses.organizationId,
          coverImageKey: courses.coverImageKey,
          coverEngraving: courses.coverEngraving,
          priceCents: courses.priceCents,
        })
        .from(stagePractices)
        .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
        .innerJoin(courses, eq(courses.id, courseStages.courseId))
        .leftJoin(organizations, eq(organizations.id, courses.organizationId))
        .where(
          and(
            eq(stagePractices.contentId, contentId),
            isNull(courseStages.deletedAt),
            practiceOnOffer(),
            eq(courses.status, CONTENT_STATUS.PUBLISHED),
            isNull(courses.deletedAt)
          )
        )
        .orderBy(asc(courses.title));

      // Dedup by course id (a practice may sit in >1 stage of one course),
      // preserving the first title-ordered occurrence for deterministic output.
      const byId = new Map<string, (typeof rows)[number]>();
      for (const row of rows) {
        if (!byId.has(row.id)) byId.set(row.id, row);
      }
      if (byId.size === 0) return { courses: [] };

      // A piece's courses share its org (the space guard practices are added
      // under), but the grant loader is per org, so group rather than assume.
      const idsByOrg = new Map<string, string[]>();
      for (const row of byId.values()) {
        const ids = idsByOrg.get(row.organizationId);
        if (ids) ids.push(row.id);
        else idsByOrg.set(row.organizationId, [row.id]);
      }
      const [places, ...grants] = await Promise.all([
        this.loadContentPlaces([...byId.keys()], contentId),
        ...[...idsByOrg].map(([orgId, ids]) =>
          loadPortalTierIds(this.db, orgId, ids)
        ),
      ]);
      const tierIds = new Map(grants.flatMap((grant) => [...grant]));
      return {
        courses: [...byId.values()].map((row) => {
          const place = places.get(row.id);
          return {
            id: row.id,
            slug: row.slug,
            title: row.title,
            organizationSlug: row.organizationSlug ?? null,
            coverImageUrl: resolveCourseCoverUrl(
              row.coverImageKey,
              r2PublicUrlBase
            ),
            coverEngraving: resolveCoverEngraving(row, r2PublicUrlBase),
            stage: place?.stage ?? null,
            position: place?.position ?? null,
            total: place?.total ?? 0,
            priceCents: row.priceCents,
            includedInTierIds: tierIds.get(row.id) ?? [],
          };
        }),
      };
    } catch (error) {
      this.handleError(error, 'getContentCourses');
    }
  }

  /**
   * Where a piece sits in each of a set of courses, counted as the course's
   * public page counts its curriculum ({@link loadPublicStages}): live
   * (non-deleted) stages by `sortOrder`, each holding its PUBLISHED,
   * non-deleted practices by `stage_practices.sortOrder`. `total` is the
   * member's progress denominator ({@link loadCurriculumCounts}), and
   * `stage` and `position` are the piece's first place in that order. So a
   * draft practice or a deleted stage never moves them, and a deleted stage's
   * name never shows. A piece that is not itself a published practice there
   * has no place, only the total. A course with no live stage is absent.
   */
  private async loadContentPlaces(
    courseIds: string[],
    contentId: string
  ): Promise<Map<string, CoursePlace>> {
    const rows = await this.db
      .select({
        courseId: courseStages.courseId,
        stageId: courseStages.id,
        stageName: courseStages.name,
        // Null when the stage holds no practice, or this one is a draft or
        // deleted (the ON clause): the row then counts its stage, not a
        // practice.
        practiceId: content.id,
      })
      .from(courseStages)
      .leftJoin(
        stagePractices,
        and(eq(stagePractices.stageId, courseStages.id), practiceOnOffer())
      )
      .leftJoin(
        content,
        and(
          eq(content.id, stagePractices.contentId),
          eq(content.status, CONTENT_STATUS.PUBLISHED),
          isNull(content.deletedAt)
        )
      )
      .where(and(inArray(courseStages.courseId, courseIds), stageOnOffer()))
      .orderBy(
        asc(courseStages.courseId),
        asc(courseStages.sortOrder),
        asc(stagePractices.sortOrder),
        asc(stagePractices.contentId)
      );

    const walks = new Map<string, CoursePlace & { stages: Set<string> }>();
    for (const row of rows) {
      let walk = walks.get(row.courseId);
      if (!walk) {
        walk = { stages: new Set(), stage: null, position: null, total: 0 };
        walks.set(row.courseId, walk);
      }
      // Rows come in stage order, so the set's size is the stage's number.
      walk.stages.add(row.stageId);
      if (row.practiceId === null) continue;
      walk.total += 1;
      if (row.practiceId === contentId && walk.position === null) {
        walk.position = walk.total;
        walk.stage = { number: walk.stages.size, name: row.stageName };
      }
    }
    return walks;
  }

  /**
   * The portals a creator's own piece is a practice in, for its editor
   * (Codex-a6ofh.2.5, mockup W5): any status but deleted, so a draft portal
   * counts, through stages that are not deleted, in the piece's own org (the
   * space guard practices are added under), while the creator is on its
   * team, active and in a team role: one who has left keeps the piece, not a
   * view of the org's drafts, and coming back as an audience member (a
   * subscriber, which reactivates the same row) does not bring that view
   * back. Empty for a piece that is not the creator's, or has no org: a
   * course always has one. `inPortal` still says when their piece is held by
   * a portal they may not see, and nothing more about it (Codex-ttb4s).
   *
   * A course may have more than one page (a duplicate copies its subject):
   * it is named and linked by its published one, else its oldest, so two
   * reads always agree.
   */
  async getContentPortalUses(
    contentId: string,
    creatorId: string
  ): Promise<ContentPortalUses> {
    try {
      // The stage's place among its course's stages, from 1. The peer
      // stages are aliased, so the outer `course_stages` is this row's.
      const stageNumber = sql<number>`(
        select count(*)::int from course_stages peer
        where peer.course_id = ${courseStages.courseId}
          and peer.deleted_at is null
          and peer.retired_at is null
          and peer.sort_order <= ${courseStages.sortOrder}
      )`;
      const held = this.db
        .select({ courseId: courseStages.courseId })
        .from(stagePractices)
        .innerJoin(content, eq(content.id, stagePractices.contentId))
        .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
        .innerJoin(courses, eq(courses.id, courseStages.courseId))
        .where(
          and(
            eq(stagePractices.contentId, contentId),
            scopedNotDeleted(content, creatorId),
            isNull(courseStages.deletedAt),
            practiceOnOffer(),
            isNull(courses.deletedAt)
          )
        )
        .limit(1);
      const seen = this.db
        .select({
          courseId: courses.id,
          courseTitle: courses.title,
          pageId: landingPages.id,
          pageTitle: landingPages.title,
          stageNumber,
        })
        .from(stagePractices)
        .innerJoin(content, eq(content.id, stagePractices.contentId))
        .innerJoin(
          organizationMemberships,
          and(
            eq(organizationMemberships.userId, creatorId),
            eq(organizationMemberships.organizationId, content.organizationId),
            eq(organizationMemberships.status, 'active'),
            inArray(organizationMemberships.role, ORGANIZATION_TEAM_ROLES)
          )
        )
        .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
        .innerJoin(courses, eq(courses.id, courseStages.courseId))
        .leftJoin(
          landingPages,
          and(
            eq(landingPages.subjectId, courses.id),
            eq(landingPages.subjectType, 'course'),
            eq(landingPages.organizationId, courses.organizationId),
            isNull(landingPages.deletedAt)
          )
        )
        .where(
          and(
            eq(stagePractices.contentId, contentId),
            scopedNotDeleted(content, creatorId),
            isNull(courseStages.deletedAt),
            practiceOnOffer(),
            isNull(courses.deletedAt),
            eq(courses.organizationId, content.organizationId)
          )
        )
        // Each course's rows start with the page it is named by, whose first
        // row the map below keeps.
        .orderBy(
          asc(courses.title),
          asc(courses.id),
          desc(sql`(${landingPages.status} = 'published')`),
          asc(landingPages.createdAt),
          asc(landingPages.id),
          asc(courseStages.sortOrder)
        );
      const [rows, [holder]] = await Promise.all([seen, held]);

      const byCourse = new Map<string, ContentPortalUse>();
      for (const row of rows) {
        const use = byCourse.get(row.courseId) ?? {
          courseId: row.courseId,
          pageId: row.pageId,
          title: row.pageTitle ?? row.courseTitle,
          stageNumbers: [],
        };
        if (!use.stageNumbers.includes(row.stageNumber)) {
          use.stageNumbers.push(row.stageNumber);
        }
        byCourse.set(row.courseId, use);
      }
      return { uses: [...byCourse.values()], inPortal: holder !== undefined };
    } catch (error) {
      this.handleError(error, 'getContentPortalUses');
    }
  }

  /**
   * Resolve the PUBLIC course sales page for `(organizationId, slug)` — the
   * awaited shell of the WP-3 sell surface (SPEC §4/§5). This is a fully PUBLIC
   * read: NO `canView` / entitlement gate (HARDENING §E course-sell row). Scoped
   * to a PUBLISHED, non-deleted landing page whose subject is a PUBLISHED,
   * non-deleted course in the SAME org. Returns `null` when no such page exists
   * (→ the route maps that to `{ data: null }` → the load throws 404).
   *
   * The streamed sell-preview media is a separate read ({@link getCourseSellPreview})
   * so first paint / SEO never blocks on R2/CDN resolution.
   */
  async getCoursePage(
    organizationId: string,
    slug: string,
    // Env-owned, so the ROUTE supplies it and the service resolves — the same
    // split `getCourseSellPreview` and `listPublishedCourses` already use. Omit
    // it and the page simply reports no cover (and emits no `og:image`).
    r2PublicUrlBase?: string
  ): Promise<JourneyCoursePage | null> {
    try {
      // 1. The published landing page by org-scoped slug (partial-unique index).
      const [pageRow] = await this.db
        .select({
          id: landingPages.id,
          organizationId: landingPages.organizationId,
          publishedAt: landingPages.publishedAt,
          pageType: landingPages.pageType,
          slug: landingPages.slug,
          title: landingPages.title,
          status: landingPages.status,
          subjectType: landingPages.subjectType,
          subjectId: landingPages.subjectId,
          brandOverrides: landingPages.brandOverrides,
          sections: landingPages.sections,
          design: landingPages.design,
          seo: landingPages.seo,
        })
        .from(landingPages)
        .where(
          and(
            eq(landingPages.organizationId, organizationId),
            eq(landingPages.slug, slug),
            // Off sale, the portal's own page alone, which was out once: a
            // second page of the same course is a draft of its creator's, at
            // an address of its own.
            sql`(${landingPages.status} = ${CONTENT_STATUS.PUBLISHED} OR ${landingPages.publishedAt} IS NOT NULL AND EXISTS (SELECT 1 FROM ${courses} WHERE ${courses.id} = ${landingPages.subjectId} AND ${courses.slug} = ${landingPages.slug} AND ${courses.saleEndedAt} IS NOT NULL AND ${courses.deletedAt} IS NULL))`,
            isNull(landingPages.deletedAt)
          )
        )
        .limit(1);

      if (!pageRow) return null;

      // A course-sell page must bind a course subject (validated here, not by an
      // FK — HARDENING §C polymorphic subject). Anything else has no curriculum.
      if (pageRow.subjectType !== 'course' || !pageRow.subjectId) return null;

      // 2. The subject course — PUBLISHED, non-deleted, and space-scoped to the
      //    SAME org as the page (guards a cross-org subjectId).
      const [courseRow] = await this.db
        .select({
          id: courses.id,
          slug: courses.slug,
          title: courses.title,
          kicker: courses.kicker,
          lede: courses.lede,
          status: courses.status,
          priceCents: courses.priceCents,
          coverImageKey: courses.coverImageKey,
          coverEngraving: courses.coverEngraving,
          // A32 (Codex-490z7): the UPLOADED hero still, joined onto the
          // AWAITED envelope for the same reason `coverImageKey` is — see
          // `course.heroImageUrl` below (Codex-61zsk.6 · WP-6).
          heroImageKey: courses.heroImageKey,
          // Codex-61zsk.40: the three film refs, read as presence only, so
          // the awaited envelope can say which films the stream can carry.
          introVideoMediaId: courses.introVideoMediaId,
          previewVideoMediaId: courses.previewVideoMediaId,
          heroMediaId: courses.heroMediaId,
        })
        .from(courses)
        .where(
          and(
            eq(courses.id, pageRow.subjectId),
            eq(courses.organizationId, organizationId),
            pageAnswers(),
            isNull(courses.deletedAt)
          )
        )
        .limit(1);

      if (!courseRow) return null;

      // 3. Curriculum + social proof (bounded, parallel).
      const [stages, testimonials] = await Promise.all([
        this.loadPublicStages(courseRow.id, r2PublicUrlBase),
        this.loadTestimonials(courseRow.id),
      ]);

      const practiceCount = stages.reduce(
        (total, stage) => total + stage.practices.length,
        0
      );

      return {
        ...(courseRow.status !== CONTENT_STATUS.PUBLISHED && {
          offSale: true as const,
        }),
        page: {
          id: pageRow.id,
          organizationId: pageRow.organizationId,
          publishedAt: pageRow.publishedAt?.toISOString() ?? null,
          pageType: pageRow.pageType,
          slug: pageRow.slug,
          title: pageRow.title,
          status: pageRow.status as PageStatus,
          subjectType: pageRow.subjectType,
          subjectId: pageRow.subjectId,
          brandOverrides:
            (pageRow.brandOverrides as BrandTokenOverrides) ?? null,
          sections: (pageRow.sections as PageSection[]) ?? [],
          // The page's LOOK, fed to `SectionRenderer`'s `pageDesign` prop, where
          // `resolveDesign` resolves it per axis under each section's own
          // override. Spread-when-present rather than `?? undefined`: `design` is
          // optional on the record, and a row written before the F-B2 migration
          // (or by an older deployment) must resolve to the axis DEFAULTS, not to
          // an explicit empty bundle.
          ...(pageRow.design
            ? { design: pageRow.design as SectionDesign }
            : {}),
          // The page's SEO bag, which the sell page's `<svelte:head>` reads for
          // its meta title + description. Spread-when-present for the same
          // reason as `design`: `seo` is optional on the record and NULL is the
          // common case (the column is nullable with no backfill), so an
          // explicit empty bundle would make "never authored" look like
          // "authored then cleared" to the view's `||` fallbacks.
          ...(pageRow.seo ? { seo: pageRow.seo as PageSeo } : {}),
        },
        course: {
          id: courseRow.id,
          slug: courseRow.slug,
          title: courseRow.title,
          kicker: courseRow.kicker,
          lede: courseRow.lede,
          status: courseRow.status as PageStatus,
          // Off sale it has no price: nobody can pay it.
          priceCents:
            courseRow.status === CONTENT_STATUS.PUBLISHED
              ? courseRow.priceCents
              : null,
          stageCount: stages.length,
          practiceCount,
          // The sell page's SHARE IMAGE (`og:image`). It has to ride the AWAITED
          // envelope: the hero's still is resolved by `getCourseSellPreview`,
          // which the page STREAMS, and a `<svelte:head>` is flushed long before
          // a streamed promise settles — so the cover is the only image the
          // share card can ever have. `md` variant, exactly as the journey cards
          // serve. Null with no cover OR no configured base (never a raw key).
          coverImageUrl: resolveCourseCoverUrl(
            courseRow.coverImageKey,
            r2PublicUrlBase
          ),
          coverEngraving: resolveCoverEngraving(courseRow, r2PublicUrlBase),
          // Codex-61zsk.6 (WP-6): the hero still, on the AWAITED envelope so
          // the kit's hero block can put an `<img>` in the SSR HTML instead
          // of waiting on the STREAMED `CourseSellPreview.heroImageUrl` —
          // see the field comment on `JourneyCourseView.heroImageUrl` for why
          // this is the upload-only resolution, not that field's full A32
          // fallback chain. Null with no upload OR no configured base.
          heroImageUrl: resolveCourseHeroUrl(
            courseRow.heroImageKey,
            r2PublicUrlBase
          ),
          // Codex-61zsk.40: which films the STREAMED preview can carry, so a
          // block can draw without a film from the first paint rather than
          // folding or re-framing once the stream settles.
          filmsAttached: resolveFilmsAttached(courseRow, r2PublicUrlBase),
        },
        stages,
        testimonials,
        // The SAME base every still on this envelope already resolved
        // against, echoed onto the envelope (contract amendment A3) so a
        // page-kit block can resolve its own `ImageRef`s without the web
        // needing a second copy of this env value. Null with none configured.
        mediaBaseUrl: r2PublicUrlBase ?? null,
      };
    } catch (error) {
      this.handleError(error, 'getCoursePage');
    }
  }

  /**
   * Resolve a course sales page for the STUDIO LIVE-PREVIEW iframe (Codex-isr02
   * P0b-2). Structurally identical to {@link getCoursePage} but ANY status
   * (draft / published / archived), so a creator can preview an UNPUBLISHED
   * draft in the builder before it goes live. This is NEVER a public read: the
   * content-api route gates it with `requireOrgManagement` (owner/admin of THIS
   * org), and this method still scopes every query to `organizationId` as
   * defence-in-depth. {@link getCoursePage} remains the only unauthenticated
   * by-slug read and stays published-only.
   *
   * The initial payload can be minimal for a brand-new draft (empty
   * sections/stages) — the builder streams live sections + brand overrides over
   * the page-preview bridge, which the public sell page overlays on top.
   */
  async getCoursePagePreview(
    organizationId: string,
    slug: string,
    /** Env-owned; supplied by the route (see {@link getCoursePage}). */
    r2PublicUrlBase?: string
  ): Promise<JourneyCoursePage | null> {
    try {
      // The landing page by org-scoped slug — ANY status (draft included).
      const [pageRow] = await this.db
        .select({
          id: landingPages.id,
          organizationId: landingPages.organizationId,
          publishedAt: landingPages.publishedAt,
          pageType: landingPages.pageType,
          slug: landingPages.slug,
          title: landingPages.title,
          status: landingPages.status,
          subjectType: landingPages.subjectType,
          subjectId: landingPages.subjectId,
          brandOverrides: landingPages.brandOverrides,
          sections: landingPages.sections,
          design: landingPages.design,
          seo: landingPages.seo,
        })
        .from(landingPages)
        .where(
          and(
            eq(landingPages.organizationId, organizationId),
            eq(landingPages.slug, slug),
            isNull(landingPages.deletedAt)
          )
        )
        .limit(1);

      if (!pageRow) return null;
      if (pageRow.subjectType !== 'course' || !pageRow.subjectId) return null;

      // The subject course — ANY status, org-scoped (guards a cross-org subjectId).
      const [courseRow] = await this.db
        .select({
          id: courses.id,
          slug: courses.slug,
          title: courses.title,
          kicker: courses.kicker,
          lede: courses.lede,
          status: courses.status,
          priceCents: courses.priceCents,
          coverImageKey: courses.coverImageKey,
          coverEngraving: courses.coverEngraving,
          // A32 (Codex-490z7) — see `getCoursePage`'s identical projection.
          heroImageKey: courses.heroImageKey,
          // Codex-61zsk.40 — see `getCoursePage`'s identical projection.
          introVideoMediaId: courses.introVideoMediaId,
          previewVideoMediaId: courses.previewVideoMediaId,
          heroMediaId: courses.heroMediaId,
        })
        .from(courses)
        .where(
          and(
            eq(courses.id, pageRow.subjectId),
            eq(courses.organizationId, organizationId),
            isNull(courses.deletedAt)
          )
        )
        .limit(1);

      if (!courseRow) return null;

      const [stages, testimonials] = await Promise.all([
        this.loadPublicStages(courseRow.id, r2PublicUrlBase),
        this.loadTestimonials(courseRow.id),
      ]);

      const practiceCount = stages.reduce(
        (total, stage) => total + stage.practices.length,
        0
      );

      return {
        page: {
          id: pageRow.id,
          organizationId: pageRow.organizationId,
          publishedAt: pageRow.publishedAt?.toISOString() ?? null,
          pageType: pageRow.pageType,
          slug: pageRow.slug,
          title: pageRow.title,
          status: pageRow.status as PageStatus,
          subjectType: pageRow.subjectType,
          subjectId: pageRow.subjectId,
          brandOverrides:
            (pageRow.brandOverrides as BrandTokenOverrides) ?? null,
          sections: (pageRow.sections as PageSection[]) ?? [],
          // The page's LOOK, fed to `SectionRenderer`'s `pageDesign` prop, where
          // `resolveDesign` resolves it per axis under each section's own
          // override. Spread-when-present rather than `?? undefined`: `design` is
          // optional on the record, and a row written before the F-B2 migration
          // (or by an older deployment) must resolve to the axis DEFAULTS, not to
          // an explicit empty bundle.
          ...(pageRow.design
            ? { design: pageRow.design as SectionDesign }
            : {}),
          // The page's SEO bag, which the sell page's `<svelte:head>` reads for
          // its meta title + description. Spread-when-present for the same
          // reason as `design`: `seo` is optional on the record and NULL is the
          // common case (the column is nullable with no backfill), so an
          // explicit empty bundle would make "never authored" look like
          // "authored then cleared" to the view's `||` fallbacks.
          ...(pageRow.seo ? { seo: pageRow.seo as PageSeo } : {}),
        },
        course: {
          id: courseRow.id,
          slug: courseRow.slug,
          title: courseRow.title,
          kicker: courseRow.kicker,
          lede: courseRow.lede,
          status: courseRow.status as PageStatus,
          priceCents: courseRow.priceCents,
          stageCount: stages.length,
          practiceCount,
          // The sell page's SHARE IMAGE (`og:image`). It has to ride the AWAITED
          // envelope: the hero's still is resolved by `getCourseSellPreview`,
          // which the page STREAMS, and a `<svelte:head>` is flushed long before
          // a streamed promise settles — so the cover is the only image the
          // share card can ever have. `md` variant, exactly as the journey cards
          // serve. Null with no cover OR no configured base (never a raw key).
          coverImageUrl: resolveCourseCoverUrl(
            courseRow.coverImageKey,
            r2PublicUrlBase
          ),
          coverEngraving: resolveCoverEngraving(courseRow, r2PublicUrlBase),
          // Codex-61zsk.6 (WP-6) — see `getCoursePage`'s identical projection.
          heroImageUrl: resolveCourseHeroUrl(
            courseRow.heroImageKey,
            r2PublicUrlBase
          ),
          // Codex-61zsk.40 — a DRAFT course reads all false: the stream serves
          // published courses only, so a draft preview never waits on a film.
          filmsAttached: resolveFilmsAttached(courseRow, r2PublicUrlBase),
        },
        stages,
        testimonials,
        mediaBaseUrl: r2PublicUrlBase ?? null,
      };
    } catch (error) {
      this.handleError(error, 'getCoursePagePreview');
    }
  }

  /**
   * Resolve the PUBLIC 30s sell-preview media for a course: the intro-film and
   * practice-reel clips (SPEC §10), the guide's portrait still and talking-head
   * clip (journey-sections contract A15), and the hero still plus the guide's
   * signature (contract A27, Codex-wqxv4) — the streamed,
   * off-critical-path payload of the sales page. PUBLIC: NO auth, NO `canView` (HARDENING §E). The clips reuse the
   * SAME public preview path the org-landing hero consumes —
   * `mediaItems.hlsPreviewKey` resolved to a CDN URL by plain concatenation with
   * `R2_PUBLIC_URL_BASE` (mirrors `toPublicItem` in
   * `content-api/routes/r2-public-urls.ts`); NO R2 signing is ever involved. A clip is `null` when the course has no such
   * media, its preview has not transcoded (`hlsPreviewKey` null), or no CDN base
   * is configured. Returns `null` when the course is not published/non-deleted.
   *
   * The intro, reel and guide clips also say whether their FULL film may be
   * asked for (`fullFilm`, owner P10; `sales-films.ts`). A hint only: the full
   * stream is minted, and re-checked, per press. This read is uncached (no KV
   * slot, and the page is `private`), so the hint is as fresh as the load.
   */
  async getCourseSellPreview(
    courseId: string,
    r2PublicUrlBase: string | undefined
  ): Promise<CourseSellPreview | null> {
    try {
      const [courseRow] = await this.db
        .select({
          // The org a film's creator must still belong to (owner P10).
          organizationId: courses.organizationId,
          introVideoMediaId: courses.introVideoMediaId,
          previewVideoMediaId: courses.previewVideoMediaId,
          guideVideoMediaId: courses.guideVideoMediaId,
          // A27: the hero still. A real column (unlike the portrait below), so
          // it selects and writes like the three videos.
          heroMediaId: courses.heroMediaId,
          // A32 (Codex-490z7): the UPLOADED hero still. An R2 key, not a media
          // ref — see the column comment for why `media_items` cannot hold one.
          heroImageKey: courses.heroImageKey,
          // The UPLOADED signature mark (Codex-wqxv4's named-slot half), the
          // signature's only source (Codex-61zsk.47). `signatureMediaId` is not
          // read: `media_items` holds video and audio, so it could only ever
          // give a frame of a film, which the sign-off drew as a photo where a
          // mark belongs. The column stays, and keeps what a creator picked.
          signatureImageKey: courses.signatureImageKey,
          guidePictureKey: courses.guidePictureKey,
          // The portrait ref lives INSIDE the `guide` jsonb bag, not in a column
          // of its own — `updateJourneySellMedia` read-then-merges it there.
          guide: courses.guide,
        })
        .from(courses)
        .where(
          and(
            eq(courses.id, courseId),
            pageAnswers(),
            isNull(courses.deletedAt)
          )
        )
        .limit(1);

      if (!courseRow) return null;

      const guidePortraitMediaId = courseRow.guide?.portraitMediaId ?? null;

      const mediaIds = [
        courseRow.introVideoMediaId,
        courseRow.previewVideoMediaId,
        courseRow.guideVideoMediaId,
        guidePortraitMediaId,
        courseRow.heroMediaId,
      ].filter((id): id is string => id !== null);

      const previewByMediaId = new Map<
        string,
        {
          hlsPreviewKey: string | null;
          thumbnailKey: string | null;
          durationSeconds: number | null;
          mediaType: string;
          fullFilm: boolean;
        }
      >();

      if (mediaIds.length > 0) {
        const mediaRows = await this.db
          .select({
            id: mediaItems.id,
            hlsPreviewKey: mediaItems.hlsPreviewKey,
            thumbnailKey: mediaItems.thumbnailKey,
            durationSeconds: mediaItems.durationSeconds,
            // So the page can say "watch" or "listen" (Codex-61zsk.73).
            mediaType: mediaItems.mediaType,
            // Owner P10 ("Full film unless it's paid"): may this media's FULL
            // film stream from this course? This course's published row is
            // rule (a); `fullFilmEligible` is the minter's own predicate for
            // the rest, so the flag and the gate cannot drift. Projected here,
            // in the read the page already makes, rather than a second one.
            // ADVISORY: the minter re-checks on every press.
            fullFilm: sql<boolean>`CASE WHEN ${fullFilmEligible(
              this.db,
              courseRow.organizationId
            )} THEN true ELSE false END`,
          })
          .from(mediaItems)
          // Media deleted after it was attached stays in its slot (nothing
          // clears it: Codex-tw1kl), so only this read keeps a deleted item
          // off the page: a missing row resolves to a null clip or still below.
          .where(
            and(inArray(mediaItems.id, mediaIds), isNull(mediaItems.deletedAt))
          );
        for (const row of mediaRows) previewByMediaId.set(row.id, row);
      }

      // Resolve one media id → a public clip. Null unless a transcoded preview
      // key AND a CDN base exist (a preview-less clip has no playable manifest).
      // It says what it is and how long its preview runs, so the page can say
      // "A 30-second listen" (Codex-61zsk.73). `media_items` is CHECK-
      // constrained to video and audio.
      const toClip = (mediaId: string | null): CourseSellPreviewClip | null => {
        if (!mediaId) return null;
        const media = previewByMediaId.get(mediaId);
        if (!media?.hlsPreviewKey || !r2PublicUrlBase) return null;
        const durationSeconds = media.durationSeconds ?? null;
        return {
          playlistUrl: `${r2PublicUrlBase}/${media.hlsPreviewKey}`,
          posterUrl: media.thumbnailKey
            ? `${r2PublicUrlBase}/${media.thumbnailKey}`
            : null,
          durationSeconds,
          mediaType: media.mediaType === MEDIA_TYPES.AUDIO ? 'audio' : 'video',
          previewSeconds: previewLength(durationSeconds),
        };
      };

      // A film a press can ask for (intro, reel, guide): its clip, saying
      // whether the full film may be asked for. The hero's loop is `toClip`
      // alone: it plays muted, so it never asks.
      const toFilm = (mediaId: string | null): CourseSellPreviewClip | null => {
        const clip = toClip(mediaId);
        if (!clip || !mediaId) return clip;
        return {
          ...clip,
          fullFilm: previewByMediaId.get(mediaId)?.fullFilm === true,
        };
      };

      // Resolve one media id → a public STILL. The portrait is a `media_items`
      // ref, and `media_items` is CHECK-constrained to video/audio, so the still
      // the creator picked is the item's `thumbnailKey` — NOT `hlsPreviewKey`,
      // which is why the portrait cannot go through `toClip`.
      const toStill = (mediaId: string | null): string | null => {
        if (!mediaId) return null;
        const media = previewByMediaId.get(mediaId);
        if (!media?.thumbnailKey || !r2PublicUrlBase) return null;
        return `${r2PublicUrlBase}/${media.thumbnailKey}`;
      };

      return {
        intro: toFilm(courseRow.introVideoMediaId),
        reel: toFilm(courseRow.previewVideoMediaId),
        // Contract amendment A15: both guide slots were WRITE-ONLY codebase-wide
        // — the builder's pickers persisted them and no public read projected
        // them, so the guide section could never show a portrait or a clip.
        guidePortraitUrl: toStill(guidePortraitMediaId),
        // Their photograph, uploaded: beside the film's frame, never instead.
        guidePictureUrl: resolveCourseHeroUrl(
          courseRow.guidePictureKey,
          r2PublicUrlBase
        ),
        guideClip: toFilm(courseRow.guideVideoMediaId),
        // Contract amendment A27 (Codex-wqxv4) + A32 (Codex-490z7): the hero
        // image, resolved down A32's FALLBACK CHAIN, uploaded first:
        //
        //   heroImageKey (an uploaded JPEG/PNG/WebP)
        //     ?? heroMediaId's poster frame (a video's `thumbnailKey`)
        //       ?? the section's synthetic plate (absence, resolved in the render)
        //
        // ORDERED, not merely additive, and the order is the whole point. An
        // uploaded image is an explicit creator choice; a poster frame is a
        // by-product of transcoding. When both exist the choice must win, or a
        // creator who uploads a hero over a course that already has a hero video
        // sees nothing change and has no way to tell why.
        //
        // `toStill` stays for the second link for the reason its own comment
        // gives — `media_items` is video/audio-only, so the still a creator picks
        // THERE is the item's `thumbnailKey`. That is exactly the limitation A32
        // exists to lift, not to replace: `hero.full-bleed` / `hero.poster` still
        // work for a video-only journey.
        //
        // The seam above this is unchanged: a section consumes `heroImageUrl`
        // without knowing which link produced it.
        heroImageUrl:
          resolveCourseHeroUrl(courseRow.heroImageKey, r2PublicUrlBase) ??
          toStill(courseRow.heroMediaId),
        // The SAME item, resolved both ways: `toStill` for the modes that only
        // draw it, `toClip` for the modes that play it. Before this the manifest
        // was thrown away here, so a creator's hero video could only ever appear
        // as its own poster frame (Codex-uj4jc).
        heroClip: toClip(courseRow.heroMediaId),
        // The guide's signature: the uploaded mark (a PNG/JPEG/WebP) or nothing,
        // and the letter signs with its typeset name (Codex-61zsk.47). Unlike
        // the hero, no film's frame stands in: `media_items` is video/audio-only,
        // so `signatureMediaId` could only give a frame of a FILM, and the
        // sign-off drew that photo where a mark belongs (03 X57).
        signatureUrl: resolveCourseSignatureUrl(
          courseRow.signatureImageKey,
          r2PublicUrlBase
        ),
      };
    } catch (error) {
      this.handleError(error, 'getCourseSellPreview');
    }
  }

  /**
   * Build the dashboard payload (SPEC §11). Returns `null` when the course is
   * deleted or was never released (see {@link loadCourseSummaryById}). The route has already confirmed the caller
   * `canEnterCourse` (entitlement gate), so this only projects the data.
   *
   * Somebody a membership lets in has no `course_enrollments` row until they
   * have been in once (SPEC §11: "on entitlement grant OR first dashboard
   * access"). This read never writes one: SvelteKit runs a page's load when a
   * pointer rests on its link, and that is not going in. It answers an
   * enrollment of now, with `needsEntry`, and the page asks
   * {@link enterPortal} once it is on screen.
   */
  async getCourseDashboard(
    userId: string,
    courseId: string,
    /** Env-owned; resolves each practice's picture (Codex-e140e). */
    r2PublicUrlBase?: string
  ): Promise<CourseDashboardData | null> {
    try {
      const course = await this.loadCourseSummaryById(courseId);
      if (!course) return null;

      const [enrollmentRow, stages, kept] = await Promise.all([
        this.db.query.courseEnrollments.findFirst({
          where: and(
            eq(courseEnrollments.userId, userId),
            eq(courseEnrollments.courseId, courseId)
          ),
          columns: {
            courseId: true,
            enrolledAt: true,
            lastActivityAt: true,
            completedAt: true,
          },
        }),
        this.loadStages(courseId, r2PublicUrlBase),
        this.loadKept(userId, courseId, r2PublicUrlBase),
      ]);

      const completions = await this.loadCompletions(userId, [
        ...stages,
        ...kept,
      ]);

      const enrollment: JourneyEnrollment = enrollmentRow
        ? {
            courseId: enrollmentRow.courseId,
            enrolledAt: enrollmentRow.enrolledAt.toISOString(),
            lastActivityAt: enrollmentRow.lastActivityAt?.toISOString() ?? null,
            completedAt: enrollmentRow.completedAt?.toISOString() ?? null,
            needsEntry:
              !enrollmentRow.completedAt &&
              everyPracticeDone(stages, completions),
          }
        : {
            // Not written down yet: see above.
            courseId,
            enrolledAt: new Date().toISOString(),
            lastActivityAt: null,
            completedAt: null,
            needsEntry: true,
          };

      return {
        course,
        enrollment,
        stages,
        ...(kept.length > 0 && { kept }),
        completions,
      };
    } catch (error) {
      this.handleError(error, 'getCourseDashboard');
    }
  }

  /**
   * Somebody goes into a portal: the first time writes them down in it, as
   * used now, and a portal they had finished without a tick to say so gets
   * its day (a practice they hadn't done was taken out, or they had done
   * everything before they were ever recorded).
   *
   * It asks {@link hasCourseEntitlement} itself, which is `canEnterCourse`,
   * rather than trust its route to: a row written for somebody the portal is
   * closed to would stay. The row is never read by that gate, so it can never
   * let anybody in. A portal that is not there, was never released or belongs
   * to a deleted org is refused in the same words, so the answer tells nobody
   * what exists.
   *
   * Going in again writes nothing, and never moves the last activity: a tick
   * or a saved place does that. Two at once write one row, and only one of
   * them is `first`.
   */
  async enterPortal(userId: string, courseId: string): Promise<PortalEntry> {
    try {
      const [entitled, course] = await Promise.all([
        hasCourseEntitlement(this.db, userId, courseId),
        this.loadCourseSummaryById(courseId),
      ]);
      if (!entitled || !course) {
        throw new ForbiddenError('This portal is not open to you');
      }

      return await this.txDb.transaction(async (tx) => {
        const now = new Date();
        const [written] = await tx
          .insert(courseEnrollments)
          .values({
            userId,
            courseId,
            source: 'first_access',
            enrolledAt: now,
            lastActivityAt: now,
          })
          .onConflictDoNothing({
            target: [courseEnrollments.userId, courseEnrollments.courseId],
          })
          .returning({ enrolledAt: courseEnrollments.enrolledAt });

        const finished = await settleFinishedPortals(tx, userId, [courseId]);
        if (written) {
          return {
            enrolledAt: written.enrolledAt.toISOString(),
            first: true,
            finished,
          };
        }

        const [there] = await tx
          .select({ enrolledAt: courseEnrollments.enrolledAt })
          .from(courseEnrollments)
          .where(
            and(
              eq(courseEnrollments.userId, userId),
              eq(courseEnrollments.courseId, courseId)
            )
          )
          .limit(1);
        // The insert above found it, so it can only have been removed since.
        if (!there) {
          throw new InternalServiceError('The enrollment found was not there', {
            userId,
            courseId,
          });
        }
        return {
          enrolledAt: there.enrolledAt.toISOString(),
          first: false,
          finished,
        };
      });
    } catch (error) {
      this.handleError(error, 'enterPortal');
    }
  }

  /**
   * Resolve one in-course practice by `(courseId, contentSlug)` plus the whole
   * ordered playlist, the user's course-wide completions, and the resume
   * position. `streamingUrl` / `waveformUrl` are left `null` — the route fills
   * them for media via `ContentAccessService.getStreamingUrl` (the single
   * signing + `canView` authority). `body` carries the stored body for
   * `written` practices, both columns, for the web to render.
   *
   * Returns `null` when the practice is not a released, non-deleted practice of
   * the course.
   */
  async getInCoursePractice(
    userId: string,
    courseId: string,
    contentSlug: string,
    /** Env-owned; resolves the practice's picture (Codex-e140e). */
    r2PublicUrlBase?: string
  ): Promise<InCoursePracticeData | null> {
    try {
      const course = await this.loadCourseSummaryById(courseId);
      if (!course) return null;

      const stages = await this.loadStages(courseId, r2PublicUrlBase);

      // The practice and its stage: on the path, or taken out of it since and
      // kept by this person. Without the second, the access check would let
      // them in and the player would say there is no such practice.
      const at = (list: readonly JourneyStage[]) =>
        list.findIndex((s) => s.practices.some((p) => p.slug === contentSlug));
      let holding = stages[at(stages)];
      if (!holding) {
        const kept = await this.loadKept(userId, courseId, r2PublicUrlBase);
        holding = kept[at(kept)];
      }
      const practiceMatch = holding?.practices.find(
        (p) => p.slug === contentSlug
      );
      if (!holding || !practiceMatch) return null;
      const stageMatch = { id: holding.id, name: holding.name };

      const [completions, place, own, topics] = await Promise.all([
        this.loadCompletions(userId, [...stages, holding]),
        this.loadPlace(userId, practiceMatch.contentId),
        this.loadPracticeWords(practiceMatch.contentId),
        loadPieceTopics(this.db, practiceMatch.contentId),
      ]);
      // A practice's row deleted between the curriculum read and this one is
      // gone, not "a practice with no text": the player 404s.
      if (!own) return null;
      const body = practiceMatch.contentType === 'written' ? own.body : null;

      return {
        course,
        stage: stageMatch,
        practice: practiceMatch,
        // Signed URLs are minted by the route via ContentAccessService.
        streamingUrl: null,
        waveformUrl: null,
        body,
        // For one release only, for a web older than this worker (Codex-sb3sr).
        bodyHtml: body?.contentBody ?? null,
        initialProgressSeconds: place.positionSeconds,
        restarts: place.restarts,
        description: own.description,
        topics,
        playlist: flattenPlaylist(stages),
        completions,
      };
    } catch (error) {
      this.handleError(error, 'getInCoursePractice');
    }
  }

  /**
   * Tick a practice off: record its completion, idempotently. The
   * `uq_practice_completion_user_content` unique index makes a repeat a no-op:
   * `onConflictDoNothing()` inserts once, and a conflicting call reads back the
   * existing row so the caller always settles on the canonical record.
   *
   * A completion recorded is activity in every portal of the person's that
   * holds the piece: their enrollments' `lastActivityAt` moves in the same
   * transaction (Codex-zuied). A portal it was the last practice of is
   * finished, and answered in `finished`: usually none or one, and two when
   * the piece is in two. A repeat records nothing, moves nothing and answers
   * none, so the moment is told once, on whichever device it happened.
   *
   * `on` is the day it was first ticked, when one that was taken back is put
   * back: a slip undone must not move a practice from March to today. One
   * still to come counts as now.
   *
   * The route has asked `mayTick` first.
   */
  async recordPracticeCompletion(
    userId: string,
    contentId: string,
    source: CompletionSource,
    on?: Date
  ): Promise<PracticeTick> {
    try {
      const recorded = await this.txDb.transaction(async (tx) => {
        const now = new Date();
        const completedAt = on && on < now ? on : now;
        const [row] = await tx
          .insert(practiceCompletions)
          .values({ userId, contentId, source, completedAt })
          .onConflictDoNothing()
          .returning();
        if (!row) return null;
        const held = await portalsOffering(tx, contentId);
        // Before the activity: this locks the records, in id order.
        const finished = await settleFinishedPortals(
          tx,
          userId,
          held.map((p) => p.courseId)
        );
        await touchPortalActivity(tx, userId, contentId);
        return { row, finished };
      });

      if (recorded) {
        return {
          contentId: recorded.row.contentId,
          completedAt: recorded.row.completedAt.toISOString(),
          source: recorded.row.source as CompletionSource,
          first: true,
          finished: recorded.finished,
        };
      }

      // Conflict: a completion already exists — read it back (no-op repeat).
      const existing = await this.db.query.practiceCompletions.findFirst({
        where: and(
          eq(practiceCompletions.userId, userId),
          eq(practiceCompletions.contentId, contentId)
        ),
        columns: { contentId: true, completedAt: true, source: true },
      });
      if (!existing) {
        // onConflictDoNothing suppressed the insert but no row is present — it
        // was taken back meanwhile. Surface it rather than fabricate a record.
        throw new InternalServiceError(
          'The completion found was taken back meanwhile',
          { userId, contentId }
        );
      }
      return {
        contentId: existing.contentId,
        completedAt: existing.completedAt.toISOString(),
        source: existing.source as CompletionSource,
        first: false,
        finished: [],
      };
    } catch (error) {
      this.handleError(error, 'recordPracticeCompletion');
    }
  }

  /**
   * Take a practice back: remove this person's tick, and with it the day from
   * every portal of theirs that holds the piece. They are finished again when
   * every practice on the path is done again, so with one added since, not by
   * putting this one back.
   *
   * The row is removed, not hidden, as unfollowing and unsaving do: it is a
   * switch, not a document. It leaves the piece's own place alone, so a film
   * played to its end is still finished. No access check: somebody whose
   * membership has ended may still correct their own record.
   *
   * @returns Whether there was a tick to take back.
   */
  async takeBackPractice(userId: string, contentId: string): Promise<boolean> {
    try {
      return await this.txDb.transaction(async (tx) => {
        const [gone] = await tx
          .delete(practiceCompletions)
          .where(
            and(
              eq(practiceCompletions.userId, userId),
              eq(practiceCompletions.contentId, contentId)
            )
          )
          .returning({ id: practiceCompletions.id });
        if (!gone) return false;
        const held = await portalsOffering(tx, contentId);
        await unfinishPortals(
          tx,
          userId,
          held.map((p) => p.courseId)
        );
        return true;
      });
    } catch (error) {
      this.handleError(error, 'takeBackPractice');
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // MEMBER DISCOVERY (Codex-oi2w4 · home / explore / library surfacing)
  //
  // The public browse reads that make journeys REACHABLE from the member space.
  // `listPublishedJourneys` is a fully PUBLIC read (no per-user state, no
  // `canView`) for the home "featured" rail + the Explore grid.
  // `listEnrolledJourneys` is a PER-USER read (the library "Your journeys" shelf
  // + continue rail) — the route supplies the SESSION `userId`; the org scopes
  // the results to the space being browsed. Both count only the MEMBER-visible
  // (published) curriculum so the surfaced counts match the public sell page.
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * List every course the caller is enrolled in within ONE org — the member
   * library "Your journeys" shelf (SPEC §8.4). STRICTLY scoped to
   * `(userId, organizationId)`: the enrollment join is filtered by `userId` and
   * the course by `organizationId` + non-deleted, so another user's enrollments
   * and other orgs' courses can never surface (IDOR guard).
   *
   * The IDOR guard is `userId` + `organizationId`. It is NOT publication
   * status, and this docblock used to name PUBLISHED alongside them as if it
   * were — which is how a catalogue filter sat in an OWNED read, defended by a
   * comment about the predicates either side of it (Codex-yo4px). An enrolled
   * course the creator has since unpublished still belongs to the person who
   * paid for it, so it still appears here.
   *
   * Each row carries the course chrome (kicker / lede / guide name), the
   * enrollment, its access `source` (→ card badge), and the progress rollup —
   * the SAME `practice_completions ⋈ stage_practices` rollup the dashboard uses
   * (reusing {@link loadStages} + {@link loadCompletions}). One rollup pair of
   * bounded reads per enrolled course; enrollment counts are small in practice.
   *
   * `r2PublicUrlBase` (env-owned, supplied by the route) resolves each course's
   * `coverImageKey` to a CDN URL — the same treatment
   * {@link listPublishedCourses} and {@link listEnrolledJourneys} already give
   * their cards. Omit it and every card reports `null` and renders the shared
   * brand cover (Codex-tnwnu).
   */
  async listEnrolledCourses(
    userId: string,
    organizationId: string,
    r2PublicUrlBase?: string
  ): Promise<EnrolledCourseSummary[]> {
    try {
      const rows = await this.db
        .select({
          courseId: courses.id,
          slug: courses.slug,
          title: courses.title,
          kicker: courses.kicker,
          lede: courses.lede,
          guide: courses.guide,
          coverImageKey: courses.coverImageKey,
          coverEngraving: courses.coverEngraving,
          organizationSlug: organizations.slug,
          enrolledAt: courseEnrollments.enrolledAt,
          lastActivityAt: courseEnrollments.lastActivityAt,
          completedAt: courseEnrollments.completedAt,
          source: courseEnrollments.source,
          priceCents: courses.priceCents,
          status: courses.status,
          publishedAt: courses.publishedAt,
        })
        .from(courseEnrollments)
        .innerJoin(courses, eq(courses.id, courseEnrollments.courseId))
        .leftJoin(organizations, eq(organizations.id, courses.organizationId))
        .where(
          and(
            eq(courseEnrollments.userId, userId),
            eq(courses.organizationId, organizationId),
            // Codex-yo4px: NO `courses.status` predicate. This is an OWNED
            // read, and an enrollment is sufficient authority — whether the
            // course is currently FOR SALE is a catalogue question, not an
            // entitlement one. The `xzwl5` unpublish cascade mirrors a landing
            // page's status onto `courses.status`, so with that predicate here
            // a creator unpublishing a sales page silently emptied the shelf of
            // everyone who had already paid.
            //
            // `deletedAt` stays: a soft-deleted course is gone, not withdrawn.
            isNull(courses.deletedAt)
          )
        )
        .orderBy(desc(courseEnrollments.enrolledAt));

      if (rows.length === 0) return [];

      // THREE queries for the whole shelf, not three PER COURSE. The Neon HTTP
      // driver makes one round trip per statement, so the old per-row
      // `loadStages` + `loadCompletions` pair was O(N) round trips in
      // catalogue size (Codex-kgrdp.23 defect 2). The dispute pause is
      // batched the same way, and runs beside them.
      const courseIds = rows.map((row) => row.courseId);
      //
      // Whether each is open to them is asked beside them, and a failure of it
      // is the shelf's: "closed" is never what a failed read says.
      const [stagesByCourse, pauses, open, tierIds] = await Promise.all([
        this.loadStagesForCourses(courseIds, r2PublicUrlBase),
        this.disputePausesForShelf(userId, organizationId, courseIds),
        this.openPortals(userId, rows),
        loadPortalTierIds(this.db, organizationId, courseIds),
      ]);
      const allCompletions = await this.loadCompletions(
        userId,
        [...stagesByCourse.values()].flat()
      );

      const summaries: EnrolledCourseSummary[] = [];
      for (const row of rows) {
        const stages = stagesByCourse.get(row.courseId) ?? [];
        // Completions MUST be narrowed to this course's practices before the
        // rollup: `rollUpEnrollment` derives `lastCompletedAt` by reducing over
        // every record it is handed, so a cross-course superset would report
        // another journey's completion date on this card.
        const courseContentIds = new Set(
          stages.flatMap((stage) => stage.practices.map((p) => p.contentId))
        );
        const completions = allCompletions.filter((c) =>
          courseContentIds.has(c.contentId)
        );
        summaries.push({
          course: {
            id: row.courseId,
            slug: row.slug,
            title: row.title,
            organizationSlug: row.organizationSlug ?? null,
            kicker: row.kicker ?? null,
            lede: row.lede ?? null,
            guideName: row.guide?.name ?? null,
            coverImageUrl: resolveCourseCoverUrl(
              row.coverImageKey,
              r2PublicUrlBase
            ),
            coverEngraving: resolveCoverEngraving(row, r2PublicUrlBase),
          },
          enrollment: {
            courseId: row.courseId,
            enrolledAt: row.enrolledAt.toISOString(),
            lastActivityAt: row.lastActivityAt?.toISOString() ?? null,
            completedAt: row.completedAt?.toISOString() ?? null,
          },
          enrollmentSource: row.source,
          progress: rollUpEnrollment(stages, completions, row.completedAt),
          disputeHold: pauses?.get(row.courseId) ?? null,
          open: open.has(row.courseId),
          // Not said when the holds could not be read: a card must never ask
          // for money that a dispute may be holding.
          ...(pauses && {
            priceCents: row.priceCents,
            includedInTierIds: tierIds.get(row.courseId) ?? [],
          }),
        });
      }
      return summaries;
    } catch (error) {
      this.handleError(error, 'listEnrolledCourses');
    }
  }

  /**
   * The shelf's paused courses ({@link resolveCourseDisputePauses}). A failed
   * read must not blank the shelf: it is logged at error and answers null, "not
   * known", so no card says paused and none is offered for sale, while each
   * lesson's own page still says why it is refused.
   */
  private async disputePausesForShelf(
    userId: string,
    organizationId: string,
    courseIds: readonly string[]
  ): Promise<ReadonlyMap<string, DisputeHold> | null> {
    try {
      return await resolveCourseDisputePauses(this.db, userId, courseIds);
    } catch (error) {
      this.obs.error(
        'Course shelf: dispute pause check failed; shown unpaused',
        {
          userId,
          organizationId,
          error: error instanceof Error ? error.message : String(error),
        }
      );
      return null;
    }
  }

  /**
   * List an org's PUBLISHED, non-deleted courses as discovery card summaries —
   * the /explore "Journeys" rail (SPEC §8.5). Fully PUBLIC: no entitlement, no
   * `canView` (HARDENING §E course-sell row) — the same public-chrome surface as
   * {@link getCoursePage}, just the list shape. Ordered most-recently-published
   * first (`publishedAt DESC`), with `createdAt DESC` as a stable tiebreaker for
   * courses published in the same instant (or with a null `publishedAt`). Backed
   * by `idx_courses_org_status (organizationId, status, publishedAt)`. Returns
   * `[]` when the org has no published courses.
   *
   * Each row also carries the SELL PAGE identity — `pageId`/`pageSlug` from the
   * published `course`-type landing page that presents it (Codex-xzwl5). The
   * public journey URL resolves `landing_pages.slug`, so a caller linking by
   * `courses.slug` builds a DIFFERENT url than the org-landing rail (which links
   * by the page) whenever the two have drifted. Callers building a sales-page
   * link MUST prefer `pageSlug`/`pageId`. The join is a LEFT join: it reconciles
   * the link, it deliberately does NOT filter the list — a course staying
   * published without a live page is prevented at the WRITE path instead (see
   * {@link cascadeCourseFromPage}) — so `null` means "no published page found"
   * and the course's own slug stays the only thing to link by.
   *
   * `r2PublicUrlBase` (env-owned, supplied by the route) resolves each course's
   * `coverImageKey` to a CDN URL; omit it and every card reports `null` and
   * renders its typographic fallback.
   */
  async listPublishedCourses(
    organizationId: string,
    r2PublicUrlBase?: string
  ): Promise<CourseCardSummary[]> {
    try {
      const rows = await this.db
        .select({
          id: courses.id,
          slug: courses.slug,
          title: courses.title,
          kicker: courses.kicker,
          lede: courses.lede,
          guide: courses.guide,
          priceCents: courses.priceCents,
          pageId: landingPages.id,
          pageSlug: landingPages.slug,
          coverImageKey: courses.coverImageKey,
          coverEngraving: courses.coverEngraving,
          world: pageWorld,
          lettered: pageLettered,
        })
        .from(courses)
        .leftJoin(
          landingPages,
          and(
            eq(landingPages.subjectId, courses.id),
            eq(landingPages.subjectType, 'course'),
            eq(landingPages.organizationId, organizationId),
            eq(landingPages.status, CONTENT_STATUS.PUBLISHED),
            isNull(landingPages.deletedAt)
          )
        )
        .where(
          and(
            eq(courses.organizationId, organizationId),
            eq(courses.status, CONTENT_STATUS.PUBLISHED),
            isNull(courses.deletedAt)
          )
        )
        .orderBy(
          desc(courses.publishedAt),
          desc(courses.createdAt),
          // Deterministic winner when >1 published page sells one course (1:1 is
          // the create path's convention, not a constraint).
          asc(landingPages.sortOrder),
          asc(landingPages.id)
        );

      // One card per course — the left join fans out for a course fronted by
      // several published pages; the ordering above fixes which one survives.
      // The dedupe is REQUIRED here even though the cover work did not need it:
      // that branch had no landing-page join, so its map could not fan out.
      // Combining the two without this emits a duplicate card per extra page.
      const seen = new Set<string>();
      return rows
        .filter((row) => {
          if (seen.has(row.id)) return false;
          seen.add(row.id);
          return true;
        })
        .map((row) => ({
          id: row.id,
          slug: row.slug,
          title: row.title,
          kicker: row.kicker,
          lede: row.lede,
          guideName: row.guide?.name ?? null,
          priceCents: row.priceCents,
          pageId: row.pageId,
          pageSlug: row.pageSlug,
          coverImageUrl: resolveCourseCoverUrl(
            row.coverImageKey,
            r2PublicUrlBase
          ),
          coverEngraving: resolveCoverEngraving(row, r2PublicUrlBase),
          world: readPortalWorld(row.world),
          lettered: row.lettered === true,
        }));
    } catch (error) {
      this.handleError(error, 'listPublishedCourses');
    }
  }

  /**
   * List the org's PUBLISHED course-journeys as public discovery cards (SPEC
   * §8.5). Scoped to non-deleted, PUBLISHED `course`-type landing pages whose
   * subject is a PUBLISHED, non-deleted course in the SAME org (a journey with a
   * missing/unpublished subject never surfaces). `opts.featured` narrows to the
   * creator-featured rail (home); ordering is featured-first, then `sortOrder`,
   * then newest-published, so both surfaces get a stable, curated sequence.
   * Fully PUBLIC — carries no per-user state.
   *
   * `opts.r2PublicUrlBase` (env-owned, supplied by the route) resolves each
   * subject course's `coverImageKey` to a CDN URL; omit it and every card
   * reports `null` and renders its typographic fallback.
   */
  async listPublishedJourneys(
    organizationId: string,
    opts: {
      featured?: boolean;
      limit?: number;
      r2PublicUrlBase?: string;
      /** Find portals by title, stage name or practice title (Codex-4mxee.3.5). */
      q?: string;
    } = {}
  ): Promise<JourneyCardView[]> {
    try {
      const rows = await this.db
        .select({
          pageId: landingPages.id,
          slug: landingPages.slug,
          title: landingPages.title,
          featured: landingPages.featured,
          courseId: courses.id,
          courseSlug: courses.slug,
          kicker: courses.kicker,
          lede: courses.lede,
          priceCents: courses.priceCents,
          coverImageKey: courses.coverImageKey,
          coverEngraving: courses.coverEngraving,
          world: pageWorld,
          lettered: pageLettered,
        })
        .from(landingPages)
        // Inner join guards the polymorphic subject (HARDENING §C): only a
        // journey bound to a live course in this org can surface.
        .innerJoin(
          courses,
          and(
            eq(courses.id, landingPages.subjectId),
            eq(courses.organizationId, organizationId),
            eq(courses.status, CONTENT_STATUS.PUBLISHED),
            isNull(courses.deletedAt)
          )
        )
        .where(
          and(
            eq(landingPages.organizationId, organizationId),
            eq(landingPages.subjectType, 'course'),
            eq(landingPages.status, CONTENT_STATUS.PUBLISHED),
            isNull(landingPages.deletedAt),
            opts.featured ? eq(landingPages.featured, true) : undefined,
            opts.q ? portalMatchesSearch(opts.q) : undefined
          )
        )
        .orderBy(
          desc(landingPages.featured),
          asc(landingPages.sortOrder),
          desc(landingPages.publishedAt)
        )
        .limit(opts.limit ?? 24);

      // Dedupe by courseId — one card per subject course. The create path binds
      // one landing page per course (1:1), but nothing enforces it; guard against
      // >1 published page for the same course surfacing as duplicate cards
      // (mirrors listEnrolledJourneys' dedupe). Ordering above keeps the leading
      // (featured / earliest-sorted) page as the survivor.
      const seen = new Set<string>();
      const unique = rows.filter((r) => {
        if (seen.has(r.courseId)) return false;
        seen.add(r.courseId);
        return true;
      });

      const courseIds = unique.map((r) => r.courseId);
      const [counts, tierIds, topicSlugs] = await Promise.all([
        this.loadCurriculumCounts(courseIds, 'today'),
        loadPortalTierIds(this.db, organizationId, courseIds),
        loadPortalTopicSlugs(this.db, organizationId, courseIds),
      ]);

      return unique.map((r) => {
        const count = counts.get(r.courseId);
        return {
          pageId: r.pageId,
          slug: r.slug,
          title: r.title,
          kicker: r.kicker,
          tagline: r.lede,
          courseId: r.courseId,
          courseSlug: r.courseSlug,
          priceCents: r.priceCents,
          stageCount: count?.stageCount ?? 0,
          stageNames: count?.stageNames ?? [],
          practiceCount: count?.practiceCount ?? 0,
          featured: r.featured,
          coverImageUrl: resolveCourseCoverUrl(
            r.coverImageKey,
            opts.r2PublicUrlBase
          ),
          coverEngraving: resolveCoverEngraving(r, opts.r2PublicUrlBase),
          includedInTierIds: tierIds.get(r.courseId) ?? [],
          categorySlugs: topicSlugs.get(r.courseId) ?? [],
          world: readPortalWorld(r.world),
          lettered: r.lettered === true,
        };
      });
    } catch (error) {
      this.handleError(error, 'listPublishedJourneys');
    }
  }

  /** The practices of the space's published portals, by name ({@link practiceNamesOfPortals}). */
  async listPortalPracticeNames(
    organizationId: string
  ): Promise<PortalPracticeNames[]> {
    try {
      return await practiceNamesOfPortals(this.db, organizationId);
    } catch (error) {
      this.handleError(error, 'listPortalPracticeNames');
    }
  }

  /**
   * List the journeys the given user is ENROLLED in, within `organizationId`,
   * as enrolled cards with a progress rollup (SPEC §8.4 / §11). Scoped to the
   * user's `course_enrollments` whose course is a non-deleted course in the org
   * with a non-deleted landing page. Progress = completed vs total of the
   * practices on the path; `status` derives from the enrollment's `completedAt`
   * (authoritative) then the completion count. Newest activity first.
   *
   * Neither the course nor its page has to be PUBLISHED (Codex-yo4px): an
   * enrollment is sufficient authority for an owned read, and requiring
   * publication here emptied the shelf of everyone who had paid the moment a
   * creator withdrew the sales page. Nor does a PRACTICE: one taken down after
   * it was out stays on the path of everybody in the portal, so it stays in
   * their count (`path` in {@link loadCurriculumCounts}).
   *
   * `userId` is the SESSION user (the route never trusts a client id); the org
   * scopes the shelf to the space being browsed. Returns `[]` for a user with no
   * enrollments in the org.
   *
   * `r2PublicUrlBase` (env-owned, supplied by the route) resolves each subject
   * course's `coverImageKey` to a CDN URL; omit it and every card reports `null`
   * and renders its typographic fallback.
   *
   * `paths` adds whether each is open to them now, and the path of those that
   * are ({@link loadPortalPaths}): one read for all of them, where a page asked
   * once for each.
   */
  async listEnrolledJourneys(
    userId: string,
    organizationId: string,
    r2PublicUrlBase?: string,
    options: { paths?: boolean } = {}
  ): Promise<EnrolledJourneyCard[]> {
    try {
      const rows = await this.db
        .select({
          pageId: landingPages.id,
          slug: landingPages.slug,
          title: landingPages.title,
          featured: landingPages.featured,
          courseId: courses.id,
          courseSlug: courses.slug,
          kicker: courses.kicker,
          lede: courses.lede,
          priceCents: courses.priceCents,
          coverImageKey: courses.coverImageKey,
          coverEngraving: courses.coverEngraving,
          status: courses.status,
          publishedAt: courses.publishedAt,
          enrolledAt: courseEnrollments.enrolledAt,
          lastActivityAt: courseEnrollments.lastActivityAt,
          completedAt: courseEnrollments.completedAt,
          // From the page the dedupe below keeps, so it is the card's own.
          world: pageWorld,
          lettered: pageLettered,
          // Selected only so the dedupe below can PREFER a published page
          // (Codex-yo4px); never returned to the caller.
          pageStatus: landingPages.status,
        })
        .from(courseEnrollments)
        .innerJoin(
          courses,
          and(
            eq(courses.id, courseEnrollments.courseId),
            eq(courses.organizationId, organizationId),
            // Codex-yo4px: no status predicate on an OWNED read — see
            // listEnrolledCourses. `deletedAt` stays.
            isNull(courses.deletedAt)
          )
        )
        .innerJoin(
          landingPages,
          and(
            eq(landingPages.subjectId, courses.id),
            eq(landingPages.subjectType, 'course'),
            eq(landingPages.organizationId, organizationId),
            // Codex-yo4px: this one was the DECISIVE filter, and the bead did
            // not name it. The cascade unpublishes the LANDING PAGE first and
            // mirrors that onto `courses.status`, so dropping only the course
            // predicate would have left this shelf behaving identically — a
            // filter wearing a join's clothes.
            isNull(landingPages.deletedAt)
          )
        )
        .where(eq(courseEnrollments.userId, userId))
        .orderBy(desc(courseEnrollments.lastActivityAt));

      // Dedupe by courseId — a course is expected to have ONE journey page.
      //
      // Dropping the `landingPages.status` predicate (Codex-yo4px) widened this
      // from ">1 PUBLISHED page" to ">1 page in any state", so first-wins is no
      // longer good enough: the rows for one course all share the same
      // `lastActivityAt`, making the ORDER BY no tiebreak between them, and a
      // draft page could win and send the card's link to a draft slug. Prefer a
      // published page, and fall back to whatever exists — which is the case
      // this fix is FOR, where the only page left is unpublished.
      //
      // Insertion order is preserved so the shelf ordering (newest activity
      // first) is unchanged.
      const bestByCourse = new Map<string, (typeof rows)[number]>();
      for (const r of rows) {
        const held = bestByCourse.get(r.courseId);
        if (
          !held ||
          (held.pageStatus !== CONTENT_STATUS.PUBLISHED &&
            r.pageStatus === CONTENT_STATUS.PUBLISHED)
        ) {
          bestByCourse.set(r.courseId, r);
        }
      }
      const unique = [...bestByCourse.values()];
      if (unique.length === 0) return [];

      const courseIds = unique.map((r) => r.courseId);
      const [
        counts,
        completedByCourse,
        tierIds,
        topicSlugs,
        nextByCourse,
        paths,
      ] = await Promise.all([
        this.loadCurriculumCounts(courseIds, 'path'),
        this.loadCompletedPracticeCounts(userId, courseIds),
        loadPortalTierIds(this.db, organizationId, courseIds),
        loadPortalTopicSlugs(this.db, organizationId, courseIds),
        loadNextPractices(this.db, userId, courseIds),
        options.paths
          ? this.loadPortalPaths(userId, unique, r2PublicUrlBase)
          : null,
      ]);
      // Why one is closed, asked only when one is: an open dispute holds it
      // back, or it has ended. The card must offer nothing for the first.
      const closed = paths ? courseIds.filter((id) => !paths.has(id)) : [];
      const holds =
        closed.length > 0
          ? await this.disputePausesForShelf(userId, organizationId, closed)
          : new Map<string, DisputeHold>();

      return unique.map((r) => {
        const total = counts.get(r.courseId)?.practiceCount ?? 0;
        const stageCount = counts.get(r.courseId)?.stageCount ?? 0;
        // Clamp: the two counts are separate statements, so a curriculum saved
        // between them must never show more done than there is.
        const completed = Math.min(
          completedByCourse.get(r.courseId) ?? 0,
          total
        );
        const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
        const status = progressStatus(r.completedAt, completed, total);
        return {
          pageId: r.pageId,
          slug: r.slug,
          title: r.title,
          kicker: r.kicker,
          tagline: r.lede,
          courseId: r.courseId,
          courseSlug: r.courseSlug,
          priceCents: r.priceCents,
          stageCount,
          practiceCount: total,
          featured: r.featured,
          coverImageUrl: resolveCourseCoverUrl(
            r.coverImageKey,
            r2PublicUrlBase
          ),
          coverEngraving: resolveCoverEngraving(r, r2PublicUrlBase),
          includedInTierIds: tierIds.get(r.courseId) ?? [],
          categorySlugs: topicSlugs.get(r.courseId) ?? [],
          world: readPortalWorld(r.world),
          lettered: r.lettered === true,
          completedPractices: completed,
          totalPractices: total,
          percent,
          status,
          enrolledAt: r.enrolledAt.toISOString(),
          lastActivityAt: r.lastActivityAt?.toISOString() ?? null,
          completedAt: r.completedAt?.toISOString() ?? null,
          nextPractice: toNextPractice(nextByCourse.get(r.courseId)),
          ...(paths && {
            open: paths.has(r.courseId),
            path: paths.get(r.courseId) ?? null,
            ...(holds && { disputeHold: holds.get(r.courseId) ?? null }),
          }),
        };
      });
    } catch (error) {
      this.handleError(error, 'listEnrolledJourneys');
    }
  }

  /**
   * The path of each of these portals that is open to the person now, as its
   * own page has it ({@link getCourseDashboard}): the stages of all of them in
   * two queries, and the ticks in one. A portal missing from the map is closed
   * to them ({@link openPortals}).
   */
  private async loadPortalPaths(
    userId: string,
    portals: readonly {
      courseId: string;
      status: string;
      publishedAt: Date | null;
    }[],
    r2PublicUrlBase?: string
  ): Promise<ReadonlyMap<string, NonNullable<EnrolledJourneyCard['path']>>> {
    const open = await this.openPortals(userId, portals);
    const stagesByCourse = await this.loadStagesForCourses(
      [...open],
      r2PublicUrlBase
    );
    const ticks = await this.loadCompletions(
      userId,
      [...stagesByCourse.values()].flat()
    );
    return new Map(
      [...open].map((courseId) => {
        const stages = stagesByCourse.get(courseId) ?? [];
        const own = new Set(
          stages.flatMap((s) => s.practices.map((p) => p.contentId))
        );
        const completions = ticks.filter((tick) => own.has(tick.contentId));
        return [courseId, { stages, completions }];
      })
    );
  }

  /**
   * Which of these portals the person may go into now: what each one's own
   * door asks (`canEnterCourse`), once for all, less any that was never
   * released, which has no page to go into ({@link loadCourseSummaryById}).
   */
  private openPortals(
    userId: string,
    portals: readonly {
      courseId: string;
      status: string;
      publishedAt: Date | null;
    }[]
  ): Promise<ReadonlySet<string>> {
    return resolveCourseEntitlementsBatch(
      this.db,
      userId,
      portals.filter(isContentReleased).map((p) => p.courseId)
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // CREATOR / STUDIO management (Codex-isr02 · the page-builder write path)
  //
  // The AUTHORING side of a journey — list / load-for-builder / create / save.
  // Distinct from the member reads above: these are org-MANAGEMENT operations.
  // The content-api routes gate them with `requireOrgManagement` and forward the
  // SESSION-derived org; every method here ALSO scopes to `organizationId` as
  // defence-in-depth, so a manager of org A can never read or write org B's pages.
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * List the org's journeys for the studio index (frozen `ListJourneysQuery`).
   * A MANAGEMENT view — every non-deleted page the ORG owns (not per-creator),
   * newest-edited first, optional `status` filter. Course-type pages carry live
   * curriculum rollups (stage/practice/enrolled counts) + the course `lede` as
   * tagline; plain landing pages get nulls. `revenueCents` is null here —
   * accurate, disjoint course revenue is the per-journey Insights read
   * (`CourseInsightsService`), never duplicated across the index (a heavy per-row
   * money join that would risk drifting from the authoritative figure).
   *
   * `featured` is selected so the studio's feature-on-homepage toggle can render its
   * CURRENT state — {@link setJourneyFeatured} is the write, this is the read that
   * makes it visible. Carried for EVERY status, since the flag is orthogonal to
   * publish state (a featured draft is stored intent with no public effect).
   *
   * `coverImageUrl` is resolved from the SUBJECT COURSE's `coverImageKey` (null
   * for a plain landing page, which owns no course and therefore no cover), at the
   * SAME `md` variant the public portal card serves. The studio row's thumbnail is
   * there to let a creator tell their portals apart at a glance AND check the image
   * a visitor will see, so it must not preview a variant or a crop the product
   * never renders — the rule `CategoryList`'s cover tile states for topics.
   */
  async listJourneysForOrg(
    organizationId: string,
    status?: PageStatus,
    /**
     * Env-owned CDN base, supplied by the ROUTE — the same split
     * {@link getJourneySellMedia} and {@link getCourseSellPreview} use, so no
     * service method ever invents a URL base.
     *
     * Omitted ⇒ every `coverImageUrl` resolves to null and the studio rows render
     * their typographic fallback tile. That is the pre-existing behaviour, so an
     * older caller is unaffected rather than broken.
     */
    r2PublicUrlBase?: string
  ): Promise<JourneyListItem[]> {
    try {
      const pageRows = await this.db
        .select({
          id: landingPages.id,
          pageType: landingPages.pageType,
          subjectType: landingPages.subjectType,
          subjectId: landingPages.subjectId,
          slug: landingPages.slug,
          title: landingPages.title,
          status: landingPages.status,
          featured: landingPages.featured,
          updatedAt: landingPages.updatedAt,
        })
        .from(landingPages)
        .where(
          and(
            eq(landingPages.organizationId, organizationId),
            isNull(landingPages.deletedAt),
            status ? eq(landingPages.status, status) : undefined
          )
        )
        .orderBy(desc(landingPages.updatedAt));

      const courseIds = pageRows
        .filter((p) => p.subjectType === 'course' && p.subjectId !== null)
        .map((p) => p.subjectId as string);

      const rollups = await this.loadCourseRollups(organizationId, courseIds);

      return pageRows.map((p) => {
        const roll =
          p.subjectType === 'course' && p.subjectId
            ? rollups.get(p.subjectId)
            : undefined;
        return {
          id: p.id,
          pageType: p.pageType,
          subjectType: p.subjectType,
          slug: p.slug,
          title: p.title,
          status: p.status as PageStatus,
          tagline: roll?.tagline ?? null,
          stageCount: roll?.stageCount ?? null,
          practiceCount: roll?.practiceCount ?? null,
          enrolledCount: roll?.enrolledCount ?? null,
          revenueCents: null,
          featured: p.featured,
          updatedAt: p.updatedAt.toISOString(),
          // Null for a plain landing page (no subject course ⇒ no cover column)
          // and for a course with no uploaded cover — both are the studio row's
          // typographic-fallback state, which is exactly what the public card
          // does with the same absence.
          coverImageUrl: resolveCourseCoverUrl(
            roll?.coverImageKey,
            r2PublicUrlBase
          ),
          coverEngraving: resolveCoverEngraving(roll, r2PublicUrlBase),
        };
      });
    } catch (error) {
      this.handleError(error, 'listJourneysForOrg');
    }
  }

  /**
   * Load a page draft into the studio builder (frozen `GetJourneyForBuilderQuery`).
   * Scoped to `(id, org)` among non-deleted pages — a foreign or missing id
   * resolves to `null` (IDOR-safe: never leaks another org's page). ANY status
   * (drafts included) — the builder edits unpublished pages.
   */
  async getJourneyForBuilder(
    organizationId: string,
    pageId: string
  ): Promise<JourneyPageRecord | null> {
    try {
      const [row] = await this.db
        .select({
          id: landingPages.id,
          organizationId: landingPages.organizationId,
          publishedAt: landingPages.publishedAt,
          pageType: landingPages.pageType,
          slug: landingPages.slug,
          title: landingPages.title,
          status: landingPages.status,
          subjectType: landingPages.subjectType,
          subjectId: landingPages.subjectId,
          brandOverrides: landingPages.brandOverrides,
          sections: landingPages.sections,
          offer: landingPages.offer,
          design: landingPages.design,
          seo: landingPages.seo,
        })
        .from(landingPages)
        .where(
          and(
            eq(landingPages.id, pageId),
            eq(landingPages.organizationId, organizationId),
            isNull(landingPages.deletedAt)
          )
        )
        .limit(1);

      if (!row) return null;
      return {
        id: row.id,
        organizationId: row.organizationId,
        publishedAt: row.publishedAt?.toISOString() ?? null,
        pageType: row.pageType,
        slug: row.slug,
        title: row.title,
        status: row.status as PageStatus,
        subjectType: row.subjectType,
        subjectId: row.subjectId,
        brandOverrides: (row.brandOverrides as BrandTokenOverrides) ?? null,
        sections: (row.sections as PageSection[]) ?? [],
        // `offer` is optional on the draft; an unpriced page has no bag yet, so
        // the pricing panel opens with every path off rather than a stale guess.
        ...(row.offer ? { offer: row.offer as PageOffer } : {}),
        // The page's LOOK — what the builder's preset picker renders as selected.
        // Every page created since F-B2 holds an explicit bundle (Signal on
        // create, Candlelit on the migrated rows), so the absent case only covers
        // a row written by an older deployment: the picker then shows no preset
        // selected, which is honest — the page really is rendering at the axis
        // defaults.
        ...(row.design ? { design: row.design as SectionDesign } : {}),
        // The page's SEO bag — what the builder's SEO panel opens with. Without
        // this projection the two meta fields would come back EMPTY after every
        // reload, which is the shape a creator reads as "it did not save".
        ...(row.seo ? { seo: row.seo as PageSeo } : {}),
        // What the builder's saves name, so a save made from an out-of-date
        // copy is refused (Codex-61zsk.18).
        revision: await pageRevision(row),
      };
    } catch (error) {
      this.handleError(error, 'getJourneyForBuilder');
    }
  }

  /**
   * The design bundle a NEW page is born with — the page-kit v2 Style `bold`
   * (`docs/design/landing-builder/01-contract.md` §2/§3, BINDING): the owner's
   * chosen platform default for a creator with no design opinion, and
   * `kit/model/ids.ts`'s `DEFAULT_PAGE_STYLE`.
   *
   * WHY IT IS WRITTEN EXPLICITLY (amendment A21) rather than left absent: an
   * implicit default is invisible. A page storing no `design.style` still
   * resolves to `bold` (`kit/model/resolve.ts`'s `resolveStyle`), but the
   * builder's Style tab would show nothing selected — so the creator sees a
   * control that appears dead, and the first Style they pick looks like it
   * changed the page when it merely made the existing look explicit. An
   * explicit stored value is inspectable, diffable and editable.
   *
   * `sections: []` below is left EMPTY on purpose (contract §3, WP-9b): the
   * new canvas-first editor's empty state offers this Style's starter template
   * (`kit/model/template.ts` `starterPage`) in one click, so a blank page is a
   * deliberate, visible choice rather than nine invisible legacy axis values.
   *
   * This used to be the nine legacy design axes (**Signal**, research §4.8) —
   * that vocabulary is superseded by the page-kit contract for all new work;
   * an existing row carrying it still upgrades to a v2 Style on load
   * (`kit/model/upgrade.ts`).
   */
  private static readonly NEW_PAGE_DESIGN: SectionDesign = {
    style: 'bold',
  };

  /**
   * Resolve a free ORG-UNIQUE slug from `base`, as `base`, `base-2`, `base-3`, …
   *
   * Checks BOTH tables that share the org slug-space — `landing_pages` AND
   * `courses` — among non-deleted rows, because `cascadeCourseFromPage` writes a
   * page's slug onto its subject course, so a page slug that collides with an
   * unrelated course would surface as a raw `uq_courses_org_slug` violation on
   * the first publish rather than as a 409 here.
   *
   * ONE helper rather than a loop per write path (review: `createJourney` and
   * {@link duplicateJourneyPage} both need it): the "-2" convention, the
   * two-table space and the exhaustion behaviour are a single contract, and two
   * copies of it would drift the moment a third table joined the space.
   *
   * The SELECTs are not locks — the partial-unique indexes are the final arbiter
   * if two creates race — and on exhaustion this throws rather than falling
   * through to a colliding insert (review L3).
   *
   * MUST run inside the caller's transaction, so the slug it hands back is
   * checked against the same snapshot the insert lands in.
   */
  private async resolveFreeOrgSlug(
    tx: Parameters<Parameters<typeof this.txDb.transaction>[0]>[0],
    organizationId: string,
    base: string
  ): Promise<string> {
    for (let n = 1; n < 1000; n++) {
      const candidate = n === 1 ? base : `${base}-${n}`;
      const [pageClash] = await tx
        .select({ id: landingPages.id })
        .from(landingPages)
        .where(
          and(
            eq(landingPages.organizationId, organizationId),
            eq(landingPages.slug, candidate),
            isNull(landingPages.deletedAt)
          )
        )
        .limit(1);
      const [courseClash] = await tx
        .select({ id: courses.id })
        .from(courses)
        .where(
          and(
            eq(courses.organizationId, organizationId),
            eq(courses.slug, candidate),
            isNull(courses.deletedAt)
          )
        )
        .limit(1);
      if (
        !pageClash &&
        !courseClash &&
        !(await addressLeadsElsewhere(tx, organizationId, candidate, null))
      ) {
        return candidate;
      }
    }
    throw new ConflictError(
      'Could not find an available slug for this title — try a different title'
    );
  }

  /**
   * Create a new journey/page (as a draft) and return its page id + slug. For a
   * `course` page this is a TWO-ROW create — a `courses` row (the curriculum
   * subject) + a `landing_pages` row bound to it via `subjectType`/`subjectId` —
   * in ONE transaction, so a half-created journey can never exist. A `landing`
   * page creates only the page row. The slug is derived from the title and made
   * unique within the org (both tables share the org slug-space); resolution runs
   * inside the transaction, and the org-unique partial index is the final arbiter
   * if two creates race.
   */
  async createJourney(
    organizationId: string,
    creatorId: string,
    input: { title: string; pageType: string }
  ): Promise<{ id: string; slug: string }> {
    try {
      const title = input.title.trim();
      if (!title) {
        throw new ValidationError('A journey needs a title');
      }
      const pageType = input.pageType === 'landing' ? 'landing' : 'course';
      const base = slugifyTitle(title);

      return await this.txDb.transaction(async (tx) => {
        const slug = await this.resolveFreeOrgSlug(tx, organizationId, base);

        let subjectId: string | null = null;
        if (pageType === 'course') {
          const [course] = await tx
            .insert(courses)
            .values({
              organizationId,
              creatorId,
              slug,
              title,
              status: 'draft',
            })
            .returning({ id: courses.id });
          if (!course) {
            throw new Error('createJourney: course insert returned no row');
          }
          subjectId = course.id;
        }

        const [page] = await tx
          .insert(landingPages)
          .values({
            organizationId,
            creatorId,
            pageType,
            slug,
            title,
            status: 'draft',
            subjectType: pageType === 'course' ? 'course' : null,
            subjectId,
            sections: [],
            // An EXPLICIT look, never the implicit axis defaults (A21) — see
            // {@link CourseJourneyService.NEW_PAGE_DESIGN}.
            design: CourseJourneyService.NEW_PAGE_DESIGN,
          })
          .returning({ id: landingPages.id, slug: landingPages.slug });
        if (!page) {
          throw new Error('createJourney: landing page insert returned no row');
        }

        return { id: page.id, slug: page.slug };
      });
    } catch (error) {
      this.handleError(error, 'createJourney');
    }
  }

  /**
   * Assert a journey page exists, is org-scoped, and is not soft-deleted —
   * the ownership check a page-image upload needs BEFORE any R2 write, so a
   * foreign or missing page 404s and never seeds an orphaned object.
   *
   * Deliberately NOT a course resolution like the still-image routes use
   * (e.g. `getCourseStillImageKeys`): a page image belongs to the PAGE
   * itself (contract amendment A3), not to a `subjectType: 'course'`
   * subject, so this makes no assumption about the page's subject and works
   * for every `pageType`.
   */
  async assertJourneyPageInOrg(
    organizationId: string,
    pageId: string
  ): Promise<void> {
    try {
      const [existing] = await this.db
        .select({ id: landingPages.id })
        .from(landingPages)
        .where(
          and(
            eq(landingPages.id, pageId),
            eq(landingPages.organizationId, organizationId),
            isNull(landingPages.deletedAt)
          )
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError('Journey page not found');
      }
    } catch (error) {
      this.handleError(error, 'assertJourneyPageInOrg');
    }
  }

  /**
   * Persist the builder's draft (the frozen save command). Scoped to `(id, org)`
   * among non-deleted pages — a foreign/missing id throws `NotFoundError` (never a
   * silent cross-org write). A changed slug is collision-checked against the org's
   * other non-deleted pages AND courses first (they share one org slug-space), so
   * it surfaces as a `ConflictError` (409) rather than a raw unique-violation.
   *
   * For a COURSE page the subject course is kept in LOCKSTEP with the page
   * (Codex-xzwl5) — see {@link cascadeCourseFromPage}. Publishing the page
   * publishes the course (so the public sales page, which requires BOTH, goes
   * live in one action), unpublishing it unpublishes the course, and the course's
   * `slug`/`title` follow the page's.
   *
   * A save that names the `revision` it was made from is refused with a
   * `PreconditionFailedError` (412) when the stored page has moved on since:
   * another tab or device saved over it, and this copy would undo that save
   * (Codex-61zsk.18, {@link pageRevision}). The row is locked while it is
   * checked, so two saves made from one revision cannot both pass. A save
   * without one writes as before. Returns the page's revision after the save,
   * for the next one to name.
   */
  async saveJourneyPage(
    organizationId: string,
    // The editable fields the save touches. A structural subset of the frozen
    // `JourneyPageRecord` (minus the server-owned id-scoping fields) — declared
    // inline rather than via `Omit` because SvelteKit's `command()` infers the
    // `.nullable()` fields as optional, and a narrow accepts-what-it-uses shape
    // stays assignable from that without a boundary cast. `subjectType`/
    // `subjectId` are read from the persisted row, never the client payload.
    record: {
      id: string;
      title: string;
      slug: string;
      status: PageStatus;
      sections: PageSection[];
      brandOverrides?: BrandTokenOverrides | null;
      /**
       * The page's LOOK (the preset picker's write). OPTIONAL and treated as
       * "leave alone" when absent — never as "clear it". A client that does not
       * know about the axes (or a save issued before the draft finished loading)
       * must not silently wipe a stored bundle and drop the page back to the
       * neutral axis defaults, which for a migrated page means visibly losing its
       * appearance. There is deliberately no way to clear it: A21 requires every
       * page to hold an explicit bundle.
       */
      design?: SectionDesign;
      /**
       * The page's SEO / share metadata (the SEO panel's write). OPTIONAL and
       * treated as "leave alone" when absent, for the same reason as `design`: a
       * client that predates the field — or a save issued before the draft
       * finished loading — must not silently wipe a stored meta description.
       *
       * CLEARING IS EXPRESSED AS EMPTY STRINGS, not as an absent key: the panel
       * sends `{ title: '', description: '' }`, which persists, and the public
       * head's `||` fallbacks then derive from the page title / course lede
       * again. So a creator CAN undo their override; only "the client said
       * nothing about SEO" is treated as no instruction.
       */
      seo?: PageSeo;
      /**
       * The page's revision as the caller last read or saved it. Present, the
       * save is refused if the stored page has moved on; absent, it is not
       * checked (a caller that writes what it just read, such as a status
       * change, has nothing to lose).
       */
      revision?: string;
    }
  ): Promise<{ revision: string }> {
    // Captured inside the transaction below and read AFTER it commits — see
    // the page-image orphan scan following the try/catch for why acting on
    // "the old sections are gone" has to wait until they really are.
    let oldSections: PageSection[] | undefined;
    let revision = '';
    let backOnSale: string | null = null;

    try {
      const status: PageStatus = record.status;
      const nextSlug = record.slug.trim();
      if (!nextSlug) {
        throw new ValidationError('A journey needs a slug');
      }

      await this.txDb.transaction(async (tx) => {
        const [existing] = await tx
          .select({
            id: landingPages.id,
            slug: landingPages.slug,
            title: landingPages.title,
            status: landingPages.status,
            publishedAt: landingPages.publishedAt,
            subjectType: landingPages.subjectType,
            subjectId: landingPages.subjectId,
            brandOverrides: landingPages.brandOverrides,
            sections: landingPages.sections,
            design: landingPages.design,
            seo: landingPages.seo,
            legacySnapshot: landingPages.legacySnapshot,
          })
          .from(landingPages)
          .where(
            and(
              eq(landingPages.id, record.id),
              eq(landingPages.organizationId, organizationId),
              isNull(landingPages.deletedAt)
            )
          )
          .limit(1)
          // Held to the commit, so a second save from the same revision waits
          // and then reads this one's result, and is refused.
          .for('update');

        if (!existing) {
          throw new NotFoundError('Journey page not found');
        }
        if (
          record.revision !== undefined &&
          (await pageRevision(existing)) !== record.revision
        ) {
          throw new PreconditionFailedError(
            'This page was saved somewhere else since you opened it. Reload to keep editing.'
          );
        }
        oldSections = existing.sections;

        // The first page-kit save of a LEGACY row keeps what it replaces
        // (`LegacyPageSnapshot`): the upgraded form the editor saves has no
        // home for some authored content, and this write is where that content
        // would otherwise be lost for good. Written once, never overwritten.
        const legacySnapshot =
          existing.legacySnapshot || isPageKitDesign(existing.design)
            ? undefined
            : {
                sections: existing.sections,
                design: existing.design ?? null,
                archivedAt: new Date().toISOString(),
              };

        const subjectCourseId =
          existing.subjectType === 'course' ? existing.subjectId : null;

        // A slug change must respect the org-unique slug-space → 409, not a raw
        // constraint error. That space spans BOTH tables (`createJourney`
        // resolves against both), and the cascade below now writes the subject
        // course's slug too, so a rename is checked against courses as well —
        // otherwise a collision with an unrelated course would escape this guard
        // and surface as a raw `uq_courses_org_slug` violation.
        if (nextSlug !== existing.slug) {
          const [clash] = await tx
            .select({ id: landingPages.id })
            .from(landingPages)
            .where(
              and(
                eq(landingPages.organizationId, organizationId),
                eq(landingPages.slug, nextSlug),
                isNull(landingPages.deletedAt)
              )
            )
            .limit(1);
          if (clash && clash.id !== record.id) {
            throw new ConflictError(`The slug "${nextSlug}" is already in use`);
          }

          const [courseClash] = await tx
            .select({ id: courses.id })
            .from(courses)
            .where(
              and(
                eq(courses.organizationId, organizationId),
                eq(courses.slug, nextSlug),
                isNull(courses.deletedAt)
              )
            )
            .limit(1);
          if (
            (courseClash && courseClash.id !== subjectCourseId) ||
            (await addressLeadsElsewhere(
              tx,
              organizationId,
              nextSlug,
              subjectCourseId
            ))
          ) {
            throw new ConflictError(`The slug "${nextSlug}" is already in use`);
          }
        }
        if (subjectCourseId) {
          await keepPublicAddresses(
            tx,
            organizationId,
            subjectCourseId,
            existing,
            { slug: nextSlug, status }
          );
        }

        const publishing = status === 'published';
        const nowPublishedAt =
          publishing && !existing.publishedAt ? new Date() : undefined;

        const [saved] = await tx
          .update(landingPages)
          .set({
            title: record.title,
            slug: nextSlug,
            status,
            sections: record.sections,
            brandOverrides: record.brandOverrides,
            ...(record.design ? { design: record.design } : {}),
            ...(record.seo ? { seo: record.seo } : {}),
            ...(nowPublishedAt ? { publishedAt: nowPublishedAt } : {}),
            ...(legacySnapshot ? { legacySnapshot } : {}),
          })
          .where(
            and(
              eq(landingPages.id, record.id),
              eq(landingPages.organizationId, organizationId)
            )
          )
          // The row as stored, not as sent: the revision the next read
          // computes is of the stored columns (a `design` left alone, say).
          .returning({
            slug: landingPages.slug,
            title: landingPages.title,
            status: landingPages.status,
            brandOverrides: landingPages.brandOverrides,
            sections: landingPages.sections,
            design: landingPages.design,
            seo: landingPages.seo,
          });
        if (!saved) {
          throw new NotFoundError('Journey page not found');
        }
        revision = await pageRevision(saved);

        if (subjectCourseId) {
          backOnSale = await this.cascadeCourseFromPage(tx, {
            organizationId,
            pageId: record.id,
            courseId: subjectCourseId,
            wasPublished: existing.publishedAt !== null,
            status,
            slug: nextSlug,
            title: record.title,
            publishedAt: nowPublishedAt,
          });
        }
      });
    } catch (error) {
      this.handleError(error, 'saveJourneyPage');
    }
    // Its offer had no way in while it was off sale, and is kept for an hour.
    if (backOnSale) this.offers?.changed([backOnSale]);

    // Page images (contract amendment A3 · Codex-61zsk.10): an uploaded image
    // is referenced from ANYWHERE in `sections` as an `ImageRef = { key,
    // alt? }`, with no per-type schema knowledge, so finding what changed
    // means deep-scanning both trees for page-image keys rather than diffing
    // named columns — see `droppedPageImageKeys` (`@codex/image-processing`,
    // beside the key rules the upload and the sweep share). Any of this
    // org's pages' keys counts, not only this page's: a duplicated page
    // renders its source's keys, and dropping one must still nominate it.
    // Another org's key does not (Codex-61zsk.17): the sweep deletes one only
    // if no page in the key's OWN org references it, so a key pasted in from
    // another org can neither keep that org's image nor lose it, and
    // queueing it would only fill the queue every tenant's cleanup shares.
    //
    // What this queues is a NOMINATION, not a verdict. Undo, a duplicated
    // page and two overlapping saves can all put a reference back after the
    // save that dropped it, so the sweep re-checks the pages before it
    // deletes anything (`OrphanedFileService.isPageImageReferenced`). The
    // rows name each image's three R2 OBJECTS, not the base key a block
    // stores, because nothing lives at the base key: queueing it deleted
    // nothing while marking the row done.
    //
    // Runs AFTER the transaction above, not inside it, and in its OWN
    // try/catch that only logs: by this point the save has already
    // committed (a throw in the block above exits via `handleError` and
    // never reaches here), so a page a creator successfully saved must never
    // be reported back to them as a failure because a best-effort cleanup
    // side-channel had a bug. Scanning against a row that instead ROLLED
    // BACK would be actively wrong — it would queue a key the (unchanged)
    // old sections still hold.
    //
    // The lookups and the nomination can throw, and the try catches them:
    // the save stands, nothing is queued, and the error log names the
    // dropped keys, so what went untracked can be found and queued by hand.
    let nominated: string[] = [];
    try {
      const removedKeys = droppedPageImageKeys(oldSections, record.sections);

      if (removedKeys.length === 0) {
        return { revision };
      }

      nominated = removedKeys.slice(0, MAX_PAGE_IMAGES_NOMINATED_PER_SAVE);
      if (removedKeys.length > nominated.length) {
        this.obs.warn('Page image nominations capped for one save', {
          context: 'landing-page-image',
          pageId: record.id,
          removed: removedKeys.length,
          nominated: nominated.length,
        });
      }

      const owned = await this.pageImageKeysOfOrg(organizationId, nominated);
      if (owned.length < nominated.length) {
        this.obs.warn("Page image nominations skipped: another org's images", {
          context: 'landing-page-image',
          pageId: record.id,
          keys: nominated.filter((key) => !owned.includes(key)).slice(0, 20),
        });
      }
      const r2Keys = owned.flatMap(pageImageObjectKeys);

      if (this.orphanedFileService) {
        // Only objects an upload minted (Codex-61zsk.17). A key is text a
        // manager can write, and this queue is every tenant's: a key of
        // this org's own shape that no upload made would delay every other
        // org's cleanup. An upload records its objects as it stores them, so
        // a key with no row is fabricated, or its upload's record failed
        // (that upload logged 'keys are untracked'); either way it is
        // skipped, and the keys are logged.
        const minted =
          await this.orphanedFileService.mintedPageImageObjects(r2Keys);
        const mintedKeys = r2Keys.filter((r2Key) => minted.has(r2Key));
        if (mintedKeys.length < r2Keys.length) {
          this.obs.warn('Page image nominations skipped: no upload row', {
            context: 'landing-page-image',
            pageId: record.id,
            r2Keys: r2Keys.filter((r2Key) => !minted.has(r2Key)).slice(0, 20),
          });
        }
        await this.orphanedFileService.nominatePageImageObjects(
          mintedKeys.map((r2Key) => ({
            r2Key,
            imageType: 'page_image' as const,
            entityId: record.id,
            entityType: 'landing_page' as const,
          }))
        );
      } else {
        // The registry always supplies one (service-registry.ts, the
        // `courseJourney` getter). This degraded warn exists for instances
        // built directly, such as tests, and mirrors the one
        // `ImageProcessingService` logs in the same situation.
        this.obs.warn(
          'Page image orphan(s) detected, no orphan service configured',
          {
            context: 'landing-page-image',
            pageId: record.id,
            r2Keys,
          }
        );
      }
    } catch (scanError) {
      this.obs.error('Page image orphan scan failed after a successful save', {
        context: 'landing-page-image',
        pageId: record.id,
        keys: nominated,
        error:
          scanError instanceof Error ? scanError.message : String(scanError),
      });
    }
    return { revision };
  }

  /**
   * Which of these page-image keys were uploaded to one of `organizationId`'s
   * pages: the page id is part of the key (`pageIdOfPageImageKey`). Soft-
   * deleted pages count, as they do for the sweep, since a restore brings
   * their images back; so this is scoped by org alone, not `scopedNotDeleted`.
   */
  private async pageImageKeysOfOrg(
    organizationId: string,
    keys: string[]
  ): Promise<string[]> {
    const pageIds = [
      ...new Set(
        keys.flatMap((key) => {
          const pageId = pageIdOfPageImageKey(key);
          return pageId ? [pageId] : [];
        })
      ),
    ];
    if (pageIds.length === 0) return [];
    const pages = await this.db
      .select({ id: landingPages.id })
      .from(landingPages)
      .where(
        and(
          eq(landingPages.organizationId, organizationId),
          inArray(landingPages.id, pageIds)
        )
      );
    const own = new Set(pages.map((page) => page.id));
    return keys.filter((key) => {
      const pageId = pageIdOfPageImageKey(key);
      return pageId !== null && own.has(pageId);
    });
  }

  /**
   * Bring a course page's SUBJECT COURSE into lockstep with the page it is sold
   * through (Codex-xzwl5). Runs inside {@link saveJourneyPage}'s transaction, so
   * page and course move together or not at all.
   *
   * STATUS — the page's status is mirrored onto the course. Publish already
   * cascaded (`getCoursePage` requires BOTH rows published, so one "Publish" has
   * to move both); the missing reverse is what made a journey impossible to take
   * down. `courses.status` is the ONLY gate on `listPublishedCourses` (the
   * /explore rail), `getCourseBySlug` (the public by-slug read),
   * `getContentCourses`, `getCourseSellPreview` and the enrolled shelves — so an
   * unpublished page whose course stayed `published` left the journey listed and
   * reachable everywhere except its own sales page, which 404'd. Cascading the
   * course status fixes all of those at once; filtering any single listing on
   * "has a published landing page" would have fixed exactly one.
   *
   * Nothing else in the codebase ever writes `courses.status`, so this cascade
   * makes "the course is published ⟺ a page sells it" a real invariant rather
   * than a per-read filter.
   *
   * A course MAY be fronted by more than one page (nothing enforces 1:1 — see
   * {@link listPublishedJourneys}' dedupe), so unpublishing one page only takes
   * the course down when no OTHER published page still sells it.
   *
   * SLUG/TITLE — the page is the journey's public identity (`/journeys/:slug`
   * resolves `landing_pages.slug`), so the course follows it. A course keeping
   * its creation-time slug is what let the /explore link (course slug) and the
   * org-landing link (page slug) resolve to different URLs after a rename.
   * It follows the page that sells it, else one that did. A second page that
   * never went out, such as a duplicate, names nothing: its first autosave gave
   * a live portal the copy's title and an address where nobody finds it. And
   * of two that sell it, the one taken down hands the name to the other.
   *
   * A zero-row update means the subject course is soft-deleted or foreign: the
   * page would then claim a subject whose status/slug it cannot govern, which is
   * the divergence this method exists to close, so it throws (mirrors
   * {@link updateJourneyOffer}'s zero-row guard) and rolls the save back.
   *
   * PAYOUTS (Codex-2hxff.14) — this is the one place a course goes live, so a
   * course that earns money (`courseEarnsMoney`) is refused here with
   * `CreatorPayoutsRequiredError` unless its creator can be paid, rolling the
   * page save back with it. Only the move INTO published is checked: every
   * autosave of a live page re-sends `published`, and it must not start failing
   * because the creator's payouts lapsed afterwards. A price or tier added to a
   * course that is already live is refused where it is written
   * ({@link updateJourneyOffer}, `CourseAccessService.setTierAccess`).
   *
   * @returns the course's id when this put it back on sale after its creator
   *   had taken it off, else null
   */
  private async cascadeCourseFromPage(
    tx: Parameters<Parameters<typeof this.txDb.transaction>[0]>[0],
    input: {
      organizationId: string;
      pageId: string;
      courseId: string;
      /** The page has been out before this save. */
      wasPublished: boolean;
      status: PageStatus;
      slug: string;
      title: string;
      publishedAt: Date | undefined;
    }
  ): Promise<string | null> {
    let courseStatus: PageStatus = input.status;
    let named = { slug: input.slug, title: input.title };

    if (input.status !== CONTENT_STATUS.PUBLISHED) {
      // The other page that sells it, else one that did.
      const [other] = await tx
        .select({
          status: landingPages.status,
          slug: landingPages.slug,
          title: landingPages.title,
        })
        .from(landingPages)
        .where(
          and(
            eq(landingPages.organizationId, input.organizationId),
            eq(landingPages.subjectType, 'course'),
            eq(landingPages.subjectId, input.courseId),
            sql`(${landingPages.status} = ${CONTENT_STATUS.PUBLISHED} OR ${landingPages.publishedAt} IS NOT NULL)`,
            isNull(landingPages.deletedAt),
            ne(landingPages.id, input.pageId)
          )
        )
        // The one that names it already, where there are several.
        .orderBy(
          desc(sql`${landingPages.status} = ${CONTENT_STATUS.PUBLISHED}`),
          desc(
            sql`${landingPages.slug} = (SELECT ${courses.slug} FROM ${courses} WHERE ${courses.id} = ${input.courseId})`
          ),
          asc(landingPages.createdAt)
        )
        .limit(1);
      const sellsNow = other?.status === CONTENT_STATUS.PUBLISHED;
      if (sellsNow) courseStatus = CONTENT_STATUS.PUBLISHED;
      if (other && (sellsNow || !input.wasPublished)) {
        named = { slug: other.slug, title: other.title };
      }
    }

    // The move INTO published, the only one checked: every autosave of a
    // live page re-sends `published`.
    let goingLive: CourseSellMediaSlots | null = null;
    let backOnSale = false;
    if (courseStatus === CONTENT_STATUS.PUBLISHED) {
      const [course] = await tx
        .select({
          status: courses.status,
          slug: courses.slug,
          saleEndedAt: courses.saleEndedAt,
          creatorId: courses.creatorId,
          priceCents: courses.priceCents,
          introVideoMediaId: courses.introVideoMediaId,
          previewVideoMediaId: courses.previewVideoMediaId,
          guideVideoMediaId: courses.guideVideoMediaId,
          heroMediaId: courses.heroMediaId,
          guide: courses.guide,
        })
        .from(courses)
        .where(
          and(
            eq(courses.id, input.courseId),
            eq(courses.organizationId, input.organizationId),
            isNull(courses.deletedAt)
          )
        )
        .limit(1);
      // A missing course falls through to the zero-row guard below.
      if (
        course &&
        course.status !== CONTENT_STATUS.PUBLISHED &&
        (await courseEarnsMoney(tx, input.organizationId, {
          id: input.courseId,
          priceCents: course.priceCents,
        }))
      ) {
        await assertCourseCreatorCanBePaid(tx, course.creatorId);
      }
      if (course && course.status !== CONTENT_STATUS.PUBLISHED) {
        goingLive = course;
      }
      backOnSale = !!course?.saleEndedAt;
      // Another page takes over: people inside have links to where it was.
      if (
        course?.status === CONTENT_STATUS.PUBLISHED &&
        course.slug !== named.slug
      ) {
        await keepAddress(
          tx,
          input.organizationId,
          course.slug,
          input.courseId
        );
      }
    }

    const updated = await tx
      .update(courses)
      .set({
        ...named,
        status: courseStatus,
        ...(input.publishedAt ? { publishedAt: input.publishedAt } : {}),
        // Back on sale: clears the departure stamp (Codex-2hxff.64).
        ...(courseStatus === CONTENT_STATUS.PUBLISHED
          ? { offSaleAt: null, saleEndedAt: null }
          : {}),
      })
      .where(
        and(
          eq(courses.id, input.courseId),
          eq(courses.organizationId, input.organizationId),
          isNull(courses.deletedAt)
        )
      )
      .returning({ id: courses.id });

    if (updated.length === 0) {
      throw new NotFoundError('Journey course not found');
    }

    if (goingLive) await this.assertSellMediaNotDeleted(tx, goingLive);
    return backOnSale ? input.courseId : null;
  }

  /**
   * Refuse a course going live on a deleted sell-media item (Codex-6sbn1),
   * as content publish refuses one: a draft keeps its link, so a restore
   * heals it, but nothing may go live on it. The retired signature film is
   * not checked: nothing serves it.
   *
   * A locking read (FOR KEY SHARE), taken AFTER the course row's update has
   * locked that row, so the plan-access order (@codex/subscription
   * tier-service.ts: tiers, content, courses) is kept and media comes last.
   * A media delete holds its row FOR UPDATE while it reads the item's uses:
   * one that committed first is seen here; one that waits on this lock then
   * sees a published course, and refuses with MEDIA_IN_USE.
   *
   * @throws {CourseMediaDeletedError} naming the slots to replace
   */
  private async assertSellMediaNotDeleted(
    tx: Parameters<Parameters<typeof this.txDb.transaction>[0]>[0],
    course: CourseSellMediaSlots
  ): Promise<void> {
    const slots: [CourseMediaSlot, string | null][] = [
      ['intro', course.introVideoMediaId],
      ['reel', course.previewVideoMediaId],
      ['guide_video', course.guideVideoMediaId],
      ['hero', course.heroMediaId],
      ['guide_portrait', course.guide?.portraitMediaId ?? null],
    ];
    const ids = [
      ...new Set(slots.map(([, id]) => id).filter((id): id is string => !!id)),
    ];
    if (ids.length === 0) return;

    const live = await tx
      .select({ id: mediaItems.id })
      .from(mediaItems)
      .where(and(inArray(mediaItems.id, ids), isNull(mediaItems.deletedAt)))
      .orderBy(asc(mediaItems.id))
      .for('key share');
    const kept = new Set(live.map((row) => row.id));
    const deleted = slots
      .filter(([, id]) => id !== null && !kept.has(id))
      .map(([slot]) => slot);
    if (deleted.length > 0) throw new CourseMediaDeletedError(deleted);
  }

  /**
   * Persist the journey's OFFER — which ways-in the sales page presents and what
   * they cost (pence, GBP). This is the ONLY write path to a course's price.
   *
   * Two rows move together in ONE transaction, and that pairing is the point:
   *   - `landing_pages.offer` — the page's PRESENTATION of the ways-in (which
   *     toggles are on, the teaser prices the sell page shows).
   *   - `courses.price_cents` — the AUTHORITATIVE one-off price. It is what
   *     `deriveCheckoutOffers` reads, so a journey whose page says "£12 one-off"
   *     while this column is NULL renders "not open for enrolment just now".
   *     Writing them apart is what allowed that divergence, hence one transaction.
   *
   * Turning the one-off path OFF nulls `price_cents` — "not sold standalone" (§5),
   * the same state a never-priced course is in.
   *
   * Scoped to `(pageId, organizationId, deletedAt IS NULL)` — a foreign or missing
   * page throws `NotFoundError`, never a silent cross-org write (mirrors
   * {@link saveJourneyPage}'s guard). The subject course is re-checked inside the
   * transaction: a soft-deleted or foreign course would make the price update
   * match zero rows, re-opening the very divergence this method closes, so it
   * throws instead.
   *
   * A one-off price set or changed on a course that is already LIVE needs its
   * creator to be payable (Codex-2hxff.14), as publishing a priced course does
   * ({@link cascadeCourseFromPage}) — else the whole write is refused with
   * `CreatorPayoutsRequiredError`. Turning the price off, or leaving it as it
   * is, is never refused, and a draft is left to the publish check.
   *
   * @returns the persisted offer (the caller's saved baseline).
   */
  async updateJourneyOffer(
    organizationId: string,
    pageId: string,
    // Declared inline (not `PageOffer`) because the persisted bag is TOTAL —
    // every path explicitly on or off — while `PageOffer`'s fields are all
    // optional for the render side. The validated body satisfies this.
    offer: {
      tiersEnabled: boolean;
      subscriptionEnabled: boolean;
      subscriptionPriceCents: number | null;
      oneOffEnabled: boolean;
      oneOffPriceCents: number | null;
    }
  ): Promise<PageOffer> {
    // The course whose price the write set, once its last statement has run:
    // the bump runs then even if the commit's answer is an error (it may have
    // landed). A save refused or rolled back inside it bumps nothing.
    let priced: string | null = null;
    try {
      // An ENABLED path with no price is the silent-failure shape: the sales page
      // advertises a way in that the checkout cannot price, so it shows nothing.
      // Reject it at the boundary rather than persisting an unsellable offer.
      // `0` counts as no price: `priceCentsSchema` lets it through as "not
      // sold", and a £0 course is one the checkout refuses as `no_price`.
      if (offer.oneOffEnabled && !offer.oneOffPriceCents) {
        throw new ValidationError(
          'Set a one-off price, or turn the one-off path off'
        );
      }
      if (offer.subscriptionEnabled && !offer.subscriptionPriceCents) {
        throw new ValidationError(
          'Set a monthly price, or turn the course subscription off'
        );
      }

      const saved = await this.txDb.transaction(async (tx) => {
        let pricedCourse: string | null = null;
        const [existing] = await tx
          .select({
            id: landingPages.id,
            subjectType: landingPages.subjectType,
            subjectId: landingPages.subjectId,
          })
          .from(landingPages)
          .where(
            and(
              eq(landingPages.id, pageId),
              eq(landingPages.organizationId, organizationId),
              isNull(landingPages.deletedAt)
            )
          )
          .limit(1);

        if (!existing) {
          throw new NotFoundError('Journey page not found');
        }

        const isCoursePage =
          existing.subjectType === 'course' && existing.subjectId !== null;

        // A plain landing page has no course to sell, so a one-off purchase has
        // nowhere authoritative to live. Fail loudly rather than persist a toggle
        // no checkout can honour.
        if (offer.oneOffEnabled && !isCoursePage) {
          throw new ValidationError(
            'Only a course journey can be sold as a one-off purchase'
          );
        }

        await tx
          .update(landingPages)
          .set({ offer })
          .where(
            and(
              eq(landingPages.id, pageId),
              eq(landingPages.organizationId, organizationId)
            )
          );

        if (isCoursePage && existing.subjectId) {
          const nextPriceCents = offer.oneOffEnabled
            ? offer.oneOffPriceCents
            : null;

          const [course] = await tx
            .select({
              status: courses.status,
              creatorId: courses.creatorId,
              priceCents: courses.priceCents,
            })
            .from(courses)
            .where(
              and(
                eq(courses.id, existing.subjectId),
                eq(courses.organizationId, organizationId),
                isNull(courses.deletedAt)
              )
            )
            .limit(1);
          // A missing course falls through to the zero-row guard below.
          if (
            course?.status === CONTENT_STATUS.PUBLISHED &&
            (nextPriceCents ?? 0) > 0 &&
            nextPriceCents !== course.priceCents
          ) {
            await assertCourseCreatorCanBePaid(tx, course.creatorId);
          }

          const updated = await tx
            .update(courses)
            .set({ priceCents: nextPriceCents })
            .where(
              and(
                eq(courses.id, existing.subjectId),
                eq(courses.organizationId, organizationId),
                isNull(courses.deletedAt)
              )
            )
            .returning({ id: courses.id });

          // Zero rows ⇒ the subject course is gone or foreign. The offer bag
          // would then claim a price the checkout can never read — roll back.
          if (updated.length === 0) {
            throw new NotFoundError('Journey course not found');
          }
          pricedCourse = existing.subjectId;
        }

        priced = pricedCourse;
        return offer;
      });
      return saved;
    } catch (error) {
      return this.handleError(error, 'updateJourneyOffer');
    } finally {
      // The course's price is in its offer.
      if (priced) this.offers?.changed([priced]);
    }
  }

  /**
   * Feature (or un-feature) a journey portal on the org homepage — the ONLY write
   * path to `landing_pages.featured`.
   *
   * {@link listPublishedJourneys} has READ this column since it shipped: it filters
   * on it for the home rail (`opts.featured`) and orders featured-first for both
   * surfaces. Nothing ever wrote it, so the column was reachable only by raw SQL or
   * a seed and the rail could not be curated from the studio at all — every org's
   * "featured" rail was permanently whatever the seed happened to set.
   *
   * A SEPARATE route from the page save (`PUT :pageId`) deliberately, for the
   * reason `saveJourneyPageBodySchema`'s own doc-comment records: that body is
   * `.strict()` and shared with the builder's AUTOSAVE. Folding `featured` in would
   * either 400 every existing save (which omits the key) or — under a non-strict
   * widening — accept the value, discard it, and report "Page saved", which is the
   * silent-drop failure `offer` and `seo` already caused there. Curation is also a
   * different gesture from authoring: a creator features a finished portal from the
   * studio index without reopening or republishing its body.
   *
   * ORTHOGONAL TO PUBLISH STATUS (mirrors how `content.featured` is documented):
   * `listPublishedJourneys` filters `status = 'published'` independently of this
   * flag, so featuring a draft is harmless — it stores intent and has no public
   * effect until the page publishes. This method therefore does NOT gate on status;
   * refusing to feature a draft would only force creators into a publish-then-
   * feature ordering the read side does not require.
   *
   * Scoped to `(pageId, organizationId, deletedAt IS NULL)` — all three predicates
   * are load-bearing. Without the org clause any authenticated creator who manages
   * ANY org could feature another org's portal onto their own homepage rail, so the
   * update is scoped rather than the read pre-checked. `.returning()` + a zero-row
   * guard is the only way to tell "no such page in this org" from "updated": an
   * UPDATE without it reports success for zero matched rows, which would report a
   * cross-tenant or soft-deleted target as a successful feature (mirrors
   * {@link updateJourneyOffer}'s zero-row guard).
   *
   * `updatedAt` is NOT set here — `landing_pages.updatedAt` carries
   * `.$onUpdate(() => new Date())`, so Drizzle stamps it on every update. Setting it
   * by hand is what the sibling mutations deliberately avoid.
   */
  async setJourneyFeatured(
    organizationId: string,
    pageId: string,
    featured: boolean
  ): Promise<void> {
    try {
      const updated = await this.db
        .update(landingPages)
        .set({ featured })
        .where(
          and(
            eq(landingPages.id, pageId),
            eq(landingPages.organizationId, organizationId),
            isNull(landingPages.deletedAt)
          )
        )
        // Bare `.returning()` — `BaseService.db`'s HTTP-client type does not
        // expose the projected overload (only the tx client does), exactly as
        // `setCourseCoverImageKey` documents. The ROW COUNT is what this guard
        // needs, and a bare returning still carries it.
        .returning();

      if (updated.length === 0) {
        throw new NotFoundError('Journey page not found');
      }
    } catch (error) {
      this.handleError(error, 'setJourneyFeatured');
    }
  }

  /**
   * DUPLICATE a portal — ONE new `landing_pages` row, as a draft (Codex-c3lky).
   *
   * WHAT IS COPIED, AND WHY EACH DECISION IS A CONTRACT RATHER THAN A PREFERENCE.
   *
   * IT COPIES THE SALES PAGE, NOT THE COURSE. No `courses` row is created and no
   * curriculum is cloned: the copy carries the SOURCE's `subjectType`/`subjectId`,
   * so a duplicated course portal is a SECOND sales page in front of the SAME
   * course. That shape is already supported rather than invented here —
   * {@link cascadeCourseFromPage} documents "a course MAY be fronted by more than
   * one page (nothing enforces 1:1)" and only takes the course down when no OTHER
   * published page still sells it, and `listPublishedJourneys` dedupes by course
   * for exactly this case. The alternative (a fresh empty course) would silently
   * create a second curriculum a creator never asked for, and a `landing`-type
   * copy with no subject would be UNVIEWABLE — {@link getCoursePage} returns null
   * for a page whose `subjectType !== 'course'`, so the copy would publish to a
   * 404. The caller MUST say which one it duplicated: "duplicate portal" reads as
   * "duplicate the whole journey" to a creator, and it is not.
   *
   * EVERY SECTION GETS A NEW `id`. The builder's selection and undo/redo model
   * keys on section id (`page-builder-store` `setSectionDesignAxis`, the selection
   * cursor, the history entries), so two pages sharing section ids would share
   * selection state the moment both were open — and a stage-level design override
   * would look like it had leaked between pages. `crypto.randomUUID()`, the same
   * generator the builder's own `makeId` uses, so a copied section is
   * indistinguishable from a hand-added one.
   *
   * `design`, `brandOverrides` and `seo` ARE copied — they are what a creator
   * duplicates a page FOR. Each is spread only WHEN PRESENT, never as an explicit
   * `undefined`/`{}`: a page written before those columns existed must stay null
   * so the reader falls to the axis defaults rather than to an empty bundle
   * (`resolveDesign` is total; an explicit empty bag is not the same as absent).
   *
   * `offer` IS NOT COPIED. Money must be set deliberately. A duplicate that
   * silently carried a price is how a creator publishes a price they never chose
   * — and `landing_pages.offer` is only the PRESENTATION half: the authoritative
   * `courses.price_cents` lives on the shared course, so a copied bag would
   * advertise a way in whose price the copy does not own. The copy therefore
   * starts with no offer, exactly as a brand-new page does, and the pricing panel
   * ({@link updateJourneyOffer}) is the only thing that can give it one.
   *
   * `status` is DRAFT and `publishedAt` is null — a copy must never go live by
   * itself. `featured` is left at its column default (false) rather than copied:
   * a homepage slide is a curation decision about one portal, and inheriting it
   * would put two cards in the same rail.
   *
   * The SLUG is derived from the copy's title and VERIFIED FREE through
   * {@link resolveFreeOrgSlug} — "-copy" is not assumed to be available, and the
   * org slug-space spans `landing_pages` AND `courses`. All of it runs in ONE
   * transaction so a half-duplicated page cannot exist.
   *
   * Scoped to `(pageId, organizationId, deletedAt IS NULL)` — a foreign or
   * missing id throws `NotFoundError`, never a silent cross-org read (mirrors
   * {@link saveJourneyPage}'s guard). `creatorId` is the ACTING user, not the
   * source's: this is a new row, made now, by them.
   *
   * @returns the new page's id + slug + title, so the caller can name it and link
   *          straight to its builder.
   */
  async duplicateJourneyPage(
    organizationId: string,
    creatorId: string,
    pageId: string
  ): Promise<{ id: string; slug: string; title: string }> {
    try {
      return await this.txDb.transaction(async (tx) => {
        const [source] = await tx
          .select({
            pageType: landingPages.pageType,
            title: landingPages.title,
            subjectType: landingPages.subjectType,
            subjectId: landingPages.subjectId,
            brandOverrides: landingPages.brandOverrides,
            sections: landingPages.sections,
            design: landingPages.design,
            seo: landingPages.seo,
          })
          .from(landingPages)
          .where(
            and(
              eq(landingPages.id, pageId),
              eq(landingPages.organizationId, organizationId),
              isNull(landingPages.deletedAt)
            )
          )
          .limit(1);

        if (!source) {
          throw new NotFoundError('Journey page not found');
        }

        // `varchar(500)`, and the save schema caps `title` at 500 too — so the
        // suffix is applied and then bounded, rather than allowed to make a
        // freshly-duplicated page unsaveable in the builder.
        const title = `${source.title} (copy)`.slice(0, 500);
        const slug = await this.resolveFreeOrgSlug(
          tx,
          organizationId,
          slugifyTitle(title)
        );

        const sections = ((source.sections as PageSection[]) ?? []).map(
          (section) => ({ ...section, id: crypto.randomUUID() })
        );

        const [page] = await tx
          .insert(landingPages)
          .values({
            organizationId,
            creatorId,
            pageType: source.pageType,
            slug,
            title,
            status: CONTENT_STATUS.DRAFT,
            subjectType: source.subjectType,
            subjectId: source.subjectId,
            brandOverrides: source.brandOverrides,
            sections,
            ...(source.design ? { design: source.design } : {}),
            ...(source.seo ? { seo: source.seo } : {}),
          })
          .returning({
            id: landingPages.id,
            slug: landingPages.slug,
            title: landingPages.title,
          });

        if (!page) {
          throw new Error(
            'duplicateJourneyPage: landing page insert returned no row'
          );
        }

        return { id: page.id, slug: page.slug, title: page.title };
      });
    } catch (error) {
      this.handleError(error, 'duplicateJourneyPage');
    }
  }

  /**
   * SOFT-DELETE a portal's landing page — `deleted_at`, never a `DELETE`
   * (Codex-c3lky). Every read in this service already filters
   * `deletedAt IS NULL`, and both org-unique slug indexes are partial on the same
   * predicate, so the slug returns to the org's slug-space the moment this runs.
   *
   * A PUBLISHED PAGE IS REFUSED, and that is the product decision rather than a
   * missing feature. Deleting a live page would leave `courses.status` at
   * 'published' with no sales page behind it — the course would stay listed on
   * /explore, resolvable by {@link getCourseBySlug}, and present on the enrolled
   * shelves and the course dashboard, while `/journeys/:slug` 404'd. That is
   * exactly the divergence {@link cascadeCourseFromPage} exists to prevent, and
   * the cascade is only reachable through {@link saveJourneyPage} — so the honest
   * answer is a 409 naming the next step, not a second status writer here or a
   * warning on a destructive act. "Unpublish, then delete" is a real path: the
   * list's own Unpublish runs through that cascade.
   *
   * WHAT SURVIVES: the subject course, its curriculum, every purchase and every
   * `practice_completions` row. This method touches ONE column on ONE row. The
   * course is deliberately NOT cascaded — a course can be fronted by more than
   * one page (see {@link duplicateJourneyPage}), and retiring a body of work plus
   * a payment history as a side effect of removing a sales page is not something
   * a creator can undo from the studio. The consequence is that a course-page
   * delete leaves the course row holding its slug in the org slug-space; that is
   * a known, recoverable wart (clear `deleted_at` to restore the page), and it is
   * preferred to an irreversible one.
   *
   * ROW-LOCKED (`.for('update')`) rather than a read-then-write on the HTTP
   * client: the status check and the write must see the same row, or a publish
   * landing between them would let a live page be deleted — the single case this
   * method exists to refuse.
   *
   * Scoped to `(pageId, organizationId, deletedAt IS NULL)`. A foreign, missing
   * or already-deleted id throws `NotFoundError` (mirrors
   * {@link setJourneyFeatured}'s zero-row guard), so a repeat delete is a clean
   * 404 rather than a silent success.
   */
  async deleteJourneyPage(
    organizationId: string,
    pageId: string
  ): Promise<void> {
    try {
      await this.txDb.transaction(async (tx) => {
        const [existing] = await tx
          .select({
            id: landingPages.id,
            status: landingPages.status,
          })
          .from(landingPages)
          .where(
            and(
              eq(landingPages.id, pageId),
              eq(landingPages.organizationId, organizationId),
              isNull(landingPages.deletedAt)
            )
          )
          .for('update')
          .limit(1);

        if (!existing) {
          throw new NotFoundError('Journey page not found');
        }

        if (existing.status === CONTENT_STATUS.PUBLISHED) {
          throw new ConflictError(
            'Unpublish this portal before deleting it — while it is published its course stays live everywhere else'
          );
        }

        await tx
          .update(landingPages)
          .set({ deletedAt: new Date() })
          .where(
            and(
              eq(landingPages.id, pageId),
              eq(landingPages.organizationId, organizationId)
            )
          );
      });
    } catch (error) {
      this.handleError(error, 'deleteJourneyPage');
    }
  }

  // ── Sell media + cover (Codex-eqh0z — the media WRITE path) ────────────────
  //
  // Before this, `courses.introVideoMediaId` / `previewVideoMediaId` /
  // `guideVideoMediaId` / `guide.portraitMediaId` were READ-ONLY codebase-wide:
  // `getCourseSellPreview` projected them, but nothing could ever set them, so
  // the `introVideo`, `reel` and `guide` sections could never show their primary
  // content. These three methods are that missing write path.

  /**
   * Read the journey's SELL MEDIA — the six `media_items` refs the sales page's
   * `hero` / `introVideo` / `reel` / `guide` sections resolve, plus the THREE
   * UPLOADED still URLs (the card cover, the hero image since A32, and the guide's
   * signature since Codex-wqxv4's named-slot half).
   *
   * `heroImageUrl` and `signatureImageUrl` here are the UPLOADS only —
   * deliberately NOT their public fallback chains. The panel needs to know whether
   * an upload EXISTS, because that is what its Replace / Remove affordances act
   * on; resolving the chain here would make a video's poster frame
   * indistinguishable from an uploaded file and offer the creator a "Remove" that
   * removes nothing. The public read ({@link getCourseSellPreview}) owns both
   * chains.
   *
   * Org-scoped through {@link resolveCourseIdForPage} (a foreign, missing, or
   * non-course page 404s), then re-scoped on the course row itself as
   * defence-in-depth. `r2PublicUrlBase` is env-owned and supplied by the route.
   * `viewerId` is the session user, whose own library the panel's
   * preview-only set covers too (`previewOnlyMediaIds`, owner P10).
   */
  async getJourneySellMedia(
    organizationId: string,
    pageId: string,
    r2PublicUrlBase?: string,
    viewerId?: string
  ): Promise<JourneySellMedia> {
    try {
      const courseId = await this.resolveCourseIdForPage(
        organizationId,
        pageId
      );

      // Owner P10: the films a visitor sees only as the 30-second preview, for
      // the panel's note, read beside the row rather than after it. This
      // course's film slots plus, given the viewer, their own library (what the
      // picker lists), so a pick not yet saved is named too.
      const [[row], previewOnlyMediaIds] = await Promise.all([
        this.db
          .select({
            introVideoMediaId: courses.introVideoMediaId,
            previewVideoMediaId: courses.previewVideoMediaId,
            guideVideoMediaId: courses.guideVideoMediaId,
            heroMediaId: courses.heroMediaId,
            signatureMediaId: courses.signatureMediaId,
            guide: courses.guide,
            coverImageKey: courses.coverImageKey,
            coverEngraving: courses.coverEngraving,
            heroImageKey: courses.heroImageKey,
            signatureImageKey: courses.signatureImageKey,
            guidePictureKey: courses.guidePictureKey,
          })
          .from(courses)
          .where(
            and(
              eq(courses.id, courseId),
              eq(courses.organizationId, organizationId),
              isNull(courses.deletedAt)
            )
          )
          .limit(1),
        findPreviewOnlyMedia(this.db, { organizationId, courseId, viewerId }),
      ]);

      if (!row) {
        throw new NotFoundError('Journey course not found');
      }

      return {
        courseId,
        introVideoMediaId: row.introVideoMediaId,
        previewVideoMediaId: row.previewVideoMediaId,
        guideVideoMediaId: row.guideVideoMediaId,
        guidePortraitMediaId: row.guide?.portraitMediaId ?? null,
        heroMediaId: row.heroMediaId,
        signatureMediaId: row.signatureMediaId,
        missingMedia: await this.readMissingSellMedia(this.db, row),
        coverKey: row.coverImageKey,
        coverImageUrl: resolveCourseCoverUrl(
          row.coverImageKey,
          r2PublicUrlBase
        ),
        coverEngraving: resolveCoverEngraving(row, r2PublicUrlBase),
        heroImageUrl: resolveCourseHeroUrl(row.heroImageKey, r2PublicUrlBase),
        signatureImageUrl: resolveCourseSignatureUrl(
          row.signatureImageKey,
          r2PublicUrlBase
        ),
        guidePictureUrl: resolveCourseHeroUrl(
          row.guidePictureKey,
          r2PublicUrlBase
        ),
        previewOnlyMediaIds,
      };
    } catch (error) {
      this.handleError(error, 'getJourneySellMedia');
    }
  }

  /**
   * Persist the journey's SELL MEDIA — a TOTAL write of the six media slots.
   *
   * Total, not merge: every slot is set to exactly what the caller sends, so
   * `null` CLEARS. A merge shape could only ever set a video, never unset one,
   * which is why the validated body defaults each absent slot to `null`.
   *
   * SCOPING — every id the write ATTACHES (non-null, and not the slot's
   * stored id) is verified BEFORE the write, inside its transaction, under a
   * locking read (see {@link assertMediaItemsInOrg}): the media must exist, be
   * non-deleted, and belong to a creator holding an ACTIVE membership in this
   * org. A foreign id throws `ForbiddenError` and NOTHING is written —
   * `media_items` carries no `organization_id`, so creator-membership is the
   * org boundary, and the FK alone would happily accept another org's media.
   * A stored id sent back unchanged is not re-checked, so a slot whose item
   * was deleted since never blocks a save of the others (Codex-6sbn1).
   *
   * TYPE — the same pass also refuses a non-video item in a
   * STILL slot (see {@link assertMediaItemsInOrg}'s `stillSlots` argument). Three
   * of the six slots draw a frame rather than play a stream, and an AUDIO item has
   * `thumbnailKey = null` BY CONSTRUCTION, so accepting one wrote a value that
   * `toStill` could only ever resolve to null: the write returned 200, the panel
   * marked itself clean, and the hero kept drawing its synthetic plate with
   * nothing anywhere saying why. The UI filters its pickers too, but the UI is
   * not the boundary — a section inspector, a replayed request or a future picker
   * would each have to re-derive the rule.
   *
   * `guide.portraitMediaId` lives inside the `guide` jsonb, so it is merged into
   * the existing bag rather than replacing it — writing a bare
   * `{ portraitMediaId }` would silently destroy the guide's name/bio/quote.
   * The read-then-merge runs INSIDE the transaction so a concurrent guide edit
   * cannot interleave.
   *
   * @returns the persisted shape (the caller's saved baseline).
   */
  async updateJourneySellMedia(
    organizationId: string,
    pageId: string,
    input: {
      introVideoMediaId: string | null;
      previewVideoMediaId: string | null;
      guideVideoMediaId: string | null;
      guidePortraitMediaId: string | null;
      /** A27 (Codex-wqxv4) — the hero still. */
      heroMediaId: string | null;
      /**
       * A27 (Codex-wqxv4) — the retired "Signature film" (Codex-61zsk.47):
       * written as sent, but never read for the sign-off; the stored value is
       * not re-checked (see below).
       */
      signatureMediaId: string | null;
    },
    /**
     * Env-owned CDN base, supplied by the route exactly as
     * {@link getJourneySellMedia} takes it.
     *
     * It is here so the echoed shape can resolve the two UPLOADED still URLs
     * ITSELF. This method used to return `coverImageUrl: null` unconditionally —
     * "rather than inventing a base URL", which was the right instinct with no
     * base in scope — and the ROUTE compensated by issuing a second, full
     * `getJourneySellMedia` read purely to recover that one field. So the bug was
     * never user-visible; the cost was a compensation the next still had to
     * remember. A32's hero image is that next still, and it would have needed the
     * same patch in the same place. Taking the base makes the echo true at the
     * source and lets the route drop the extra round-trip.
     *
     * Omitted ⇒ both URLs resolve to null, which is the old behaviour, so an
     * older caller is unaffected.
     */
    r2PublicUrlBase?: string
  ): Promise<JourneySellMedia> {
    try {
      const courseId = await this.resolveCourseIdForPage(
        organizationId,
        pageId
      );

      return await this.txDb.transaction(async (tx) => {
        const [existing] = await tx
          .select({
            guide: courses.guide,
            introVideoMediaId: courses.introVideoMediaId,
            previewVideoMediaId: courses.previewVideoMediaId,
            guideVideoMediaId: courses.guideVideoMediaId,
            heroMediaId: courses.heroMediaId,
            signatureMediaId: courses.signatureMediaId,
          })
          .from(courses)
          .where(
            and(
              eq(courses.id, courseId),
              eq(courses.organizationId, organizationId),
              isNull(courses.deletedAt)
            )
          )
          .limit(1);

        if (!existing) {
          throw new NotFoundError('Journey course not found');
        }

        // Only an id that CHANGES is checked: an attach. The write is total,
        // so the builder sends back every slot it holds, and a stored item
        // deleted since (Codex-6sbn1 lets a delete go ahead when only drafts
        // use it; the draft keeps its link so a restore heals it) would fail
        // every later save, and the creator could save nothing until they
        // replaced it. The retired "Signature film" (Codex-61zsk.47), which no
        // surface offers, was the first case of this.
        const attached = (sent: string | null, stored: string | null) =>
          sent !== null && sent !== stored ? sent : null;
        const portrait = attached(
          input.guidePortraitMediaId,
          existing.guide?.portraitMediaId ?? null
        );
        const hero = attached(input.heroMediaId, existing.heroMediaId);
        const signature = attached(
          input.signatureMediaId,
          existing.signatureMediaId
        );

        // Inside the transaction, with a locking read: a media delete holds
        // the row FOR UPDATE while it checks the item's uses, so an attach
        // that started after it waits, finds it deleted and refuses
        // (Codex-6sbn1). A refusal rolls back a transaction that has written
        // nothing.
        //
        // `stillSlots` names the three slots that DRAW a frame rather than play a
        // stream. The three clip slots are deliberately absent from it: `reel`'s
        // `waveform` composition is audio-first, so tightening those would break a
        // shipped composition.
        await this.assertMediaItemsInOrg(
          organizationId,
          [
            attached(input.introVideoMediaId, existing.introVideoMediaId),
            attached(input.previewVideoMediaId, existing.previewVideoMediaId),
            attached(input.guideVideoMediaId, existing.guideVideoMediaId),
            portrait,
            hero,
            signature,
          ],
          [
            { label: 'Hero image', mediaId: hero },
            { label: 'Guide portrait', mediaId: portrait },
            { label: 'Guide signature', mediaId: signature },
          ],
          tx
        );

        // Merge the portrait into the existing guide bag. A portrait with no
        // guide at all still needs somewhere to live, so seed a minimal bag
        // (`name: ''`) rather than dropping the creator's selection silently.
        const guide: CourseGuide | null =
          input.guidePortraitMediaId === null && !existing.guide
            ? null
            : {
                ...(existing.guide ?? { name: '' }),
                ...(input.guidePortraitMediaId === null
                  ? { portraitMediaId: undefined }
                  : { portraitMediaId: input.guidePortraitMediaId }),
              };

        const updated = await tx
          .update(courses)
          .set({
            introVideoMediaId: input.introVideoMediaId,
            previewVideoMediaId: input.previewVideoMediaId,
            guideVideoMediaId: input.guideVideoMediaId,
            heroMediaId: input.heroMediaId,
            signatureMediaId: input.signatureMediaId,
            guide,
          })
          .where(
            and(
              eq(courses.id, courseId),
              eq(courses.organizationId, organizationId),
              isNull(courses.deletedAt)
            )
          )
          .returning({
            introVideoMediaId: courses.introVideoMediaId,
            previewVideoMediaId: courses.previewVideoMediaId,
            guideVideoMediaId: courses.guideVideoMediaId,
            heroMediaId: courses.heroMediaId,
            signatureMediaId: courses.signatureMediaId,
            guide: courses.guide,
            coverImageKey: courses.coverImageKey,
            coverEngraving: courses.coverEngraving,
            heroImageKey: courses.heroImageKey,
            signatureImageKey: courses.signatureImageKey,
            guidePictureKey: courses.guidePictureKey,
          });

        // Zero rows ⇒ the course was soft-deleted between the resolve and the
        // write. Reporting success would tell the builder its media persisted
        // when it did not, so roll back and 404 instead.
        const [row] = updated;
        if (!row) {
          throw new NotFoundError('Journey course not found');
        }

        return {
          courseId,
          introVideoMediaId: row.introVideoMediaId,
          previewVideoMediaId: row.previewVideoMediaId,
          guideVideoMediaId: row.guideVideoMediaId,
          guidePortraitMediaId: row.guide?.portraitMediaId ?? null,
          heroMediaId: row.heroMediaId,
          signatureMediaId: row.signatureMediaId,
          missingMedia: await this.readMissingSellMedia(tx, row),
          // The cover and the hero image are written by their own multipart
          // endpoints, but their STORED keys come back on this same `.returning()`
          // row — so resolving them here costs nothing and makes the echo true.
          //
          // This used to be a hard `coverImageUrl: null` ("rather than inventing a
          // base URL"), and the route compensated with a whole second
          // `getJourneySellMedia` read to recover the one field. That worked, but
          // it put the correction one layer away from the cause, where the NEXT
          // still to be added has to notice and repeat it. See the
          // `r2PublicUrlBase` parameter doc.
          coverKey: row.coverImageKey,
          coverImageUrl: resolveCourseCoverUrl(
            row.coverImageKey,
            r2PublicUrlBase
          ),
          coverEngraving: resolveCoverEngraving(row, r2PublicUrlBase),
          heroImageUrl: resolveCourseHeroUrl(row.heroImageKey, r2PublicUrlBase),
          signatureImageUrl: resolveCourseSignatureUrl(
            row.signatureImageKey,
            r2PublicUrlBase
          ),
          guidePictureUrl: resolveCourseHeroUrl(
            row.guidePictureKey,
            r2PublicUrlBase
          ),
        };
      });
    } catch (error) {
      this.handleError(error, 'updateJourneySellMedia');
    }
  }

  /**
   * Persist (or clear) the subject course's cover R2 key, org-scoped.
   *
   * The DB half of the cover upload: `ImageProcessingService.processCourseCover`
   * owns the R2 variants and returns the base key, and this owns the scoped
   * write — the same split `categories` uses, so no scope logic is duplicated in
   * the image layer. Pass `null` to clear; the caller then deletes the folder
   * the key named (`ImageProcessingService.deleteDroppedStill`), because each
   * upload goes to a new folder and nothing would overwrite it (Codex-kk9nv.5).
   *
   * The old cover's drawings go in the same write: they are of that cover, and
   * must never stand over another. The row is locked first, so drawings that
   * arrive meanwhile either are the ones answered here or find the cover gone.
   *
   * @returns the persisted key (null when cleared), and the drawings the row
   *   no longer names, whose files the caller then deletes
   *   (`ImageProcessingService.dropCoverEngraving`).
   */
  async setCourseCoverImageKey(
    organizationId: string,
    pageId: string,
    coverImageKey: string | null
  ): Promise<{
    courseId: string;
    coverImageKey: string | null;
    droppedEngraving: CoverDrawing | null;
  }> {
    try {
      const courseId = await this.resolveCourseIdForPage(
        organizationId,
        pageId
      );
      return await this.txDb.transaction(async (tx) => {
        const before = await this.lockCourseCover(tx, organizationId, courseId);
        await tx
          .update(courses)
          .set({ coverImageKey, coverEngraving: null })
          .where(eq(courses.id, courseId));
        return {
          courseId,
          coverImageKey,
          droppedEngraving: drawingOf(courseId, before),
        };
      });
    } catch (error) {
      this.handleError(error, 'setCourseCoverImageKey');
    }
  }

  /**
   * The cover some drawings were sent for, before any file of theirs is kept.
   * `coverKey` is what the sender says they were drawn from: it is compared
   * with the stored key and goes no further, so a file is only ever written
   * under the key answered here.
   *
   * @throws {NotFoundError} Not this org's portal, or it has no cover.
   * @throws {ConflictError} The cover has changed since they were drawn.
   */
  async getCoverToDraw(
    organizationId: string,
    pageId: string,
    coverKey: string
  ): Promise<{
    courseId: string;
    coverImageKey: string;
    coverEngraving: string | null;
  }> {
    const { courseId, coverImageKey, coverEngraving } =
      await this.getCourseStillImageKeys(organizationId, pageId);
    if (!coverImageKey) throw new NotFoundError('This portal has no cover');
    if (coverImageKey !== coverKey) throw new ConflictError(COVER_CHANGED);
    return { courseId, coverImageKey, coverEngraving };
  }

  /** The public addresses of a cover's drawings, as every portal row has them. */
  coverEngravingUrls(
    coverImageKey: string,
    word: string,
    r2PublicUrlBase: string | undefined
  ): CoverEngraving | null {
    return resolveCoverEngraving(
      { coverImageKey, coverEngraving: word },
      r2PublicUrlBase
    );
  }

  /**
   * Name a cover's new drawings on its portal, org-scoped: the DB half of
   * `ImageProcessingService.keepCoverEngraving`, which wrote their files.
   *
   * @param drawing.coverImageKey - The cover they were drawn from.
   * @returns the drawings they replaced, whose files then go.
   * @throws {ConflictError} The cover has changed since they were drawn.
   */
  async setCourseCoverEngraving(
    organizationId: string,
    pageId: string,
    drawing: { coverImageKey: string; word: string }
  ): Promise<{ replaced: CoverDrawing | null }> {
    try {
      const courseId = await this.resolveCourseIdForPage(
        organizationId,
        pageId
      );
      return await this.txDb.transaction(async (tx) => {
        const before = await this.lockCourseCover(tx, organizationId, courseId);
        if (before.coverImageKey !== drawing.coverImageKey) {
          throw new ConflictError(COVER_CHANGED);
        }
        await tx
          .update(courses)
          .set({ coverEngraving: drawing.word })
          .where(eq(courses.id, courseId));
        return { replaced: drawingOf(courseId, before) };
      });
    } catch (error) {
      this.handleError(error, 'setCourseCoverEngraving');
    }
  }

  /** The course's cover and its drawings' word, with the row held for a write. */
  private async lockCourseCover(
    tx: Parameters<Parameters<typeof this.txDb.transaction>[0]>[0],
    organizationId: string,
    courseId: string
  ): Promise<{ coverImageKey: string | null; coverEngraving: string | null }> {
    const [row] = await tx
      .select({
        coverImageKey: courses.coverImageKey,
        coverEngraving: courses.coverEngraving,
      })
      .from(courses)
      .where(
        and(
          eq(courses.id, courseId),
          eq(courses.organizationId, organizationId),
          isNull(courses.deletedAt)
        )
      )
      .limit(1)
      .for('update');
    if (!row) throw new NotFoundError('Journey course not found');
    return row;
  }

  /**
   * Persist (or clear) the subject course's HERO IMAGE R2 key, org-scoped
   * (Codex-490z7, contract amendment A32).
   *
   * The DB half of the hero-image upload, and a deliberate sibling of
   * {@link setCourseCoverImageKey}: `ImageProcessingService.processCourseHero`
   * owns the R2 variants and returns the base key, this owns the scoped write.
   * Same split, same reason — no scope logic in the image layer.
   *
   * Pass `null` to clear; the caller then deletes the folder the key named,
   * as {@link setCourseCoverImageKey} describes.
   *
   * Clearing does NOT leave the hero empty — it drops the page back to A32's next
   * link, `heroMediaId`'s poster frame, and then to the synthetic plate. That is
   * why this is a separate column from `heroMediaId` rather than a replacement
   * for it.
   *
   * @returns the persisted key (null when cleared).
   */
  async setCourseHeroImageKey(
    organizationId: string,
    pageId: string,
    heroImageKey: string | null
  ): Promise<{ courseId: string; heroImageKey: string | null }> {
    try {
      const courseId = await this.resolveCourseIdForPage(
        organizationId,
        pageId
      );

      const updated = await this.db
        .update(courses)
        .set({ heroImageKey })
        .where(
          and(
            eq(courses.id, courseId),
            eq(courses.organizationId, organizationId),
            isNull(courses.deletedAt)
          )
        )
        // Bare `.returning()` — `BaseService.db`'s HTTP-client type does not
        // expose the projected overload (only the tx client does), exactly as
        // `setCourseCoverImageKey` documents.
        .returning();

      const [row] = updated;
      if (!row) {
        throw new NotFoundError('Journey course not found');
      }
      return { courseId, heroImageKey: row.heroImageKey };
    } catch (error) {
      this.handleError(error, 'setCourseHeroImageKey');
    }
  }

  /**
   * Persist (or clear) the subject course's SIGNATURE IMAGE R2 key, org-scoped
   * (Codex-wqxv4's named-slot half).
   *
   * The DB half of the signature upload, and the third sibling of
   * {@link setCourseCoverImageKey} / {@link setCourseHeroImageKey}:
   * `ImageProcessingService.processCourseSignature` owns the R2 variants and
   * returns the base key, this owns the scoped write. Same split, same reason —
   * no scope logic in the image layer.
   *
   * Pass `null` to clear; the caller then deletes the folder the key named,
   * as {@link setCourseCoverImageKey} describes.
   *
   * Clearing leaves the letter signed with the typeset name alone: the upload is
   * the signature's only source (Codex-61zsk.47). `signatureMediaId`'s poster
   * frame used to stand in, which is why this is a separate column rather than
   * a replacement for the media ref.
   *
   * @returns the persisted key (null when cleared).
   */
  async setCourseSignatureImageKey(
    organizationId: string,
    pageId: string,
    signatureImageKey: string | null
  ): Promise<{ courseId: string; signatureImageKey: string | null }> {
    try {
      const courseId = await this.resolveCourseIdForPage(
        organizationId,
        pageId
      );

      const updated = await this.db
        .update(courses)
        .set({ signatureImageKey })
        .where(
          and(
            eq(courses.id, courseId),
            eq(courses.organizationId, organizationId),
            isNull(courses.deletedAt)
          )
        )
        // Bare `.returning()` — `BaseService.db`'s HTTP-client type does not
        // expose the projected overload (only the tx client does), exactly as
        // `setCourseCoverImageKey` documents.
        .returning();

      const [row] = updated;
      if (!row) {
        throw new NotFoundError('Journey course not found');
      }
      return { courseId, signatureImageKey: row.signatureImageKey };
    } catch (error) {
      this.handleError(error, 'setCourseSignatureImageKey');
    }
  }

  /**
   * The offered sell slots' items whose media was deleted (Codex-6sbn1): the
   * slot keeps the id, so the panel needs this to say "Media missing". One
   * read, and none when every slot is empty. The retired signature film is
   * left out: no picker offers it.
   */
  private async readMissingSellMedia(
    db: Pick<typeof this.db, 'select'>,
    row: {
      introVideoMediaId: string | null;
      previewVideoMediaId: string | null;
      guideVideoMediaId: string | null;
      heroMediaId: string | null;
      guide: CourseGuide | null;
    }
  ): Promise<{ id: string; title: string }[]> {
    const ids = [
      row.introVideoMediaId,
      row.previewVideoMediaId,
      row.guideVideoMediaId,
      row.heroMediaId,
      row.guide?.portraitMediaId ?? null,
    ].filter((id): id is string => !!id);
    if (ids.length === 0) return [];
    return db
      .select({ id: mediaItems.id, title: mediaItems.title })
      .from(mediaItems)
      .where(
        and(
          inArray(mediaItems.id, [...new Set(ids)]),
          isNotNull(mediaItems.deletedAt)
        )
      );
  }

  /**
   * Guard: every non-null media id exists, is non-deleted, and belongs to a
   * creator with an ACTIVE membership in `organizationId`. Throws
   * `ForbiddenError` naming the offending id otherwise.
   *
   * `media_items` has NO `organization_id` column — its only link to an org is
   * `creatorId → organization_memberships`. So creator-membership IS the org
   * boundary here, and it has to be checked explicitly: the FK on
   * `courses.intro_video_media_id` references `media_items(id)` with no org
   * predicate, so without this check a manager of org A could attach org B's
   * private media to org A's public sales page and the database would accept it.
   *
   * Nulls are skipped (clearing a slot needs no ownership) and duplicates are
   * de-duplicated, so one id used in two slots costs one row.
   *
   * Runs inside the write's transaction `tx`, as a LOCKING read (FOR KEY
   * SHARE OF media_items): a media delete holds the row FOR UPDATE while it
   * checks the item's uses, so an attach that started after it waits, re-reads
   * the row, finds it deleted and refuses (Codex-6sbn1). A membership is
   * unique per (org, user), so the join yields one row per item and needs no
   * DISTINCT (which a locking read can't take).
   *
   * SECOND JOB — `stillSlots` (P3, Codex-490z7's sibling defect). The same rows
   * already carry `mediaType`, so the slots that draw a FRAME rather than play a
   * stream are type-checked here rather than in a second query. An AUDIO item has
   * `thumbnailKey = null` by construction (`@codex/transcoding` `paths.ts` returns
   * null for any non-video, and the ready-row CHECK asks only for a `waveformKey`),
   * so `getCourseSellPreview`'s `toStill` can only ever resolve one to null: the
   * write succeeded, the panel went clean, and the hero silently kept its
   * synthetic plate. Refusing it here is the only place that cannot be bypassed —
   * the panel, the section inspector and any future picker all funnel through this
   * one write.
   *
   * `ValidationError`, not `ForbiddenError`: the item IS the caller's, it is
   * simply the wrong KIND for that slot, and the message has to say which slot or
   * a creator with six pickers cannot act on it.
   */
  private async assertMediaItemsInOrg(
    organizationId: string,
    mediaIds: readonly (string | null)[],
    stillSlots: readonly { label: string; mediaId: string | null }[],
    tx: Parameters<Parameters<typeof this.txDb.transaction>[0]>[0]
  ): Promise<void> {
    const wanted = [...new Set(mediaIds.filter((id): id is string => !!id))];
    if (wanted.length === 0) return;

    const rows = await tx
      .select({ id: mediaItems.id, mediaType: mediaItems.mediaType })
      .from(mediaItems)
      .innerJoin(
        organizationMemberships,
        and(
          eq(organizationMemberships.userId, mediaItems.creatorId),
          eq(organizationMemberships.organizationId, organizationId),
          eq(organizationMemberships.status, 'active')
        )
      )
      .where(and(inArray(mediaItems.id, wanted), isNull(mediaItems.deletedAt)))
      .for('key share', { of: mediaItems });

    const allowed = new Set(rows.map((r) => r.id));
    const rejected = wanted.find((id) => !allowed.has(id));
    if (rejected) {
      // ForbiddenError, not NotFoundError: the caller IS authenticated and IS an
      // org manager — the media simply is not theirs to attach. A 404 would read
      // as "bad id" and invite a retry loop against another org's id space.
      throw new ForbiddenError('Media item does not belong to this space', {
        mediaItemId: rejected,
      });
    }

    // Ownership first, THEN type: a foreign id must not be told what kind of
    // item it is, and the ownership error is the more specific fact.
    const typeById = new Map(rows.map((r) => [r.id, r.mediaType]));
    for (const slot of stillSlots) {
      if (!slot.mediaId) continue;
      const mediaType = typeById.get(slot.mediaId);
      if (mediaType && mediaType !== 'video') {
        throw new ValidationError(
          `${slot.label} needs a video — a ${mediaType} item has no frame to show.`,
          { mediaItemId: slot.mediaId, mediaType }
        );
      }
    }
  }

  /**
   * One of a portal's own pictures: the guide's, or a stage's. Asked before an
   * upload is stored, so a page of another space, or a stage that is not in
   * this portal, is refused before any file exists.
   *
   * @throws {NotFoundError} No such portal here, or no such stage in it.
   */
  async getPortalPicture(
    organizationId: string,
    pageId: string,
    target: PortalPictureTarget
  ): Promise<StoredPortalPicture> {
    try {
      const courseId = await this.resolveCourseIdForPage(
        organizationId,
        pageId
      );
      return await readPortalPicture(this.db, {
        organizationId,
        courseId,
        target,
      });
    } catch (error) {
      this.handleError(error, 'getPortalPicture');
    }
  }

  /**
   * Write that picture's key, or clear it with null: the DB half of
   * `ImageProcessingService.processPortalPicture`.
   *
   * @returns The key it replaced, read with the row held. When two uploads
   *   meet it is the other's, not the one read before: its files then go
   *   (`ImageProcessingService.deleteDroppedStill`).
   */
  async setPortalPicture(
    organizationId: string,
    pageId: string,
    target: PortalPictureTarget,
    key: string | null
  ): Promise<{ replaced: string | null }> {
    try {
      const courseId = await this.resolveCourseIdForPage(
        organizationId,
        pageId
      );
      return await this.txDb.transaction((tx) =>
        writePortalPicture(tx, { organizationId, courseId, target }, key)
      );
    } catch (error) {
      this.handleError(error, 'setPortalPicture');
    }
  }

  // ── Curriculum editor (Codex-03cwh — admin two-pane editor) ────────────────

  /**
   * Resolve the subject COURSE id for a landing-page id, org-scoped. The
   * curriculum editor addresses a journey by its landing-page id (the studio
   * URL `/studio/journeys/[id]/curriculum`), but the curriculum belongs to the
   * subject course. Scoped to `(id, organizationId, deletedAt IS NULL)` — a
   * foreign, missing, or non-course page throws `NotFoundError` (never a
   * cross-org read; mirrors {@link saveJourneyPage}'s guard shape).
   */
  async resolveCourseIdForPage(
    organizationId: string,
    pageId: string
  ): Promise<string> {
    try {
      const [page] = await this.db
        .select({
          subjectId: landingPages.subjectId,
          subjectType: landingPages.subjectType,
        })
        .from(landingPages)
        .where(
          and(
            eq(landingPages.id, pageId),
            eq(landingPages.organizationId, organizationId),
            isNull(landingPages.deletedAt)
          )
        )
        .limit(1);
      if (!page || page.subjectType !== 'course' || !page.subjectId) {
        throw new NotFoundError('Journey course not found');
      }
      return page.subjectId;
    } catch (error) {
      this.handleError(error, 'resolveCourseIdForPage');
    }
  }

  /**
   * Resolve the page's subject course (org-scoped, exactly as
   * {@link resolveCourseIdForPage}) AND read the three still keys it holds
   * right now.
   *
   * The still routes call this BEFORE writing R2 or clearing a key, for two
   * reasons: a foreign or non-course page must 404 before any object exists,
   * and the folder the row names now is the one to delete once the row has
   * moved off it (Codex-29fs0, Codex-kk9nv.5).
   */
  async getCourseStillImageKeys(
    organizationId: string,
    pageId: string
  ): Promise<{
    courseId: string;
    coverImageKey: string | null;
    coverEngraving: string | null;
    heroImageKey: string | null;
    signatureImageKey: string | null;
  }> {
    try {
      const courseId = await this.resolveCourseIdForPage(
        organizationId,
        pageId
      );
      const [row] = await this.db
        .select({
          coverImageKey: courses.coverImageKey,
          coverEngraving: courses.coverEngraving,
          heroImageKey: courses.heroImageKey,
          signatureImageKey: courses.signatureImageKey,
        })
        .from(courses)
        .where(
          and(
            eq(courses.id, courseId),
            eq(courses.organizationId, organizationId),
            isNull(courses.deletedAt)
          )
        )
        .limit(1);
      if (!row) {
        throw new NotFoundError('Journey course not found');
      }
      return { courseId, ...row };
    } catch (error) {
      this.handleError(error, 'getCourseStillImageKeys');
    }
  }

  /**
   * The admin CURRICULUM for the studio editor. Distinct from
   * {@link loadStages}/{@link loadPublicStages}: the editor must show practices
   * whose linked content is still a DRAFT (a curriculum is built before its
   * media publishes), so it does NOT filter to PUBLISHED content — it returns
   * each practice's publish `status` for the inspector instead. Scoped to
   * `(id, organizationId, deletedAt IS NULL)`; a foreign/missing course throws
   * `NotFoundError` (mirrors `CourseInsightsService.getInsights`).
   */
  async getCourseCurriculumForEditor(
    organizationId: string,
    courseId: string,
    /** Env-owned; resolves each practice's picture (Codex-e140e). */
    r2PublicUrlBase?: string
  ): Promise<EditorCurriculum> {
    try {
      await this.assertCourseInOrg(organizationId, courseId);
      const stages = await this.loadEditorStages(courseId, r2PublicUrlBase);
      return { courseId, stages };
    } catch (error) {
      this.handleError(error, 'getCourseCurriculumForEditor');
    }
  }

  /**
   * Persist the WHOLE curriculum for a course in ONE transaction. The editor is
   * "edit locally → Save", so this diffs the desired stages/practices against
   * the persisted state and reconciles atomically:
   *   - a desired stage with a known id → renamed + reordered; an unknown/null
   *     id → inserted (server-assigned id); a persisted stage absent from the
   *     desired set → soft-deleted.
   *   - practices are the `stage_practices` JOIN; every desired `contentId` is
   *     SPACE-GUARDED (must be non-deleted content in the course's org —
   *     HARDENING §5) then reconciled per stage (insert new joins, hard-delete
   *     removed, rewrite `sortOrder`).
   *
   * The `(courseId, sortOrder)` UNIQUE index (partial on non-deleted) forbids a
   * naive reorder — a mid-swap collision — so stage sort values are first parked
   * at a high temporary offset, then written to their final `0..n-1` positions
   * within the same tx. Returns the freshly-persisted curriculum.
   *
   * A stage keeps its picture (`pictureKey`) whatever the editor sends, which
   * says nothing of it: only its own upload writes it. The pictures of dropped
   * stages are handed to the sweep, which deletes what no stage holds.
   */
  async saveCurriculum(
    organizationId: string,
    courseId: string,
    input: {
      stages: Array<{
        id: string | null;
        name: string;
        gloss: string | null;
        /** Left out = keep the stage's own; null clears (Codex-4mxee.3.4). */
        about?: string | null;
        /** Left out = keep; null clears; else a media item of this org's. */
        mediaId?: string | null;
        practices: Array<{ contentId: string }>;
      }>;
    },
    /** Env-owned; resolves the answer's pictures, as the read's. */
    r2PublicUrlBase?: string
  ): Promise<EditorCurriculum> {
    try {
      await this.assertCourseInOrg(organizationId, courseId);

      // Space guard (HARDENING §5): every desired practice must point at
      // non-deleted content in THIS course's org. The picker only offers such
      // content, so a mismatch is tampering — reject the whole save.
      const desiredContentIds = [
        ...new Set(
          input.stages.flatMap((s) => s.practices.map((p) => p.contentId))
        ),
      ];
      if (desiredContentIds.length > 0) {
        const okRows = await this.db
          .select({ id: content.id })
          .from(content)
          .where(
            and(
              inArray(content.id, desiredContentIds),
              eq(content.organizationId, organizationId),
              isNull(content.deletedAt)
            )
          );
        if (okRows.length !== desiredContentIds.length) {
          throw new ForbiddenError(
            'A practice references content outside this organization'
          );
        }
      }

      const dropped = await this.txDb.transaction(async (tx) => {
        const existing = await tx
          .select({ id: courseStages.id, mediaId: courseStages.mediaId })
          .from(courseStages)
          .where(
            // Not one the maker took out: this editor never shows it, so a
            // stage missing from what it sends says nothing about that one.
            and(eq(courseStages.courseId, courseId), stageOnOffer())
          );
        const existingIds = new Set(existing.map((s) => s.id));

        // A stage's media must be one of this org's members' items, as the
        // course's own media refs are (Codex-4mxee.3.4). Only a CHANGED ref
        // is checked: one the stage already holds goes back unchanged even
        // when its item has since been deleted, as the sell media do.
        const heldMediaByStage = new Map(
          existing.map((s) => [s.id, s.mediaId])
        );
        await this.assertMediaItemsInOrg(
          organizationId,
          input.stages
            .filter(
              (s) =>
                s.mediaId &&
                (s.id === null || heldMediaByStage.get(s.id) !== s.mediaId)
            )
            .map((s) => s.mediaId ?? null),
          [],
          tx
        );

        // Every content this course gates BEFORE the save, so step 6 can tell
        // which practices this save orphaned. Snapshotted here rather than
        // derived from step 4's per-stage removals because a practice also
        // becomes unreachable when its whole STAGE is dropped, and step 4 only
        // walks stages present in the input.
        const preLinkedContentIds =
          existingIds.size > 0
            ? (
                await tx
                  .select({ contentId: stagePractices.contentId })
                  .from(stagePractices)
                  .where(
                    and(
                      inArray(stagePractices.stageId, [...existingIds]),
                      isNull(stagePractices.retiredAt)
                    )
                  )
              ).map((r) => r.contentId)
            : [];

        // 1. Soft-delete stages the editor dropped — they leave the partial
        //    unique index, freeing their sort slots.
        const keptIds = new Set(
          input.stages
            .map((s) => s.id)
            .filter((id): id is string => id !== null && existingIds.has(id))
        );
        const toDelete = [...existingIds].filter((id) => !keptIds.has(id));
        // Their pictures as they stand at this write: one uploaded since the
        // read above is among them.
        const droppedStages =
          toDelete.length > 0
            ? await tx
                .update(courseStages)
                .set({ deletedAt: new Date() })
                .where(inArray(courseStages.id, toDelete))
                .returning({
                  id: courseStages.id,
                  pictureKey: courseStages.pictureKey,
                })
            : [];

        // 2. Park every surviving/new stage at a disjoint temporary sort offset,
        //    vacating the final 0..n-1 range so step 3 cannot collide.
        const TEMP_OFFSET = 1_000_000;
        const resolvedIds: string[] = []; // final real id per desired stage, in order
        let temp = TEMP_OFFSET;
        for (const s of input.stages) {
          // A field left out keeps what the stage has; a blank `about` is none.
          const own = {
            ...(s.about !== undefined && { about: s.about || null }),
            ...(s.mediaId !== undefined && { mediaId: s.mediaId }),
          };
          if (s.id !== null && existingIds.has(s.id)) {
            await tx
              .update(courseStages)
              .set({ name: s.name, gloss: s.gloss, ...own, sortOrder: temp })
              .where(eq(courseStages.id, s.id));
            resolvedIds.push(s.id);
          } else {
            const [row] = await tx
              .insert(courseStages)
              .values({
                courseId,
                name: s.name,
                gloss: s.gloss,
                ...own,
                sortOrder: temp,
              })
              .returning({ id: courseStages.id });
            if (!row) {
              throw new Error('saveCurriculum: stage insert returned no row');
            }
            resolvedIds.push(row.id);
          }
          temp++;
        }

        // 3. Write the final 0..n-1 sort positions (the range is now free).
        for (const [i, stageId] of resolvedIds.entries()) {
          await tx
            .update(courseStages)
            .set({ sortOrder: i })
            .where(eq(courseStages.id, stageId));
        }

        // 4. Reconcile practices per stage (the join has no sort unique index).
        for (const [i, stageId] of resolvedIds.entries()) {
          const stage = input.stages[i];
          if (!stage) continue;
          const desired = stage.practices;
          // One taken out keeps its row, for those who keep the practice. So
          // it is no loss to this save, and put back it is that row again.
          const current = await tx
            .select({
              contentId: stagePractices.contentId,
              retiredAt: stagePractices.retiredAt,
            })
            .from(stagePractices)
            .where(eq(stagePractices.stageId, stageId));
          const currentSet = new Set(current.map((c) => c.contentId));
          const desiredSet = new Set(desired.map((p) => p.contentId));

          const removeIds = current
            .filter((c) => !c.retiredAt && !desiredSet.has(c.contentId))
            .map((c) => c.contentId);
          if (removeIds.length > 0) {
            await tx
              .delete(stagePractices)
              .where(
                and(
                  eq(stagePractices.stageId, stageId),
                  inArray(stagePractices.contentId, removeIds)
                )
              );
          }
          for (const [j, practice] of desired.entries()) {
            if (currentSet.has(practice.contentId)) {
              await tx
                .update(stagePractices)
                .set({ sortOrder: j, retiredAt: null })
                .where(
                  and(
                    eq(stagePractices.stageId, stageId),
                    eq(stagePractices.contentId, practice.contentId)
                  )
                );
            } else {
              await tx.insert(stagePractices).values({
                stageId,
                contentId: practice.contentId,
                sortOrder: j,
              });
            }
          }
        }

        // 5. GATE the linked practices (Codex-0biug — paywall bypass).
        //
        // A practice created in the studio carries the DEFAULT access policy,
        // and `ContentService.create` derives `isFree: true` whenever no other
        // flag is set. That flag set lands on the terminal `return grant('free')`
        // in `content-access/access-decision.ts`, so the practice was streamable
        // by an ANONYMOUS visitor at its standalone `/content/[slug]` URL — the
        // course gate gave no protection because it guards the JOURNEY routes,
        // not this second door to the same media.
        //
        // `courseOnly` is the existing fix that was never applied: the resolver
        // checks it FIRST and suppresses every standalone path regardless of the
        // other flags (schema/content.ts:270), so setting it alone is sufficient
        // for the RESOLVER — `isFree` is deliberately left untouched, because it
        // still drives display badges.
        //
        // THAT WAS NOT SUFFICIENT FOR THE WHOLE SYSTEM (Codex-al9ft). This
        // comment used to add "and it can no longer grant access once
        // `courseOnly` wins", which is true of the resolver and was FALSE of
        // apps/web: `isPublicContent(isFree)` never read `courseOnly`, so a
        // practice gated here came back PUBLIC there and had its full body
        // rendered into the anonymous SSR payload. This write closed the stream
        // door and left the body door open, and a production row
        // (`embodiement-meditation`, isFree=true + courseOnly=true) was in
        // exactly that state until #524. `isPublicContent` now reads the whole
        // policy and fails closed, which is what makes leaving `isFree` alone
        // safe — so do not restore the old claim: the safety lives in the
        // CONSUMER, not in `courseOnly` winning.
        //
        // SURGICAL BY DESIGN: only a practice with no gate of its own, which is
        // `closesWhenInPortal`'s to say (@codex/constants); the editor tells the
        // creator beforehand by the same rule. It leaves out one that is closed
        // already, so a re-save heals practices linked before this landed and
        // writes no others. Locked, so a price set in the same moment is seen
        // here or waits for this save. NO KEY UPDATE and never UPDATE: a link
        // inserted above already shares a lock on its piece, and with UPDATE two
        // portals taking the same piece would each wait for the other's.
        if (desiredContentIds.length > 0) {
          const linked = await tx
            .select({ id: content.id, ...ACCESS_FLAG_COLUMNS })
            .from(content)
            .where(
              and(
                inArray(content.id, desiredContentIds),
                eq(content.organizationId, organizationId),
                isNull(content.deletedAt)
              )
            )
            .orderBy(asc(content.id))
            .for('no key update');
          const closing = linked.filter(closesWhenInPortal).map((c) => c.id);
          if (closing.length > 0) {
            await tx
              .update(content)
              .set({ courseOnly: true })
              .where(
                and(
                  inArray(content.id, closing),
                  eq(content.organizationId, organizationId)
                )
              );
          }
        }

        // 6. UNGATE the practices this save orphaned that have a way in of
        // their own: a price, a plan, followers or the team (the symmetric half
        // of 5). Without a portal, `courseOnly` would suppress that way in too.
        //
        // One with NO way in of its own stays `courseOnly`: closed (Codex-ttb4s).
        // Step 5 leaves `isFree` as it was, true by default, so lifting the gate
        // opened a practice people pay for to everyone, unasked. The editor says
        // it is in no portal and asks who can watch; that choice lifts the gate.
        // Put back in a portal, it opens there again as it did.
        //
        // Orphaned means no LIVE link left anywhere — not just in this course.
        // The same content may be a practice in another stage here or in a
        // different course, and those links must keep it gated.
        //
        // The liveness join is the crux: step 1 SOFT-deletes dropped stages, so
        // their `stage_practices` rows survive pointing at a dead stage. A bare
        // existence check on `stage_practices` therefore reports "still linked"
        // for a stage the editor just removed, and the gate would never lift.
        // Require the stage AND its course to be non-deleted.
        if (preLinkedContentIds.length > 0) {
          const stillLinked = await tx
            .select({ contentId: stagePractices.contentId })
            .from(stagePractices)
            .innerJoin(
              courseStages,
              eq(courseStages.id, stagePractices.stageId)
            )
            .innerJoin(courses, eq(courses.id, courseStages.courseId))
            .where(
              and(
                inArray(stagePractices.contentId, preLinkedContentIds),
                isNull(courseStages.deletedAt),
                practiceOnOffer(),
                isNull(courses.deletedAt)
              )
            );
          const stillLinkedIds = new Set(stillLinked.map((r) => r.contentId));
          const orphanedIds = preLinkedContentIds.filter(
            (id) => !stillLinkedIds.has(id)
          );

          if (orphanedIds.length > 0) {
            await tx
              .update(content)
              .set({ courseOnly: false })
              .where(
                and(
                  inArray(content.id, orphanedIds),
                  eq(content.organizationId, organizationId),
                  eq(content.courseOnly, true),
                  // Raw `sql`, not `or()`: `and()` drops an undefined argument
                  // silently, and losing this one opens the practice.
                  sql`(${content.isPurchasable} OR COALESCE(${content.priceCents}, 0) > 0 OR ${content.isTierGated} OR ${content.isFollowerGated} OR ${content.isTeamOnly})`
                )
              );
          }
        }
        return droppedStages;
      });

      await this.giveUpStagePictures(courseId, dropped);
      return await this.getCourseCurriculumForEditor(
        organizationId,
        courseId,
        r2PublicUrlBase
      );
    } catch (error) {
      this.handleError(error, 'saveCurriculum');
    }
  }

  /**
   * Hand the files of dropped stages' pictures to the sweep. The save has
   * committed, so nothing here may fail it: what cannot be recorded is logged,
   * with its keys.
   */
  private async giveUpStagePictures(
    courseId: string,
    dropped: readonly { id: string; pictureKey: string | null }[]
  ): Promise<void> {
    const files = stagePictureFiles(dropped);
    if (files.length === 0) return;
    if (!this.orphanedFileService) {
      // As a page's images: the registry always gives one.
      this.obs.warn('Stage picture(s) dropped, no orphan service configured', {
        context: 'stage-picture',
        courseId,
        r2Keys: files.map((file) => file.r2Key),
      });
      return;
    }
    await recordOrphansOrLog(
      this.orphanedFileService,
      files,
      this.obs,
      'stage-picture-dropped'
    );
  }

  // ── Private read helpers ──────────────────────────────────────────────────

  /**
   * Guard: the course exists, is non-deleted, and belongs to `organizationId`.
   * Throws `NotFoundError` otherwise (never leaks a foreign course). Mirrors the
   * `(id, organizationId, deletedAt IS NULL)` guard in `CourseInsightsService`.
   */
  private async assertCourseInOrg(
    organizationId: string,
    courseId: string
  ): Promise<void> {
    const [course] = await this.db
      .select({ id: courses.id })
      .from(courses)
      .where(
        and(
          eq(courses.id, courseId),
          eq(courses.organizationId, organizationId),
          isNull(courses.deletedAt)
        )
      )
      .limit(1);
    if (!course) {
      throw new NotFoundError('Course not found');
    }
  }

  /**
   * The editor's stage+practice read — the {@link loadStages} shape WITHOUT the
   * PUBLISHED filter (drafts must remain visible in the editor) and WITH the
   * linked content's publish `status` for the inspector.
   */
  private async loadEditorStages(
    courseId: string,
    r2PublicUrlBase?: string
  ): Promise<EditorStageView[]> {
    const stageRows = await this.db
      .select({
        id: courseStages.id,
        name: courseStages.name,
        gloss: courseStages.gloss,
        about: courseStages.about,
        mediaId: courseStages.mediaId,
        pictureKey: courseStages.pictureKey,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        sortOrder: courseStages.sortOrder,
      })
      .from(courseStages)
      .leftJoin(mediaItems, stageMediaJoin())
      .where(and(eq(courseStages.courseId, courseId), stageOnOffer()))
      .orderBy(asc(courseStages.sortOrder));

    if (stageRows.length === 0) return [];

    const stageIds = stageRows.map((s) => s.id);

    const practiceRows = await this.db
      .select({
        stageId: stagePractices.stageId,
        sortOrder: stagePractices.sortOrder,
        contentId: content.id,
        slug: content.slug,
        title: content.title,
        contentType: content.contentType,
        status: content.status,
        ...ACCESS_FLAG_COLUMNS,
        thumbnailUrl: content.thumbnailUrl,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        mediaDurationSeconds: mediaItems.durationSeconds,
      })
      .from(stagePractices)
      .innerJoin(content, eq(content.id, stagePractices.contentId))
      // In the ON clause, as the public read has it: a deleted media item
      // lends no length or picture (its frame object outlives the delete)
      // but never drops its practice from the editor.
      .leftJoin(
        mediaItems,
        and(
          eq(mediaItems.id, content.mediaItemId),
          isNull(mediaItems.deletedAt)
        )
      )
      .where(
        and(
          inArray(stagePractices.stageId, stageIds),
          isNull(stagePractices.retiredAt),
          // NO `status = PUBLISHED` filter — the editor shows draft practices.
          isNull(content.deletedAt)
        )
      )
      .orderBy(asc(stagePractices.sortOrder));

    const byStage = new Map<string, EditorPracticeView[]>();
    for (const row of practiceRows) {
      const practice: EditorPracticeView = {
        contentId: row.contentId,
        slug: row.slug,
        title: row.title,
        contentType: toPracticeContentType(row.contentType),
        status: toPageStatus(row.status),
        thumbnailUrl: resolvePracticeThumbnail(
          row.thumbnailUrl,
          row.mediaThumbnailKey,
          r2PublicUrlBase
        ),
        // From the already-joined media item — null for a written practice, or
        // media whose duration was never probed.
        durationSeconds: row.mediaDurationSeconds ?? null,
        leavesLibrary: leavesLibraryOnSave(row),
        sortOrder: row.sortOrder,
      };
      const list = byStage.get(row.stageId);
      if (list) list.push(practice);
      else byStage.set(row.stageId, [practice]);
    }

    return stageRows.map((stage) => ({
      id: stage.id,
      name: stage.name,
      gloss: stage.gloss,
      about: stage.about,
      mediaId: stage.mediaId,
      pictureUrl: resolveCourseHeroUrl(stage.pictureKey, r2PublicUrlBase),
      imageUrl: resolvePracticeThumbnail(
        null,
        stage.mediaThumbnailKey,
        r2PublicUrlBase
      ),
      sortOrder: stage.sortOrder,
      practices: (byStage.get(stage.id) ?? []).sort(
        (a, b) => a.sortOrder - b.sortOrder
      ),
    }));
  }

  /**
   * Curriculum + enrolment rollups for a set of course ids (BATCHED — no N+1),
   * scoped to the org. Returns a map keyed by courseId; `tagline` is the course
   * `lede`. Counts cover non-deleted stages, their practice associations, and
   * enrolments. A course with no matching row simply doesn't appear in the map.
   */
  private async loadCourseRollups(
    organizationId: string,
    courseIds: string[]
  ): Promise<
    Map<
      string,
      {
        tagline: string | null;
        /**
         * The RAW `courses.coverImageKey`, not a URL. The CDN base is env-owned
         * and arrives at the public boundary ({@link listJourneysForOrg}), so
         * this private rollup stays base-free and the ONE resolver
         * (`resolveCourseCoverUrl`) keeps deciding which variant a cover means.
         */
        coverImageKey: string | null;
        coverEngraving: string | null;
        stageCount: number;
        practiceCount: number;
        enrolledCount: number;
      }
    >
  > {
    const map = new Map<
      string,
      {
        tagline: string | null;
        coverImageKey: string | null;
        coverEngraving: string | null;
        stageCount: number;
        practiceCount: number;
        enrolledCount: number;
      }
    >();
    if (courseIds.length === 0) return map;

    // Course lede (tagline) + cover key — org-scoped, non-deleted. Seeds the map.
    // The cover rides THIS query rather than a new one: it is a column on the row
    // the tagline already comes from, so the studio index's thumbnail costs no
    // extra round-trip.
    const courseRows = await this.db
      .select({
        id: courses.id,
        lede: courses.lede,
        coverImageKey: courses.coverImageKey,
        coverEngraving: courses.coverEngraving,
      })
      .from(courses)
      .where(
        and(
          inArray(courses.id, courseIds),
          eq(courses.organizationId, organizationId),
          isNull(courses.deletedAt)
        )
      );
    for (const c of courseRows) {
      map.set(c.id, {
        tagline: c.lede ?? null,
        coverImageKey: c.coverImageKey ?? null,
        coverEngraving: c.coverEngraving ?? null,
        stageCount: 0,
        practiceCount: 0,
        enrolledCount: 0,
      });
    }

    // Stage counts + practice-association counts (practices left-joined to their
    // non-deleted stage), grouped by course.
    const stageRows = await this.db
      .select({
        courseId: courseStages.courseId,
        stageCount: sql<number>`count(distinct ${courseStages.id})`,
        practiceCount: sql<number>`count(${stagePractices.stageId})`,
      })
      .from(courseStages)
      .leftJoin(
        stagePractices,
        and(eq(stagePractices.stageId, courseStages.id), practiceOnOffer())
      )
      .where(and(inArray(courseStages.courseId, courseIds), stageOnOffer()))
      .groupBy(courseStages.courseId);
    for (const s of stageRows) {
      const entry = map.get(s.courseId);
      if (entry) {
        entry.stageCount = Number(s.stageCount);
        entry.practiceCount = Number(s.practiceCount);
      }
    }

    // Enrolment counts.
    const enrolRows = await this.db
      .select({
        courseId: courseEnrollments.courseId,
        enrolledCount: sql<number>`count(*)`,
      })
      .from(courseEnrollments)
      .where(inArray(courseEnrollments.courseId, courseIds))
      .groupBy(courseEnrollments.courseId);
    for (const e of enrolRows) {
      const entry = map.get(e.courseId);
      if (entry) entry.enrolledCount = Number(e.enrolledCount);
    }

    return map;
  }

  /**
   * Batched curriculum counts for a set of courses (no N+1), over non-deleted
   * stages. `today` counts the practices published now, as the public card and
   * the sales page show them. `path` counts what somebody in the portal sees on
   * its path (`portal-path.ts`), a practice since taken down included, so their
   * card, the path and the day they finished all agree. Distinct from
   * {@link loadCourseRollups}, whose `practiceCount` counts ALL stage→practice
   * associations for the studio view, whatever the content's publish state.
   * Courses with no matching stage simply don't appear.
   *
   * `stageNames` (Codex-4mxee.12): the same stages by name, in their order, in
   * the same statement — a subquery per course, as the stage x practice join
   * would repeat each name once per practice. A stage has no publish state of
   * its own: live until soft-deleted, as `stageCount` counts it.
   */
  private async loadCurriculumCounts(
    courseIds: string[],
    counted: 'today' | 'path'
  ): Promise<
    Map<
      string,
      { stageCount: number; practiceCount: number; stageNames: string[] }
    >
  > {
    const map = new Map<
      string,
      { stageCount: number; practiceCount: number; stageNames: string[] }
    >();
    if (courseIds.length === 0) return map;

    const rows = await this.db
      .select({
        courseId: courseStages.courseId,
        stageCount: sql<number>`count(distinct ${courseStages.id})`,
        // count(content.id) counts only the rows where the content join
        // matched, so a draft in the curriculum is not counted.
        practiceCount: sql<number>`count(${content.id})`,
        // The inner stages are `s`, so the outer reference is the grouped
        // course: its live stages, in the gate order (id breaks a tie).
        stageNames: sql<
          string[]
        >`(SELECT coalesce(array_agg(s.name ORDER BY s.sort_order, s.id), ARRAY[]::varchar[]) FROM course_stages s WHERE s.course_id = ${courseStages.courseId} AND s.deleted_at IS NULL AND s.retired_at IS NULL)`,
      })
      .from(courseStages)
      .leftJoin(
        stagePractices,
        and(eq(stagePractices.stageId, courseStages.id), practiceOnOffer())
      )
      .leftJoin(
        content,
        and(
          eq(content.id, stagePractices.contentId),
          counted === 'path'
            ? onThePath()
            : and(
                eq(content.status, CONTENT_STATUS.PUBLISHED),
                isNull(content.deletedAt)
              )
        )
      )
      .where(and(inArray(courseStages.courseId, courseIds), stageOnOffer()))
      .groupBy(courseStages.courseId);

    for (const r of rows) {
      map.set(r.courseId, {
        stageCount: Number(r.stageCount),
        practiceCount: Number(r.practiceCount),
        stageNames: Array.isArray(r.stageNames) ? r.stageNames : [],
      });
    }
    return map;
  }

  /**
   * Batched count of a user's completed practices per course (no N+1), of the
   * same practices {@link loadCurriculumCounts} counts for a `path`: one in two
   * stages counts twice in both, as the path lists it twice. So it can never
   * pass that count, and reaches it when everything is done. Keyed by courseId;
   * a course with no completions simply doesn't appear.
   */
  private async loadCompletedPracticeCounts(
    userId: string,
    courseIds: string[]
  ): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (courseIds.length === 0) return map;

    const rows = await this.db
      .select({
        courseId: courseStages.courseId,
        completed: sql<number>`count(*)`,
      })
      .from(practiceCompletions)
      .innerJoin(
        stagePractices,
        eq(stagePractices.contentId, practiceCompletions.contentId)
      )
      .innerJoin(
        courseStages,
        and(
          eq(courseStages.id, stagePractices.stageId),
          isNull(courseStages.deletedAt),
          practiceOnOffer()
        )
      )
      .innerJoin(
        content,
        and(eq(content.id, practiceCompletions.contentId), onThePath())
      )
      .where(
        and(
          eq(practiceCompletions.userId, userId),
          inArray(courseStages.courseId, courseIds)
        )
      )
      .groupBy(courseStages.courseId);

    for (const r of rows) {
      map.set(r.courseId, Number(r.completed));
    }
    return map;
  }

  /**
   * Course summary + org slug for a non-deleted course that has been released.
   *
   * Only entitled readers reach this: every caller's route gates on
   * `canEnterCourse` first. So a course taken off sale after someone bought it
   * still opens for them (Codex-2hxff.65; Codex-yo4px kept it on their shelf,
   * but the player then refused to open it). "Released" is `publishedAt` set
   * (it is never cleared when a course goes back to draft), or `published` for
   * a legacy row without one. A course that was never released does not open.
   *
   * Nor does a course of a deleted organisation, to anyone (owner decision,
   * 2026-10-25: "Nobody"; Codex-7ncbh). Soft-deleting an org leaves its
   * courses and their entitlements in place, and a written practice reaches
   * its reader through this read alone (no stream), so the dashboard and the
   * player both stop here. `courses.organization_id` is NOT NULL, so the join
   * always finds the org row.
   *
   * Purchase completion blocks and refunds a course sale exactly when this
   * finds nothing for its buyer: `courseRefusesBuyers` in @codex/constants is
   * this filter in TypeScript (Codex-z1t3c), and the course-buyer-refusal
   * test holds the two together. Change both, or neither.
   */
  private async loadCourseSummaryById(
    courseId: string
  ): Promise<JourneyCourseSummary | null> {
    const [row] = await this.db
      .select({
        id: courses.id,
        slug: courses.slug,
        title: courses.title,
        lede: courses.lede,
        organizationSlug: organizations.slug,
      })
      .from(courses)
      .leftJoin(organizations, eq(organizations.id, courses.organizationId))
      .where(
        and(
          eq(courses.id, courseId),
          or(
            eq(courses.status, CONTENT_STATUS.PUBLISHED),
            isNotNull(courses.publishedAt)
          ),
          isNull(courses.deletedAt),
          isNull(organizations.deletedAt)
        )
      )
      .limit(1);

    if (!row) return null;
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      lede: row.lede ?? null,
      organizationSlug: row.organizationSlug ?? null,
    };
  }

  /**
   * Load the ordered curriculum: non-deleted stages (by `sortOrder`) each with
   * their released, non-deleted practice content (by `stage_practices.sortOrder`).
   * "Released" as in {@link loadCourseSummaryById}: a practice taken off sale
   * stays in a buyer's course, while a never-released draft does not appear.
   * Only entitled readers reach this (dashboard, in-course player, library);
   * the public sell page reads {@link loadPublicStages}, published only.
   * Two bounded queries (stages, then practices) so a stage with no practices
   * still appears. `durationSeconds` / `thumbnailUrl` fall back to the media item
   * (the picture resolved against `r2PublicUrlBase`, never a bare key).
   *
   * Thin wrapper over {@link loadStagesForCourses} so the grouping logic exists
   * once. Callers loading MORE THAN ONE course must call the batched form
   * directly — see Codex-kgrdp.23 defect 2.
   */
  private async loadStages(
    courseId: string,
    r2PublicUrlBase?: string
  ): Promise<JourneyStage[]> {
    const byCourse = await this.loadStagesForCourses(
      [courseId],
      r2PublicUrlBase
    );
    return byCourse.get(courseId) ?? [];
  }

  /**
   * What was taken out of a portal and this person keeps
   * (`kept-practices.ts`): the stages it stood in, holding only that. Empty
   * for almost everybody, and then it is one short read.
   */
  private async loadKept(
    userId: string,
    courseId: string,
    r2PublicUrlBase?: string
  ): Promise<JourneyStage[]> {
    const byCourse = await this.loadStagesForCourses(
      [courseId],
      r2PublicUrlBase,
      userId
    );
    return byCourse.get(courseId) ?? [];
  }

  /**
   * Batched {@link loadStages}: the curriculum for MANY courses in TWO queries
   * total, regardless of how many courses are asked for.
   *
   * WHY THIS EXISTS: `packages/database` builds its client on
   * `drizzle-orm/neon-http`, which makes one HTTPS round trip PER SQL STATEMENT
   * (no pooling, no pipelining) at ~81ms each. A per-course loop therefore costs
   * 3 serialized round trips per enrolled course — O(N) in catalogue size, and a
   * measured contributor to edge 504s on `/journeys/**` (Codex-kgrdp.23).
   * Statement count is round-trip count here, so batching is the only lever.
   *
   * Courses with no stages are absent from the returned map; callers coalesce
   * with `?? []`.
   */
  private async loadStagesForCourses(
    courseIds: readonly string[],
    r2PublicUrlBase?: string,
    /** Given: only what was taken out and this person keeps, not the path. */
    keptBy?: string
  ): Promise<Map<string, JourneyStage[]>> {
    const byCourse = new Map<string, JourneyStage[]>();
    if (courseIds.length === 0) return byCourse;

    const uniqueCourseIds = [...new Set(courseIds)];
    const listed = keptBy
      ? sql`(NOT ${practiceOnOffer()} AND ${onOfferOrKeptBy(keptBy)})`
      : practiceOnOffer();

    const stageRows = await this.db
      .select({
        id: courseStages.id,
        courseId: courseStages.courseId,
        name: courseStages.name,
        gloss: courseStages.gloss,
        about: courseStages.about,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        sortOrder: courseStages.sortOrder,
      })
      .from(courseStages)
      .leftJoin(mediaItems, stageMediaJoin())
      .where(
        and(
          inArray(courseStages.courseId, uniqueCourseIds),
          isNull(courseStages.deletedAt),
          keptBy
            ? sql`EXISTS (SELECT 1 FROM ${stagePractices} WHERE ${stagePractices.stageId} = ${courseStages.id} AND ${listed})`
            : isNull(courseStages.retiredAt)
        )
      )
      .orderBy(asc(courseStages.sortOrder));

    if (stageRows.length === 0) return byCourse;

    const stageIds = stageRows.map((s) => s.id);

    const practiceRows = await this.db
      .select({
        stageId: stagePractices.stageId,
        sortOrder: stagePractices.sortOrder,
        contentId: content.id,
        slug: content.slug,
        title: content.title,
        contentType: content.contentType,
        thumbnailUrl: content.thumbnailUrl,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        mediaDurationSeconds: mediaItems.durationSeconds,
        // An article's body, for its reading time (Codex-4mxee.10.4), as the
        // library's rows read it; a film or recording has none to carry.
        contentBody: content.contentBody,
        contentBodyJson: content.contentBodyJson,
      })
      .from(stagePractices)
      .innerJoin(courseStages, eq(courseStages.id, stagePractices.stageId))
      .innerJoin(content, eq(content.id, stagePractices.contentId))
      // In the ON clause, as the public read has it: a deleted media item
      // lends no length or picture (its frame object outlives the delete)
      // but never drops its practice from the dashboard.
      .leftJoin(
        mediaItems,
        and(
          eq(mediaItems.id, content.mediaItemId),
          isNull(mediaItems.deletedAt)
        )
      )
      .where(
        and(inArray(stagePractices.stageId, stageIds), onThePath(), listed)
      )
      .orderBy(asc(stagePractices.sortOrder));

    const practicesByStage = new Map<string, JourneyPractice[]>();
    for (const row of practiceRows) {
      const practice: JourneyPractice = {
        contentId: row.contentId,
        slug: row.slug,
        title: row.title,
        contentType: toPracticeContentType(row.contentType),
        durationSeconds: row.mediaDurationSeconds ?? null,
        thumbnailUrl: resolvePracticeThumbnail(
          row.thumbnailUrl,
          row.mediaThumbnailKey,
          r2PublicUrlBase
        ),
        sortOrder: row.sortOrder,
        // By the public list's own rule, as the library's rows (part 7).
        readingSeconds:
          row.contentType === 'written'
            ? articleReadingSeconds({
                contentBody: row.contentBody,
                contentBodyJson: row.contentBodyJson ?? null,
              })
            : null,
      };
      const list = practicesByStage.get(row.stageId);
      if (list) list.push(practice);
      else practicesByStage.set(row.stageId, [practice]);
    }

    // `stageRows` is already ascending by `sortOrder`, so grouping in row order
    // preserves per-course stage order.
    for (const stage of stageRows) {
      const journeyStage: JourneyStage = {
        id: stage.id,
        name: stage.name,
        gloss: stage.gloss,
        about: stage.about,
        imageUrl: resolvePracticeThumbnail(
          null,
          stage.mediaThumbnailKey,
          r2PublicUrlBase
        ),
        sortOrder: stage.sortOrder,
        practices: (practicesByStage.get(stage.id) ?? []).sort(
          (a, b) => a.sortOrder - b.sortOrder
        ),
      };
      const existing = byCourse.get(stage.courseId);
      if (existing) existing.push(journeyStage);
      else byCourse.set(stage.courseId, [journeyStage]);
    }

    return byCourse;
  }

  /**
   * Load the ordered curriculum for the PUBLIC sales page (SPEC §5): non-deleted
   * stages (by `sortOrder`), each with its PUBLISHED, non-deleted practices (by
   * `stage_practices.sortOrder`). Distinct from {@link loadStages} (the member
   * dashboard shape): the public view carries NO completion flag (per viewer)
   * and NO stream (access-controlled). It does carry each practice's LENGTH
   * (Codex-61zsk.46) and its PICTURE (Codex-61zsk.52, the "What's inside"
   * carousel), both from the already-public media item. The picture is the
   * same public CDN object the practice's own content page already serves to
   * anonymous visitors (`routes/public.ts` resolves it identically, and its
   * by-slug read is exempt from the course-only filter), and only published
   * content reaches this read, so nothing becomes visible that was not.
   */
  private async loadPublicStages(
    courseId: string,
    /** Env-owned; resolves each practice's picture. Omitted → no pictures. */
    r2PublicUrlBase?: string
  ): Promise<JourneyStageView[]> {
    const stageRows = await this.db
      .select({
        id: courseStages.id,
        name: courseStages.name,
        gloss: courseStages.gloss,
        about: courseStages.about,
        pictureKey: courseStages.pictureKey,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        // The stage's clip (Codex-4mxee.10.2): its media's PUBLIC 30 s preview,
        // the same public path the sell preview's clips resolve.
        mediaPreviewKey: mediaItems.hlsPreviewKey,
        mediaType: mediaItems.mediaType,
        sortOrder: courseStages.sortOrder,
      })
      .from(courseStages)
      .leftJoin(mediaItems, stageMediaJoin())
      .where(and(eq(courseStages.courseId, courseId), stageOnOffer()))
      .orderBy(asc(courseStages.sortOrder));

    if (stageRows.length === 0) return [];

    const stageIds = stageRows.map((s) => s.id);

    const practiceRows = await this.db
      .select({
        stageId: stagePractices.stageId,
        sortOrder: stagePractices.sortOrder,
        contentId: content.id,
        slug: content.slug,
        title: content.title,
        contentType: content.contentType,
        thumbnailUrl: content.thumbnailUrl,
        mediaThumbnailKey: mediaItems.thumbnailKey,
        mediaDurationSeconds: mediaItems.durationSeconds,
      })
      .from(stagePractices)
      .innerJoin(content, eq(content.id, stagePractices.contentId))
      // In the ON clause, so a deleted media item lends no length or picture
      // but never drops its practice from the page.
      .leftJoin(
        mediaItems,
        and(
          eq(mediaItems.id, content.mediaItemId),
          isNull(mediaItems.deletedAt)
        )
      )
      .where(
        and(
          inArray(stagePractices.stageId, stageIds),
          isNull(stagePractices.retiredAt),
          eq(content.status, CONTENT_STATUS.PUBLISHED),
          isNull(content.deletedAt)
        )
      )
      .orderBy(asc(stagePractices.sortOrder));

    const practicesByStage = new Map<string, JourneyStageView['practices']>();
    for (const row of practiceRows) {
      const practice = {
        contentId: row.contentId,
        slug: row.slug,
        title: row.title,
        contentType: toPracticeContentType(row.contentType),
        durationSeconds: row.mediaDurationSeconds ?? null,
        thumbnailUrl: resolvePracticeThumbnail(
          row.thumbnailUrl,
          row.mediaThumbnailKey,
          r2PublicUrlBase
        ),
        sortOrder: row.sortOrder,
      };
      const list = practicesByStage.get(row.stageId);
      if (list) list.push(practice);
      else practicesByStage.set(row.stageId, [practice]);
    }

    return stageRows.map((stage) => ({
      id: stage.id,
      name: stage.name,
      gloss: stage.gloss,
      about: stage.about,
      pictureUrl: resolveCourseHeroUrl(stage.pictureKey, r2PublicUrlBase),
      imageUrl: resolvePracticeThumbnail(
        null,
        stage.mediaThumbnailKey,
        r2PublicUrlBase
      ),
      // A video's preview only, never its full stream; an audio item's still
      // stands alone (a stage clip plays on screen, silent).
      clipUrl:
        stage.mediaPreviewKey &&
        stage.mediaType === MEDIA_TYPES.VIDEO &&
        r2PublicUrlBase
          ? `${r2PublicUrlBase}/${stage.mediaPreviewKey}`
          : null,
      sortOrder: stage.sortOrder,
      practices: (practicesByStage.get(stage.id) ?? []).sort(
        (a, b) => a.sortOrder - b.sortOrder
      ),
    }));
  }

  /**
   * The course's testimonials for the `proof` section, ordered by the curator's
   * `sortOrder`. Scoped to non-deleted rows.
   */
  private async loadTestimonials(
    courseId: string
  ): Promise<JourneyTestimonialView[]> {
    const rows = await this.db
      .select({
        id: courseTestimonials.id,
        quote: courseTestimonials.quote,
        authorName: courseTestimonials.authorName,
        authorContext: courseTestimonials.authorContext,
        sortOrder: courseTestimonials.sortOrder,
      })
      .from(courseTestimonials)
      .where(
        and(
          eq(courseTestimonials.courseId, courseId),
          isNull(courseTestimonials.deletedAt)
        )
      )
      .orderBy(asc(courseTestimonials.sortOrder));

    return rows.map((row) => ({
      id: row.id,
      quote: row.quote,
      authorName: row.authorName,
      authorContext: row.authorContext ?? null,
      sortOrder: row.sortOrder,
    }));
  }

  /**
   * The user's completions across every practice in the course (the
   * `practice_completions ⋈ stage_practices` rollup, scoped to the user).
   */
  private async loadCompletions(
    userId: string,
    stages: readonly JourneyStage[]
  ): Promise<PracticeCompletionRecord[]> {
    const contentIds = stages.flatMap((s) =>
      s.practices.map((p) => p.contentId)
    );
    if (contentIds.length === 0) return [];

    const rows = await this.db
      .select({
        contentId: practiceCompletions.contentId,
        completedAt: practiceCompletions.completedAt,
        source: practiceCompletions.source,
      })
      .from(practiceCompletions)
      .where(
        and(
          eq(practiceCompletions.userId, userId),
          inArray(practiceCompletions.contentId, contentIds)
        )
      );

    return rows.map((row) => ({
      contentId: row.contentId,
      completedAt: row.completedAt.toISOString(),
      source: row.source as CompletionSource,
    }));
  }

  /** Where the person is in one piece, and how often they started it again. */
  private async loadPlace(
    userId: string,
    contentId: string
  ): Promise<{ positionSeconds: number; restarts: number }> {
    const row = await this.db.query.videoPlayback.findFirst({
      where: and(
        eq(videoPlayback.userId, userId),
        eq(videoPlayback.contentId, contentId)
      ),
      columns: { positionSeconds: true, restarts: true },
    });
    return row ?? { positionSeconds: 0, restarts: 0 };
  }

  /**
   * A practice's own words: its description, and its stored body, which only a
   * `written` one has. The body is BOTH columns, because the editor
   * writes TipTap JSON to `contentBodyJson` and leaves `contentBody` null, so
   * the markdown column alone rendered an editor-written practice empty
   * (Codex-woj7k). Returned as stored; the web renders and sanitises it with
   * the standalone content page's `renderContentBody`.
   */
  private async loadPracticeWords(contentId: string): Promise<{
    description: string | null;
    body: NonNullable<InCoursePracticeData['body']>;
  } | null> {
    const row = await this.db.query.content.findFirst({
      where: and(eq(content.id, contentId), isNull(content.deletedAt)),
      columns: { description: true, contentBody: true, contentBodyJson: true },
    });
    if (!row) return null;
    return {
      description: row.description,
      body: {
        contentBody: row.contentBody,
        contentBodyJson: row.contentBodyJson,
      },
    };
  }
}

/**
 * Slugify a title → a URL-safe, org-unique-able base (lowercase, alnum, single
 * dashes, no leading/trailing dash). Mirrors the FE `createJourneyMock` slug rule
 * so builder behaviour is unchanged; the empty case falls back to `'untitled'`.
 */
function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled'
  );
}

/**
 * Whether every practice on the path is ticked. The path's own copy of the
 * rule in `portal-finished.ts`: a portal with no practices is never done.
 */
function everyPracticeDone(
  stages: readonly JourneyStage[],
  completions: readonly PracticeCompletionRecord[]
): boolean {
  const practices = stages.flatMap((s) => s.practices);
  const ticked = new Set(completions.map((c) => c.contentId));
  return (
    practices.length > 0 && practices.every((p) => ticked.has(p.contentId))
  );
}

/**
 * Flatten the curriculum into the ordered player sequence: stages by
 * `sortOrder`, practices by `sortOrder` within a stage. Mirrors the FE
 * `$lib/journeys/rollup` `toPlaylist` (kept server-side because BE packages
 * cannot import an apps/web `$lib` helper).
 */
function flattenPlaylist(stages: readonly JourneyStage[]): PlaylistEntry[] {
  const entries: PlaylistEntry[] = [];
  const orderedStages = [...stages].sort((a, b) => a.sortOrder - b.sortOrder);
  for (const stage of orderedStages) {
    const orderedPractices = [...stage.practices].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    for (const practice of orderedPractices) {
      entries.push({
        contentId: practice.contentId,
        slug: practice.slug,
        title: practice.title,
        contentType: practice.contentType,
        stageId: stage.id,
        stageName: stage.name,
        sortOrder: practice.sortOrder,
      });
    }
  }
  return entries;
}
