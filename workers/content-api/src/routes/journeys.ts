import type { CourseAccessService } from '@codex/access';
import {
  AccessDeniedError,
  DEFAULT_STREAMING_URL_TTL_SECONDS,
  MediaNotReadyForStreamingError,
} from '@codex/access';
import { logCacheStats, VersionedCache } from '@codex/cache';
import type {
  DroppedEngraving,
  ImageProcessingService,
} from '@codex/image-processing';
import { ForbiddenError, ValidationError } from '@codex/service-errors';
import type {
  ContentCourseLinks,
  CourseCardSummary,
  CourseDashboardData,
  CourseSellPreview,
  CoverEngraving,
  EditorCurriculum,
  EnrolledCourseSummary,
  EnrolledJourneyCard,
  HonoEnv,
  InCoursePracticeData,
  JourneyCardView,
  JourneyCoursePage,
  JourneyCourseSummary,
  JourneyListItem,
  JourneyPageRecord,
  JourneySellMedia,
  PageOffer,
  PortalEntry,
  PortalPracticeNames,
  PracticeTick,
} from '@codex/shared-types';
import {
  COVER_ENGRAVING_MAX_UPLOAD_BYTES,
  contentCoursesParamsSchema,
  courseBySlugQuerySchema,
  courseParamsSchema,
  coverEngravingQuerySchema,
  createJourneyBodySchema,
  enrolledJourneysQuerySchema,
  inCoursePracticeParamsSchema,
  journeyOrgQuerySchema,
  journeyPageParamsSchema,
  journeyStudioListQuerySchema,
  listPublishedCoursesQuerySchema,
  listPublishedJourneysQuerySchema,
  MAX_IMAGE_SIZE_BYTES,
  portalPictureQuerySchema,
  practiceCompletionParamsSchema,
  recordCompletionBodySchema,
  SUPPORTED_IMAGE_MIME_TYPES,
  saveCurriculumBodySchema,
  saveJourneyPageBodySchema,
  setJourneyFeaturedBodySchema,
  updateJourneyOfferBodySchema,
  updateJourneySellMediaBodySchema,
  userEnrollmentsQuerySchema,
} from '@codex/validation';
import {
  bumpOrgContentVersion,
  bumpOrgJourneysVersion,
  multipartProcedure,
  procedure,
} from '@codex/worker-utils';
import { Hono } from 'hono';
import { warnOnMissingCdnBase } from './cdn-base-slot';
import {
  getCachedCoursePage,
  getCachedPortalPracticeNames,
  getCachedPublishedCourses,
  getCachedPublishedJourneys,
} from './journeys-cache';
import { libraryBumpOf, writeThenBumpLibrary } from './library-bump';
import { portalSharePath } from './share-path';

/**
 * Journey member-surface routes (Codex-2pryk · Round-D · Codex-776gg).
 *
 * The web→worker plumbing behind the course DASHBOARD and IN-COURSE PLAYER
 * (SPEC §11 / §14) plus the PUBLIC COURSE SALES PAGE (SPEC §4/§5/§10). Co-located
 * on content-api (port 4001) with the access + streaming routes because the
 * in-course player needs a signed R2 URL from the SAME
 * `ContentAccessService.getStreamingUrl` the `/stream` route uses.
 *
 * Split of concerns (routes stay thin):
 *   - `ctx.services.courseJourney` — curriculum + progress + completion reads,
 *     and the public sales-page + sell-preview projections.
 *   - `ctx.services.access`        — the entitlement GATE (`canEnterCourse`) and
 *     the signed-stream authority (`getStreamingUrl`, which itself gates on
 *     `canView`). Signing is NEVER reinvented here.
 *
 * The dashboard + practice reads gate on `canEnterCourse` (entitlement, SPEC
 * §6.3) and return `null` (→ `{ data: null }`) on deny, so an authenticated but
 * un-entitled caller never receives curriculum data. The sales-page + sell
 * -preview reads are fully PUBLIC (NO `canView`; HARDENING §E course-sell row).
 */

const app = new Hono<HonoEnv>();

/**
 * CDN `Cache-Control` ON THIS ROUTER IS PER-ROUTE (`policy.cache`), and there is
 * deliberately no `app.use('*')` left.
 *
 * WHAT WAS HERE, AND WHY IT WENT. A wildcard middleware set
 * `public, max-age=60, s-maxage=60` after `await next()`, but only when
 * `c.req.path` matched a hand-maintained set of two exact pathnames
 * (`isPublicPortalRead` / `PUBLIC_PORTAL_READ_PATHS` in `journeys-cache.ts`).
 * The allow-list existed because this router mixes fully public portal reads
 * with `auth: 'required'` shelves (`/enrolled`, `/user/enrollments`),
 * entitlement-gated reads (`/courses/:courseId/dashboard`) and
 * `requireOrgManagement` studio writes on ONE Hono app — a `'/courses/*'`
 * pattern would have marked the `canEnterCourse`-gated dashboard publicly
 * cacheable, and shared caches key on URL and NEVER on Cookie.
 *
 * A path allow-list is a second, parallel description of each route's security
 * posture, kept in a different file from the route. It failed closed, which is
 * the right default, but "failed closed" also means every genuinely public read
 * added later silently lost its CDN window until someone remembered to edit the
 * set — and the set had to be spelled with the mount prefix (`/api/journeys/…`)
 * baked in, so it broke if the router were ever mounted elsewhere.
 * `policy.cache` puts the answer on the route, next to its `auth` level, where
 * a reviewer reads both at once; `procedure()` emits it centrally and defaults
 * anything undeclared to `private` (`resolveCacheControl`), so the fail-closed
 * property is now a property of the framework rather than of this file.
 *
 * THE 60s IS STILL BOUNDED BY THE INVALIDATION MECHANISM. `CACHE_PRESETS.public`
 * is 60s because a publish stales the KV layer through one version bump
 * (`bumpOrgJourneysVersion`) and no such event can reach a CDN — an HTTP cache
 * only expires on the clock, so a shared window is a window during which a
 * publish is invisible.
 *
 * `auth: 'optional'` IS NOT ENOUGH TO EARN `cache: 'public'` — the type rule
 * demands `variesBySession: false` alongside it, because `optional` covers both
 * routes that ignore the session (the portal reads below) and routes that branch
 * on it, and no type can tell them apart. Only the two reads that carried the
 * public header before this change assert it; see each route.
 */

/**
 * GET /api/journeys/courses?organizationId=
 *
 * List an org's PUBLISHED courses as discovery card summaries — the /explore
 * "Journeys" rail (SPEC §8.5). Fully PUBLIC (`auth: 'optional'`, NO `canView`;
 * HARDENING §E course-sell row), the same public-chrome surface as the sales
 * page. Returns `[]` when the org has no published courses. Declared BEFORE the
 * `/courses/:courseId/*` routes so the bare `/courses` match is unambiguous.
 *
 * Cache: KV cache-aside under `COLLECTION_ORG_JOURNEYS(orgId)` (Codex-72k55),
 * the same version key the landing rails use, so one portal write stales this
 * rail and those together. CDN: `cache: 'public'` + `variesBySession: false`.
 * The assertion is safe to make here and was verified against the handler, not
 * inferred from the docstring: the handler's only inputs are the validated
 * `organizationId` query param and `ctx.env.R2_PUBLIC_URL_BASE`. It never reads
 * `ctx.user` or `ctx.session`, and `listPublishedCourses` takes no user
 * argument, so no session-derived value can reach the body. This route carried
 * the same header via the deleted allow-list.
 * @returns {CourseCardSummary[]}
 */
app.get(
  '/courses',
  procedure({
    policy: {
      auth: 'optional',
      rateLimit: 'api', // 100 req/min
      cache: 'public',
      variesBySession: false,
    },
    input: {
      query: listPublishedCoursesQuerySchema,
    },
    handler: async (ctx): Promise<CourseCardSummary[]> => {
      const { organizationId } = ctx.input.query;
      const cdnBase = ctx.env.R2_PUBLIC_URL_BASE;
      warnOnMissingCdnBase(cdnBase, ctx.obs, 'journeys:courses');

      const fetchCourses = (base: string | undefined) =>
        ctx.services.courseJourney.listPublishedCourses(organizationId, base);

      if (!ctx.env.CACHE_KV) return fetchCourses(cdnBase);

      // `waitUntil` is REQUIRED on every read path (Codex-e32xz): without it
      // the data-slot put is cancelled when the response returns and the cache
      // never records a hit.
      const cache = new VersionedCache({
        kv: ctx.env.CACHE_KV,
        waitUntil: (p) => ctx.executionCtx.waitUntil(p),
        obs: ctx.obs,
      });
      // Keyed on the base the covers are built with, so a fixed binding shows
      // on the next read (Codex-yjyju).
      const courses = await getCachedPublishedCourses(
        cache,
        organizationId,
        cdnBase,
        fetchCourses
      );
      if (ctx.obs) {
        logCacheStats(cache, ctx.obs, { cacheType: 'journeys:courses' });
      }
      return courses;
    },
  })
);

/**
 * GET /api/journeys/courses/by-slug?organizationId=&slug=
 *
 * Resolve a course summary (chrome + URL building) by its org-scoped slug.
 * `auth: 'optional'` — returns only PUBLISHED-course public chrome, so it serves
 * both the member flow and public landings; no user data leaks. Returns `null`
 * when no such course exists.
 *
 * One course answers by WHO asks (Codex-ew28o): a course its creator has since
 * unpublished is found only by someone who may enter it, so the people who
 * bought it can still open its inside. Anyone else gets the same `null` as for
 * a course that never was.
 *
 * Cache: `private`, and it must stay so: the answer varies by session.
 * @returns {JourneyCourseSummary | null}
 */
app.get(
  '/courses/by-slug',
  procedure({
    policy: {
      auth: 'optional',
      rateLimit: 'api', // 100 req/min
      cache: 'private',
    },
    input: {
      query: courseBySlugQuerySchema,
    },
    handler: async (ctx): Promise<JourneyCourseSummary | null> => {
      const { organizationId, slug } = ctx.input.query;
      const { courseJourney, access } = ctx.services;
      const onOffer = await courseJourney.getCourseBySlug(organizationId, slug);
      if (onOffer || !ctx.user) return onOffer;
      const kept = await courseJourney.getCourseBySlug(organizationId, slug, {
        withdrawn: true,
      });
      return kept && (await access.canEnterCourse(ctx.user.id, kept.id))
        ? kept
        : null;
    },
  })
);

/**
 * GET /api/journeys/courses/moved?organizationId=&slug=
 *
 * Where a portal that has left this address is now. Asked only when nothing
 * answered at the address itself. By WHO asks, as `/courses/by-slug` is: a
 * portal in no list is told only to somebody who may enter it.
 *
 * Cache: `private`, and it must stay so: the answer varies by session.
 * @returns {{ slug: string } | null}
 */
app.get(
  '/courses/moved',
  procedure({
    policy: {
      auth: 'optional',
      rateLimit: 'api', // 100 req/min
      cache: 'private',
    },
    input: {
      query: courseBySlugQuerySchema,
    },
    handler: async (ctx): Promise<{ slug: string } | null> => {
      const { organizationId, slug } = ctx.input.query;
      return ctx.services.courseJourney.getMovedAddress(
        organizationId,
        slug,
        ctx.user?.id ?? null
      );
    },
  })
);

/**
 * GET /api/journeys/content/:contentId/courses
 *
 * The PUBLISHED course(s) that include a content item as a practice — the
 * standalone content page's journey cross-link (Codex-2pryk.3.10, F19/F20).
 * `auth: 'optional'` and fully PUBLIC: it reveals only published-course public
 * chrome (title/slug/org, the cover, and the piece's stage, position and the
 * published-practice total, Codex-4mxee.9), never body or stream (NO
 * `canView`), so it serves an
 * anonymous visitor the same as an owner — mirroring the by-slug / sales-page
 * reads (HARDENING §E course-sell row). Returns `{ courses: [] }` when the item
 * belongs to no published course.
 *
 * Cache: `private` — session-invariant (the handler forwards only the validated
 * `contentId` param; `getContentCourses` takes no user), so `public` would be
 * safe, but this route was never in the deleted CDN allow-list, so it has never
 * been shared-cached. Turning it on is a new caching decision with its own
 * invalidation question (there is no KV cache-aside layer behind it — the 60s
 * CDN window would be its only cache and its only staleness), for whoever owns
 * the CDN budget. Declared rather than omitted so the choice is visible.
 * @returns {ContentCourseLinks}
 */
app.get(
  '/content/:contentId/courses',
  procedure({
    policy: {
      auth: 'optional',
      rateLimit: 'api', // 100 req/min
      cache: 'private',
    },
    input: {
      params: contentCoursesParamsSchema,
    },
    handler: async (ctx): Promise<ContentCourseLinks> => {
      const { contentId } = ctx.input.params;
      // The CDN base resolves each course's cover (Codex-4mxee.9). Env, not
      // session, so the answer stays the same for every viewer.
      return ctx.services.courseJourney.getContentCourses(
        contentId,
        ctx.env.R2_PUBLIC_URL_BASE
      );
    },
  })
);

/**
 * GET /api/journeys/pages/by-slug?organizationId=&slug=
 *
 * The awaited shell of the PUBLIC course sales page (SPEC §4/§5): the published
 * landing page + its subject course + ordered curriculum + testimonials, as one
 * `JourneyCoursePage` envelope. Fully PUBLIC — `auth: 'optional'`, NO `canView`
 * on the shell (HARDENING §E course-sell row); the org is resolved web-side and
 * passed as `organizationId` (the slug is org-scoped, mirroring `by-slug`).
 * Returns `null` when no published page/course matches (→ the load 404s). The
 * streamed sell-preview media is a separate read (`sell-preview` below).
 *
 * Cache: KV cache-aside under `COLLECTION_ORG_JOURNEYS(orgId)`
 * (`getCachedCoursePage`, Codex-4mxee.10.18): the answer is every viewer's
 * (inputs are the two validated query params plus the env-owned CDN base;
 * `getCoursePage` takes no user), and every write that changes it bumps that
 * key (the list is on `getCachedCoursePage`). A missing page is never stored.
 * CDN: still `private`, as this route was never in the deleted CDN allow-list
 * and a shared window could not be staled by the bump. See `/courses/by-slug`.
 * @returns {JourneyCoursePage | null}
 */
app.get(
  '/pages/by-slug',
  procedure({
    policy: {
      auth: 'optional',
      rateLimit: 'api', // 100 req/min
      cache: 'private',
    },
    input: {
      // Same `{ organizationId, slug }` shape as the course by-slug read — here
      // `slug` is the org-scoped LANDING-PAGE slug (both are varchar(160)).
      query: courseBySlugQuerySchema,
    },
    handler: async (ctx): Promise<JourneyCoursePage | null> => {
      const { organizationId, slug } = ctx.input.query;
      // The URL base is env-owned, so the ROUTE supplies it and the service
      // resolves `courses.coverImageKey` → the page's `og:image` (the sell
      // page's only share image; the hero still is on the STREAMED read).
      const cdnBase = ctx.env.R2_PUBLIC_URL_BASE;
      const fetchPage = (base: string | undefined) =>
        ctx.services.courseJourney.getCoursePage(organizationId, slug, base);

      // Said after the cache, so an answer kept before this says it too.
      const withShare = (page: JourneyCoursePage | null) =>
        page && {
          ...page,
          course: {
            ...page.course,
            sharePath: portalSharePath(page.course, cdnBase),
          },
        };

      if (!ctx.env.CACHE_KV) return withShare(await fetchPage(cdnBase));

      // `waitUntil` is REQUIRED on every read path (Codex-e32xz): without it
      // the data-slot put is cancelled when the response returns.
      const cache = new VersionedCache({
        kv: ctx.env.CACHE_KV,
        waitUntil: (p) => ctx.executionCtx.waitUntil(p),
        obs: ctx.obs,
      });
      const page = await getCachedCoursePage(
        cache,
        organizationId,
        slug,
        cdnBase,
        fetchPage
      );
      if (ctx.obs) {
        logCacheStats(cache, ctx.obs, { cacheType: 'journeys:page' });
      }
      return withShare(page);
    },
  })
);

/**
 * GET /api/journeys/courses/:courseId/sell-preview
 *
 * The STREAMED, off-critical-path payload of the sales page (SPEC §10): the
 * public 30s intro-film + practice-reel clips, plus the guide's portrait still and
 * talking-head clip (journey-sections contract A15 — both guide slots were
 * write-only codebase-wide before it, so the published guide section could never
 * show either). Fully PUBLIC (`auth: 'optional'`,
 * NO `canView`). Clips reuse the SAME public preview path the org-landing hero
 * consumes — `mediaItems.hlsPreviewKey` → a CDN URL via `R2_PUBLIC_URL_BASE`,
 * NO R2 signing (mirrors `r2-public-urls.ts` `toPublicItem`). The URL base is supplied
 * by the route (env-owned) and resolved inside the service. Returns `null` when
 * the course is not published/non-deleted; a clip is `null` when its media has
 * no transcoded preview.
 *
 * Cache: `private` — session-invariant (the validated `courseId` param plus the
 * env-owned CDN base; the clip URLs are PUBLIC preview paths, never signed, so
 * they carry no per-user credential either), so `public` would be safe, but this
 * route was never in the deleted CDN allow-list. See `/content/:contentId/courses`
 * above.
 * @returns {CourseSellPreview | null}
 */
app.get(
  '/courses/:courseId/sell-preview',
  procedure({
    policy: {
      auth: 'optional',
      rateLimit: 'api', // 100 req/min
      cache: 'private',
    },
    input: {
      params: courseParamsSchema,
    },
    handler: async (ctx): Promise<CourseSellPreview | null> => {
      const { courseId } = ctx.input.params;
      return ctx.services.courseJourney.getCourseSellPreview(
        courseId,
        ctx.env.R2_PUBLIC_URL_BASE
      );
    },
  })
);

/**
 * GET /api/journeys/courses/:courseId/dashboard
 *
 * Dashboard payload (SPEC §11): enrollment + ordered stages + the
 * `practice_completions ⋈ stage_practices` rollup scoped to the user. Gated on
 * `canEnterCourse` (entitlement) — deny → `null`.
 * @returns {CourseDashboardData | null}
 */
app.get(
  '/courses/:courseId/dashboard',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min
    },
    input: {
      params: courseParamsSchema,
    },
    handler: async (ctx): Promise<CourseDashboardData | null> => {
      const userId = ctx.user.id;
      const { courseId } = ctx.input.params;

      const canEnter = await ctx.services.access.canEnterCourse(
        userId,
        courseId
      );
      if (!canEnter) return null;

      return ctx.services.courseJourney.getCourseDashboard(
        userId,
        courseId,
        // Resolves each practice's picture to a CDN URL (Codex-e140e).
        ctx.env.R2_PUBLIC_URL_BASE
      );
    },
  })
);

/**
 * POST /api/journeys/courses/:courseId/entry
 *
 * Somebody goes into a portal: the first time writes them down in it
 * (`first_access`), once. The service asks `canEnterCourse` itself, before it
 * writes. 403 when the portal is closed to them, and the same 403 when it is
 * not there. The person's library version moves only when something was
 * written, so their other tabs and devices list the portal as theirs.
 * @returns {PortalEntry}
 */
app.post(
  '/courses/:courseId/entry',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min
    },
    input: {
      params: courseParamsSchema,
    },
    handler: async (ctx): Promise<PortalEntry> =>
      writeThenBumpLibrary(
        libraryBumpOf(ctx),
        () =>
          ctx.services.courseJourney.enterPortal(
            ctx.user.id,
            ctx.input.params.courseId
          ),
        (entry) => entry.first || entry.finished.length > 0
      ),
  })
);

/**
 * GET /api/journeys/user/enrollments?organizationId=
 *
 * The member LIBRARY "Your journeys" shelf (SPEC §8.4): every course the CALLER
 * is enrolled in within one org, each with its progress rollup. The user is
 * derived from the session (`auth: 'required'`) — NEVER a query param — so the
 * read is strictly scoped to `(session user, organizationId)`; another user's
 * enrollments can never be requested. Returns `[]` when the caller has none.
 * @returns {EnrolledCourseSummary[]}
 */
app.get(
  '/user/enrollments',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min
    },
    input: {
      query: userEnrollmentsQuerySchema,
    },
    handler: async (ctx): Promise<EnrolledCourseSummary[]> => {
      const userId = ctx.user.id;
      const { organizationId } = ctx.input.query;
      return ctx.services.courseJourney.listEnrolledCourses(
        userId,
        organizationId,
        // Resolves each course's cover key to a CDN URL, exactly as `/enrolled`
        // and the public course list already do. Without it every library
        // journey card would report `coverImageUrl: null` and the DTO field
        // would be dead weight (Codex-tnwnu).
        ctx.env.R2_PUBLIC_URL_BASE
      );
    },
  })
);

/**
 * GET /api/journeys/user/opened-pieces?organizationId=
 *
 * The ids of the pieces in one space that the CALLER's portals open to them,
 * so that no card asks them for money, a membership or a follow it does not
 * need. The person is the session's, never a parameter. `[]` when their
 * portals open none.
 * @returns {string[]}
 */
app.get(
  '/user/opened-pieces',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min
    },
    input: {
      query: userEnrollmentsQuerySchema,
    },
    handler: async (ctx): Promise<string[]> =>
      ctx.services.access.listPiecesOpenedByPortals(
        ctx.user.id,
        ctx.input.query.organizationId
      ),
  })
);

/**
 * Why a practice on the path does not open, when it is something to say and
 * not a fault: it is for the team, or its film has no playable file yet (which
 * is only found once access is granted). Trying again would change neither.
 */
function shutFor(error: unknown): 'team' | 'notReady' | null {
  if (error instanceof MediaNotReadyForStreamingError) return 'notReady';
  return error instanceof AccessDeniedError &&
    error.context?.reason === 'team_only'
    ? 'team'
    : null;
}

/**
 * GET /api/journeys/courses/:courseId/practices/:contentSlug
 *
 * In-course player payload (SPEC §14): the practice + ordered playlist +
 * server-known completions + resume position, plus a SIGNED streaming URL for
 * media (minted by `ContentAccessService.getStreamingUrl`, which enforces
 * `canView` + signs — the single authority). Written practices carry `body`
 * and null stream URLs. Gated on `canEnterCourse` — deny → `null`. A practice
 * for the team, to anybody else, comes with `shut: 'team'` and neither; a film
 * with no playable file yet with `shut: 'notReady'`.
 * @returns {InCoursePracticeData | null}
 */
app.get(
  '/courses/:courseId/practices/:contentSlug',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min
      // `private, no-store`, as /stream: this carries a written practice's
      // stored body or a per-user HLS token (Codex-hyz1c).
      cache: 'fresh',
    },
    input: {
      params: inCoursePracticeParamsSchema,
    },
    handler: async (ctx): Promise<InCoursePracticeData | null> => {
      const userId = ctx.user.id;
      const { courseId, contentSlug } = ctx.input.params;

      const canEnter = await ctx.services.access.canEnterCourse(
        userId,
        courseId
      );
      if (!canEnter) return null;

      const data = await ctx.services.courseJourney.getInCoursePractice(
        userId,
        courseId,
        contentSlug,
        ctx.env.R2_PUBLIC_URL_BASE
      );
      if (!data) return null;

      // Being in the portal opens the page, not every piece on its path: one for
      // the team is there and closed to everybody else. So each practice asks
      // the authority /stream asks, a reading too: its words are its film.
      // (A reading has nothing to sign, and its URLs come back null.)
      try {
        const stream = await ctx.services.access.getStreamingUrl(userId, {
          contentId: data.practice.contentId,
          expirySeconds: DEFAULT_STREAMING_URL_TTL_SECONDS,
        });
        return {
          ...data,
          streamingUrl: stream.streamingUrl,
          waveformUrl: stream.waveformUrl,
        };
      } catch (error) {
        // The page keeps its name and says why it is shut. Every other refusal
        // is the error it was.
        const shut = shutFor(error);
        if (!shut) throw error;
        return {
          ...data,
          body: null,
          bodyHtml: null,
          shut,
          // What it says of itself is for the team as well.
          ...(shut === 'team' && { description: null, topics: [] }),
        };
      }
    },
  })
);

/**
 * POST /api/journeys/practices/completions
 *
 * Tick a practice off, idempotently (SPEC §11 / D-E). The
 * `uq_practice_completion_user_content` unique index makes a repeat a no-op;
 * the service reads back the canonical row on conflict. Scoped to the
 * authenticated user — the body carries no userId. 403 unless the piece is
 * open to them, or is on the path of a portal that is. A new tick moves the
 * person's library version, so their other tabs and devices read it again.
 * @returns {PracticeTick}
 */
app.post(
  '/practices/completions',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min
    },
    input: {
      body: recordCompletionBodySchema,
    },
    handler: async (ctx): Promise<PracticeTick> => {
      const { contentId, source, completedAt } = ctx.input.body;
      if (!(await ctx.services.access.mayTick(ctx.user.id, contentId))) {
        throw new ForbiddenError('This practice is not open to you');
      }
      return writeThenBumpLibrary(
        libraryBumpOf(ctx),
        () =>
          ctx.services.courseJourney.recordPracticeCompletion(
            ctx.user.id,
            contentId,
            source,
            completedAt ? new Date(completedAt) : undefined
          ),
        (tick) => tick.first
      );
    },
  })
);

/**
 * DELETE /api/journeys/practices/completions/:contentId
 *
 * Take a practice back: the signed-in person's own tick goes, and with it the
 * finished day from every portal of theirs that holds the piece. 204, also
 * when there was none to take back; only a tick removed moves their library
 * version. No access check: it removes nothing but their own mark, and
 * somebody whose membership has ended may still correct it.
 */
app.delete(
  '/practices/completions/:contentId',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min
    },
    input: {
      params: practiceCompletionParamsSchema,
    },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      await writeThenBumpLibrary(
        libraryBumpOf(ctx),
        () =>
          ctx.services.courseJourney.takeBackPractice(
            ctx.user.id,
            ctx.input.params.contentId
          ),
        (gone) => gone
      );
      return null;
    },
  })
);

// ═══════════════════════════════════════════════════════════════════════════
// MEMBER DISCOVERY (Codex-oi2w4 · home / explore / library surfacing)
//
// The public browse reads that make journeys reachable from the member space.
// `/published` is fully PUBLIC (`auth: 'optional'`, NO `canView`) — the org is
// resolved web-side and passed as `organizationId`. `/enrolled` is a PER-USER
// read (`auth: 'required'`) — `userId` comes from the SESSION (never the body);
// the org scopes the shelf to the space being browsed.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * GET /api/journeys/published?organizationId=&featured=true&limit=&q=
 *
 * Published course-journeys as public discovery cards (SPEC §8.5) — the org home
 * "featured" rail (`featured=true`) + the Explore grid (all). Fully PUBLIC; no
 * per-user state. Returns `[]` when the org has no published journeys.
 *
 * Cache: KV cache-aside under `COLLECTION_ORG_JOURNEYS(orgId)` (Codex-72k55), so
 * the portal rails join the content/categories/stats reads beside them on the
 * landing page instead of hitting Postgres every render. `featured` and `limit`
 * take separate data slots under the shared org version key — the landing page
 * reads this endpoint TWICE per render (featured picks + the full rail), so the
 * two must not collide.
 *
 * CDN: `cache: 'public'` + `variesBySession: false`, verified against the
 * handler rather than the docstring — the inputs are the validated
 * `organizationId` / `featured` / `limit` query params and the env-owned CDN
 * base, `ctx.user` and `ctx.session` are never touched, and
 * `listPublishedJourneys` takes no user argument. `featured` and `limit` ride the
 * QUERY STRING, which a shared cache keys on, so the two rails cannot serve each
 * other's rows at the edge either. This route carried the same header via the
 * deleted allow-list.
 * @returns {JourneyCardView[]}
 */
app.get(
  '/published',
  procedure({
    policy: {
      auth: 'optional',
      rateLimit: 'api', // 100 req/min
      cache: 'public',
      variesBySession: false,
    },
    input: {
      query: listPublishedJourneysQuerySchema,
    },
    handler: async (ctx): Promise<JourneyCardView[]> => {
      const { organizationId, featured, limit, q } = ctx.input.query;
      const isFeatured = featured === 'true';
      const cdnBase = ctx.env.R2_PUBLIC_URL_BASE;
      warnOnMissingCdnBase(cdnBase, ctx.obs, 'journeys:published');

      const fetchJourneys = (base: string | undefined) =>
        ctx.services.courseJourney.listPublishedJourneys(organizationId, {
          featured: isFeatured,
          limit,
          r2PublicUrlBase: base,
          q,
        });

      // A search skips KV (Codex-4mxee.3.5): its value is unbounded, so a
      // slot per search would fill the cache, and the slot type carries no
      // `q`, so a cached search would answer the unsearched rail. The CDN
      // still keys on it: it rides the query string.
      if (!ctx.env.CACHE_KV || q) return fetchJourneys(cdnBase);

      // See `/courses` above — `waitUntil` is what makes the write survive.
      const cache = new VersionedCache({
        kv: ctx.env.CACHE_KV,
        waitUntil: (p) => ctx.executionCtx.waitUntil(p),
        obs: ctx.obs,
      });
      const journeys = await getCachedPublishedJourneys(
        cache,
        organizationId,
        { featured: isFeatured, limit },
        cdnBase,
        fetchJourneys
      );
      if (ctx.obs) {
        logCacheStats(cache, ctx.obs, { cacheType: 'journeys:published' });
      }
      return journeys;
    },
  })
);

/**
 * GET /api/journeys/published/practice-names?organizationId=
 *
 * The practices of each published portal, by name, for Search. Public, as the
 * list above: these are the names each portal's sales page shows to anyone,
 * and nothing here depends on who asks.
 * @returns {PortalPracticeNames[]}
 */
app.get(
  '/published/practice-names',
  procedure({
    policy: {
      auth: 'optional',
      rateLimit: 'api', // 100 req/min
      cache: 'public',
      variesBySession: false,
    },
    input: {
      query: journeyOrgQuerySchema,
    },
    handler: async (ctx): Promise<PortalPracticeNames[]> => {
      const { organizationId } = ctx.input.query;
      const read = () =>
        ctx.services.courseJourney.listPortalPracticeNames(organizationId);
      if (!ctx.env.CACHE_KV) return read();
      const cache = new VersionedCache({
        kv: ctx.env.CACHE_KV,
        waitUntil: (p) => ctx.executionCtx.waitUntil(p),
        obs: ctx.obs,
      });
      return getCachedPortalPracticeNames(cache, organizationId, read);
    },
  })
);

/**
 * GET /api/journeys/enrolled?organizationId=
 *
 * The session user's enrolled journeys in the org, with a progress rollup — the
 * library "Your journeys" shelf + "Jump back in" continue rail (SPEC §8.4/§11).
 * `auth: 'required'`; `userId` from the session, `organizationId` scopes results
 * to the browsed space (a user only ever sees their OWN enrollments). Returns
 * `[]` for a user with no enrollments in the org. `paths=true` adds whether
 * each is open to them now, and the path of those that are.
 * @returns {EnrolledJourneyCard[]}
 */
app.get(
  '/enrolled',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min
    },
    input: {
      query: enrolledJourneysQuerySchema,
    },
    handler: async (ctx): Promise<EnrolledJourneyCard[]> => {
      return ctx.services.courseJourney.listEnrolledJourneys(
        ctx.user.id,
        ctx.input.query.organizationId,
        ctx.env.R2_PUBLIC_URL_BASE,
        { paths: ctx.input.query.paths === 'true' }
      );
    },
  })
);

// ═══════════════════════════════════════════════════════════════════════════
// CREATOR / STUDIO management (Codex-isr02 · the page-builder write path)
//
// The authoring side of a journey — list / create / load-for-builder / save.
// AUTHORIZATION mirrors `journey-insights.ts`: `requireOrgManagement` (owner OR
// admin) re-derives the org from the session membership and sets
// `ctx.organizationId`. The `organizationId` in the query string is consumed
// ONLY by the procedure org resolver — every handler forwards `ctx.organizationId`
// (and `ctx.user.id` for the creator), NEVER the client value; the service ALSO
// scopes to that org, so a manager of org A can never touch org B's pages.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * GET /api/journeys/studio/journeys?organizationId=&status=
 * The studio index — the org's journeys/pages, newest-edited first, optional
 * status filter, with `live` course rollups and each row's resolved cover URL.
 * @returns {JourneyListItem[]}
 */
app.get(
  '/studio/journeys',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      query: journeyStudioListQuerySchema,
    },
    handler: async (ctx): Promise<JourneyListItem[]> => {
      return ctx.services.courseJourney.listJourneysForOrg(
        ctx.organizationId,
        ctx.input.query.status,
        // The CDN base is ENV-OWNED, so the route supplies it and the service
        // resolves — the same split every sibling cover/media read uses. Omit it
        // and every `coverImageUrl` comes back null and the studio rows render
        // their typographic fallback tile, which is exactly what this list did
        // before the field existed: the thumbnail is additive, never required.
        ctx.env.R2_PUBLIC_URL_BASE
      );
    },
  })
);

/**
 * POST /api/journeys/studio/journeys?organizationId=  { title, pageType }
 * Create a new journey (course → course + landing_page rows in one tx; landing →
 * page only), as a draft. Returns the new page id + slug (the builder navigates
 * to `/studio/journeys/:id/page`).
 * @returns {{ id: string; slug: string }}
 */
app.post(
  '/studio/journeys',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      query: journeyOrgQuerySchema,
      body: createJourneyBodySchema,
    },
    handler: async (ctx): Promise<{ id: string; slug: string }> => {
      return ctx.services.courseJourney.createJourney(
        ctx.organizationId,
        ctx.user.id,
        ctx.input.body
      );
    },
  })
);

/**
 * GET /api/journeys/studio/journeys/preview/by-slug?organizationId=&slug=
 *
 * The STUDIO live-preview read (Codex-isr02 P0b-2): the same `JourneyCoursePage`
 * envelope as the public sell page but for ANY status, so the builder iframe can
 * render an UNPUBLISHED draft. `requireOrgManagement` AUTHORIZES the
 * client-supplied `organizationId` against the session user's owner/admin
 * membership before using it as `ctx.organizationId` (the handler forwards that
 * verified value, never the raw client one); a non-manager / foreign caller is
 * denied here, so the public sell load's preview fallback fail-closes to 404.
 * The 4-segment path cannot collide with `:pageId` (3 segments), and is
 * registered before it regardless.
 * @returns {JourneyCoursePage | null}
 */
app.get(
  '/studio/journeys/preview/by-slug',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      query: courseBySlugQuerySchema,
    },
    handler: async (ctx): Promise<JourneyCoursePage | null> => {
      return ctx.services.courseJourney.getCoursePagePreview(
        ctx.organizationId,
        ctx.input.query.slug,
        ctx.env.R2_PUBLIC_URL_BASE
      );
    },
  })
);

/**
 * GET /api/journeys/studio/journeys/:pageId?organizationId=
 * Load a page draft into the builder (any status; org-scoped → null if foreign).
 * @returns {JourneyPageRecord | null}
 */
app.get(
  '/studio/journeys/:pageId',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    handler: async (ctx): Promise<JourneyPageRecord | null> => {
      return ctx.services.courseJourney.getJourneyForBuilder(
        ctx.organizationId,
        ctx.input.params.pageId
      );
    },
  })
);

/**
 * PUT /api/journeys/studio/journeys/:pageId?organizationId=  { ...record }
 * Persist the builder's draft (sections/brand/title/slug/status). Publishing a
 * course page publishes its subject course too. 200 with the page's revision
 * after the save, for the next save to name; 412 when the body names a
 * revision the stored page has moved on from (Codex-61zsk.18).
 * @returns {{ revision: string }}
 */
app.put(
  '/studio/journeys/:pageId',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
      body: saveJourneyPageBodySchema,
    },
    handler: async (ctx): Promise<{ revision: string }> => {
      // The URL id and the body id must identify the SAME page — else the URL
      // names a different resource than the one mutated (audit/caching/least-
      // surprise; review L1). Not an IDOR — both are org-scoped by the service —
      // but a mismatch is a client bug, so reject it.
      if (ctx.input.params.pageId !== ctx.input.body.id) {
        throw new ValidationError(
          'Path id does not match the page id in the body'
        );
      }
      // A save can flip `status` to published (or away from it) and can rewrite
      // the title the cards show, so the public rails must go stale. On a
      // rejection too: the write may commit before its read-back fails.
      return await ctx.services.courseJourney
        .saveJourneyPage(ctx.organizationId, ctx.input.body)
        .finally(() =>
          bumpOrgJourneysVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        );
    },
  })
);

/**
 * DELETE /api/journeys/studio/journeys/:pageId?organizationId=
 *
 * SOFT-DELETE a portal's landing page (`deleted_at`) — the studio list's Delete.
 * Nothing else is touched: the subject course, its curriculum, every purchase and
 * every completion survive, and clearing `deleted_at` restores the page.
 *
 * REFUSED (409) WHILE THE PAGE IS PUBLISHED, deliberately. `courses.status` is
 * written ONLY by `cascadeCourseFromPage`, reachable only through the page save,
 * so deleting a live page would leave the course published with no sales page —
 * still on /explore, still resolvable by slug, still on the enrolled shelves,
 * while `/journeys/:slug` 404'd. The service refuses and names the next step;
 * "unpublish, then delete" is a real path because the list's Unpublish goes
 * through that cascade.
 *
 * No `bumpOrgJourneysVersion`: the delete is refused unless the page is already
 * draft or archived, and every cached public read is filtered on
 * `status = 'published'`, so the row this removes was not in any of them.
 * @returns {null} 204
 */
app.delete(
  '/studio/journeys/:pageId',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      await ctx.services.courseJourney.deleteJourneyPage(
        ctx.organizationId,
        ctx.input.params.pageId
      );
      return null;
    },
  })
);

/**
 * POST /api/journeys/studio/journeys/:pageId/duplicate?organizationId=
 *
 * Duplicate the portal's SALES PAGE as a new draft — one `landing_pages` row.
 * NOT the course: the copy carries the source's `subjectType`/`subjectId`, so a
 * duplicated course portal is a second sales page in front of the SAME course
 * (a shape `cascadeCourseFromPage` and `listPublishedJourneys` already handle).
 * Every section gets a fresh id, `design`/`brandOverrides`/`seo` come across, and
 * `offer` does NOT — money is set deliberately, never inherited by a copy.
 *
 * No body. The title and slug are DERIVED server-side (`"<title> (copy)"`, then a
 * verified-free org-unique slug), because the org slug-space spans
 * `landing_pages` AND `courses` and only the service can check both inside the
 * insert's transaction. A client-supplied slug would be a second, racier arbiter.
 *
 * `rateLimit: 'api'` rather than `strict`: this is a cheap authoring gesture, and
 * a creator laying out variants of a page makes several in one sitting. It
 * creates a DRAFT, so nothing public changes and there is no cache to bump.
 *
 * `successStatus: 201` — a POST that CREATES a resource, per the envelope
 * contract in CLAUDE.md. The sibling `POST /studio/journeys` predates that rule
 * and still answers 200; it is left alone rather than changed underneath its
 * callers, so the divergence is recorded here rather than propagated.
 *
 * The 4-segment path cannot collide with the 3-segment `:pageId` route.
 * @returns {{ id: string; slug: string; title: string }} 201
 */
app.post(
  '/studio/journeys/:pageId/duplicate',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    successStatus: 201,
    handler: async (
      ctx
    ): Promise<{ id: string; slug: string; title: string }> => {
      return ctx.services.courseJourney.duplicateJourneyPage(
        ctx.organizationId,
        ctx.user.id,
        ctx.input.params.pageId
      );
    },
  })
);

/**
 * PATCH /api/journeys/studio/journeys/:pageId/offer?organizationId=  { ...offer }
 *
 * Set the journey's ways-in + prices (pence, GBP). The ONLY write path to a
 * course's price: it persists the page's offer presentation AND the authoritative
 * `courses.price_cents` in one transaction, so the sales page and the checkout can
 * never disagree about whether the journey is buyable.
 *
 * Separate from the page save (`PUT :pageId`) deliberately — pricing is a commerce
 * mutation with a different blast radius than page copy, and a creator must be able
 * to change a price without republishing the page body. `strict` rate limit for the
 * same reason (matching the checkout/sensitive-mutation preset).
 *
 * The 4-segment path cannot collide with the 3-segment `:pageId` route.
 * @returns {PageOffer}
 */
app.patch(
  '/studio/journeys/:pageId/offer',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'strict',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
      body: updateJourneyOfferBodySchema,
    },
    handler: async (ctx): Promise<PageOffer> => {
      // `priceCents` is on every portal card, so a price change that did not
      // reach the rails would advertise the OLD price for up to the cache TTL.
      // On a rejection too: the write may have committed.
      return await ctx.services.courseJourney
        .updateJourneyOffer(
          ctx.organizationId,
          ctx.input.params.pageId,
          ctx.input.body
        )
        .finally(() =>
          bumpOrgJourneysVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        );
    },
  })
);

/**
 * GET /api/journeys/studio/journeys/:pageId/media?organizationId=
 *
 * The journey's SELL MEDIA (Codex-eqh0z): the four `media_items` refs the sales
 * page's `introVideo` / `reel` / `guide` sections resolve their primary content
 * from, plus the still cover URL. The builder's media panel opens on this.
 *
 * Separate from `GET :pageId` (the page draft) because these columns live on the
 * subject COURSE, not the landing page, and because the page-save body is
 * `.strict()` — folding them into that record would make every save 400.
 * @returns {JourneySellMedia}
 */
app.get(
  '/studio/journeys/:pageId/media',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    handler: async (ctx): Promise<JourneySellMedia> => {
      return ctx.services.courseJourney.getJourneySellMedia(
        ctx.organizationId,
        ctx.input.params.pageId,
        ctx.env.R2_PUBLIC_URL_BASE,
        // The picker lists this user's library, so the preview-only note
        // covers it (owner P10).
        ctx.user.id
      );
    },
  })
);

/**
 * PATCH /api/journeys/studio/journeys/:pageId/media?organizationId=  { ...ids }
 *
 * Set the journey's sell media — the write path that did not exist before
 * Codex-eqh0z, which is why `introVideo`, `reel` and `guide` could never show
 * their primary content.
 *
 * A TOTAL write: an omitted slot is `null` and CLEARS. Every non-null id is
 * org-scoped in the service (the media's creator must hold an active membership
 * in this org) and a foreign id is rejected with 403 BEFORE anything is written
 * — `media_items` has no `organization_id`, so the FK alone would accept another
 * org's media onto this org's public sales page.
 *
 * The 4-segment path cannot collide with the 3-segment `:pageId` route.
 * @returns {JourneySellMedia}
 */
app.patch(
  '/studio/journeys/:pageId/media',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
      body: updateJourneySellMediaBodySchema,
    },
    handler: async (ctx): Promise<JourneySellMedia> =>
      // The write path does not touch the two UPLOADED stills (the cover and,
      // since A32, the hero image), but their keys come back on the same
      // `.returning()` row — so the base goes IN and the service resolves them.
      //
      // This replaces a second, full `getJourneySellMedia` read that existed
      // purely to recover `coverImageUrl` from the hard `null` the service used
      // to echo. One round-trip instead of two, and — the reason for the change —
      // the hero image would otherwise have needed the identical compensation
      // added here a second time.
      ctx.services.courseJourney
        .updateJourneySellMedia(
          ctx.organizationId,
          ctx.input.params.pageId,
          ctx.input.body,
          ctx.env.R2_PUBLIC_URL_BASE
        )
        // The sales page's cached shell says which films the stream carries
        // (`filmsAttached`), so the write stales it (Codex-4mxee.10.18). On a
        // rejection too: the write may commit before its read-back fails
        // (Codex-kk9nv.16).
        .finally(() =>
          bumpOrgJourneysVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        ),
  })
);

/**
 * PATCH /api/journeys/studio/journeys/:pageId/featured?organizationId=  { featured }
 *
 * Feature (or un-feature) a journey portal on the ORG HOMEPAGE — the write path to
 * `landing_pages.featured` that did not exist before. `GET /published?featured=true`
 * has filtered on this column since it shipped, so the home rail was readable but
 * never curatable: it showed whatever a seed happened to set.
 *
 * Separate from the page save (`PUT :pageId`) deliberately — that body is `.strict()`
 * AND shared with the builder's autosave, so folding `featured` in would either 400
 * every existing save or silently drop the value while reporting "Page saved" (the
 * failure `offer` and `seo` already caused there). Curation is also a different
 * gesture from authoring: the creator features a finished portal from the studio
 * index without reopening its body.
 *
 * `rateLimit: 'api'` (100/min), NOT the sibling offer route's `strict` (20/min) — the
 * divergence is deliberate: featuring is a cheap, reversible curation toggle, and a
 * creator arranging the homepage rail flips several portals in one sitting. `strict`
 * would lock them out mid-curation. Pricing earns `strict` because it moves money;
 * this does not.
 *
 * Orthogonal to publish status — the published-journeys read filters `status` on its
 * own, so featuring a draft stores intent with no public effect.
 *
 * The 4-segment path cannot collide with the 3-segment `:pageId` route.
 * @returns 204 No Content
 */
app.patch(
  '/studio/journeys/:pageId/featured',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
      body: setJourneyFeaturedBodySchema,
    },
    handler: async (ctx): Promise<null> => {
      // `featured` decides which rail a card appears in AND leads the ordering of
      // both, so the featured and unfeatured slots must BOTH go stale. One bump
      // on the shared org version key does that atomically, on a rejection too.
      await ctx.services.courseJourney
        .setJourneyFeatured(
          ctx.organizationId,
          ctx.input.params.pageId,
          ctx.input.body.featured
        )
        .finally(() =>
          bumpOrgJourneysVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        );
      return null;
    },
  })
);

/**
 * Run a write that gives the portal another cover, or none, then delete the
 * old cover's drawings. The write answers the ones the row named as it was
 * written; one that failed may have landed all the same, so then the ones
 * read before it are put to the row (`dropCoverEngraving` asks it first).
 */
async function dropOldCoverEngraving(
  images: Pick<ImageProcessingService, 'dropCoverEngraving'>,
  before: {
    courseId: string;
    coverImageKey: string | null;
    coverEngraving: string | null;
  },
  write: () => Promise<{ droppedEngraving: DroppedEngraving | null }>
): Promise<void> {
  const { courseId, coverImageKey, coverEngraving: word } = before;
  try {
    const { droppedEngraving } = await write();
    if (droppedEngraving) await images.dropCoverEngraving(droppedEngraving);
  } catch (error) {
    if (coverImageKey && word) {
      await images.dropCoverEngraving({ courseId, coverImageKey, word });
    }
    throw error;
  }
}

/**
 * POST /api/journeys/studio/journeys/:pageId/cover?organizationId=
 *
 * Upload (or replace) the journey's still COVER image — the poster the journey
 * card renders (Codex-eqh0z). `courses` had three VIDEO refs and no poster
 * column at all, which is why `JourneyCard` was typographic-only.
 *
 * Content-Type: multipart/form-data. Form field: `cover` (file).
 *
 * The cover is NOT a `media_items` ref: `media_items` is CHECK-constrained to
 * ('video','audio'), so a still image cannot live there. It reuses the category
 * cover pipeline instead — sm/md/lg/xl WebP variants in a new folder per
 * upload under `courses/{id}/cover`, and the write deletes the cover it
 * replaces (Codex-kk9nv.5). The page is resolved (and org-scoped) BEFORE R2 is written, so an
 * out-of-org id can never seed an orphaned cover.
 * @returns {{ coverImageUrl: string }}
 */
app.post(
  '/studio/journeys/:pageId/cover',
  multipartProcedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    files: {
      cover: {
        required: true,
        maxSize: MAX_IMAGE_SIZE_BYTES,
        allowedMimeTypes: Array.from(SUPPORTED_IMAGE_MIME_TYPES),
      },
    },
    handler: async (ctx): Promise<{ coverImageUrl: string }> => {
      // Resolve (and org-scope) the subject course FIRST — a foreign or
      // non-course page must 404 before any R2 object exists. The stored keys
      // come back with it: the write below deletes the cover it replaces
      // (Codex-29fs0, Codex-kk9nv.5).
      const course = await ctx.services.courseJourney.getCourseStillImageKeys(
        ctx.organizationId,
        ctx.input.params.pageId
      );
      const { courseId } = course;

      const processed = await ctx.services.imageProcessing.processCourseCover(
        courseId,
        new File([ctx.files.cover.buffer], ctx.files.cover.name, {
          type: ctx.files.cover.type,
        })
      );

      // The org-aware service owns the DB write (same split as categories).
      // Wrapped so a failed write cannot strand the variants (Codex-29fs0).
      //
      // `coverImageUrl` is on every portal card — without the bump a creator
      // uploads a cover, sees it in the builder, and the rails keep rendering the
      // typographic fallback until the TTL lapses. Bumped even when the write
      // throws: it can commit and still report failure, and the cover it
      // replaced is then deleted (Codex-kk9nv.16).
      await dropOldCoverEngraving(ctx.services.imageProcessing, course, () =>
        ctx.services.imageProcessing.persistStillWithOrphanCleanup(
          {
            key: processed.coverImageKey,
            imageType: 'course_cover',
            entityType: 'course',
            entityId: courseId,
            storedKey: course.coverImageKey,
          },
          () =>
            ctx.services.courseJourney.setCourseCoverImageKey(
              ctx.organizationId,
              ctx.input.params.pageId,
              processed.coverImageKey
            )
        )
      ).finally(() =>
        bumpOrgJourneysVersion(
          ctx.env,
          ctx.executionCtx,
          ctx.organizationId,
          ctx.obs
        )
      );

      return { coverImageUrl: processed.url };
    },
  })
);

/**
 * DELETE /api/journeys/studio/journeys/:pageId/cover?organizationId=
 *
 * Clear the journey's cover — the card falls back to its typographic form.
 *
 * Clears the DB key, then deletes the folder it named. Each upload goes to a
 * new folder (Codex-kk9nv.5), so nothing would ever overwrite this one.
 * @returns {null} 204
 */
app.delete(
  '/studio/journeys/:pageId/cover',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      // The stored key first: once it is cleared, nothing names the folder.
      const course = await ctx.services.courseJourney.getCourseStillImageKeys(
        ctx.organizationId,
        ctx.input.params.pageId
      );
      // Bumped on a rejection too: the clear may have committed.
      try {
        await dropOldCoverEngraving(ctx.services.imageProcessing, course, () =>
          ctx.services.courseJourney.setCourseCoverImageKey(
            ctx.organizationId,
            ctx.input.params.pageId,
            null
          )
        );
        await ctx.services.imageProcessing.deleteDroppedStill({
          imageType: 'course_cover',
          entityType: 'course',
          entityId: course.courseId,
          droppedKey: course.coverImageKey,
        });
      } finally {
        bumpOrgJourneysVersion(
          ctx.env,
          ctx.executionCtx,
          ctx.organizationId,
          ctx.obs
        );
      }
      return null;
    },
  })
);

/** One of a cover's two drawings: a picture, decoded and saved again here. */
const DRAWING_FILE = {
  required: true,
  maxSize: COVER_ENGRAVING_MAX_UPLOAD_BYTES,
  allowedMimeTypes: ['image/webp', 'image/png'],
} as const;

/**
 * POST /api/journeys/studio/journeys/:pageId/cover/engraving
 *   ?organizationId=&inks=&coverKey=
 *
 * Keep the cover's two drawings, for a paper ground and a dark one. The
 * studio's browser drew them from the cover; `coverKey` says which cover, and
 * `inks` how. Each is decoded and saved again here at exactly its size, and
 * the pair is named on the portal together: a card has both or neither. A
 * pair sent again replaces the last.
 *
 * Multipart form: `paper` and `dark`, 960 by 640, WebP or PNG (one browser
 * can't make a WebP).
 *
 * 404 for another org's portal or one with no cover; 409 when the cover has
 * changed since; 400 for a wrong size, a file that isn't a picture, or one
 * too heavy to serve. Nothing is stored in any of them.
 * @returns {{ coverEngraving: CoverEngraving | null }}
 */
app.post(
  '/studio/journeys/:pageId/cover/engraving',
  multipartProcedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'strict',
    },
    input: {
      params: journeyPageParamsSchema,
      query: coverEngravingQuerySchema,
    },
    files: { paper: DRAWING_FILE, dark: DRAWING_FILE },
    handler: async (
      ctx
    ): Promise<{ coverEngraving: CoverEngraving | null }> => {
      const { courseJourney, imageProcessing } = ctx.services;
      const { pageId } = ctx.input.params;
      const cover = await courseJourney.getCoverToDraw(
        ctx.organizationId,
        pageId,
        ctx.input.query.coverKey
      );
      const asFile = (f: { buffer: ArrayBuffer; name: string; type: string }) =>
        new File([f.buffer], f.name, { type: f.type });
      const word = await imageProcessing
        .keepCoverEngraving(
          cover,
          ctx.input.query.inks,
          { paper: asFile(ctx.files.paper), dark: asFile(ctx.files.dark) },
          (word) =>
            courseJourney.setCourseCoverEngraving(ctx.organizationId, pageId, {
              coverImageKey: cover.coverImageKey,
              word,
            })
        )
        // On a failure too: the write may have landed.
        .finally(() =>
          bumpOrgJourneysVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        );
      return {
        coverEngraving: courseJourney.coverEngravingUrls(
          cover.coverImageKey,
          word,
          ctx.env.R2_PUBLIC_URL_BASE
        ),
      };
    },
  })
);

/**
 * POST /api/journeys/studio/journeys/:pageId/pictures?organizationId=&for=guide
 * POST /api/journeys/studio/journeys/:pageId/pictures?organizationId=&for=stage&stageId=
 *
 * Upload (or replace) one of the portal's own pictures: the guide's photograph,
 * or a stage's. Content-Type: multipart/form-data. Form field: `picture`.
 *
 * The page, and the stage in it, are resolved in this space BEFORE anything is
 * stored, as the cover's are. A picture that another upload put there meanwhile
 * is the one this write replaced, so its files go too.
 * @returns {{ pictureUrl: string }}
 */
app.post(
  '/studio/journeys/:pageId/pictures',
  multipartProcedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: portalPictureQuerySchema,
    },
    files: {
      picture: {
        required: true,
        maxSize: MAX_IMAGE_SIZE_BYTES,
        allowedMimeTypes: Array.from(SUPPORTED_IMAGE_MIME_TYPES),
      },
    },
    handler: async (ctx): Promise<{ pictureUrl: string }> => {
      const { courseJourney, imageProcessing } = ctx.services;
      const { pageId } = ctx.input.params;
      const target = ctx.input.query;
      const { owner, key: storedKey } = await courseJourney.getPortalPicture(
        ctx.organizationId,
        pageId,
        target
      );
      const { picture } = ctx.files;
      const stored = await imageProcessing.processPortalPicture(
        owner,
        new File([picture.buffer], picture.name, { type: picture.type })
      );
      const { replaced } = await imageProcessing
        .persistStillWithOrphanCleanup(
          { ...owner, key: stored.key, storedKey },
          () =>
            courseJourney.setPortalPicture(
              ctx.organizationId,
              pageId,
              target,
              stored.key
            )
        )
        // On a failure too: the write may have landed.
        .finally(() =>
          bumpOrgJourneysVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        );
      if (replaced !== storedKey) {
        await imageProcessing.deleteDroppedStill({
          ...owner,
          droppedKey: replaced,
        });
      }
      return { pictureUrl: stored.url };
    },
  })
);

/**
 * DELETE /api/journeys/studio/journeys/:pageId/pictures?organizationId=&for=guide
 * DELETE /api/journeys/studio/journeys/:pageId/pictures?organizationId=&for=stage&stageId=
 *
 * Take that picture away, and its files with it. The same answer when there is
 * none: what was asked for is so.
 * @returns {null} 204
 */
app.delete(
  '/studio/journeys/:pageId/pictures',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: portalPictureQuerySchema,
    },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      const { courseJourney, imageProcessing } = ctx.services;
      const { pageId } = ctx.input.params;
      const target = ctx.input.query;
      const { owner } = await courseJourney.getPortalPicture(
        ctx.organizationId,
        pageId,
        target
      );
      // Bumped on a rejection too: the clear may have committed.
      try {
        const { replaced } = await courseJourney.setPortalPicture(
          ctx.organizationId,
          pageId,
          target,
          null
        );
        await imageProcessing.deleteDroppedStill({
          ...owner,
          droppedKey: replaced,
        });
      } finally {
        bumpOrgJourneysVersion(
          ctx.env,
          ctx.executionCtx,
          ctx.organizationId,
          ctx.obs
        );
      }
      return null;
    },
  })
);

/**
 * POST /api/journeys/studio/journeys/:pageId/hero-image?organizationId=
 *
 * Upload (or replace) the journey's HERO IMAGE — the still the sales page's
 * loudest section paints (Codex-490z7, contract amendment A32).
 *
 * Content-Type: multipart/form-data. Form field: `image` (file).
 *
 * WHY A SECOND STILL ENDPOINT rather than a slot on the cover route: the two
 * stills are different sizes with different jobs (the cover serves a card at
 * `md`, the hero paints edge to edge at `lg`) and they clear independently. A
 * `?slot=` discriminator on one route would make the response shape conditional
 * and give both a single cache-bump story they do not share.
 *
 * Modelled verbatim on the cover route above, including the ORDERING that matters:
 * the page is resolved (and org-scoped) BEFORE R2 is written, so an out-of-org or
 * non-course page 404s and can never seed an orphaned object. The hero is NOT a
 * `media_items` ref — that table is CHECK-constrained to ('video','audio'), which
 * is precisely why this endpoint had to exist for a creator to use a photograph.
 * A new folder per upload, and the write deletes the hero it replaces.
 * @returns {{ heroImageUrl: string }}
 */
app.post(
  '/studio/journeys/:pageId/hero-image',
  multipartProcedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    files: {
      image: {
        required: true,
        maxSize: MAX_IMAGE_SIZE_BYTES,
        allowedMimeTypes: Array.from(SUPPORTED_IMAGE_MIME_TYPES),
      },
    },
    handler: async (ctx): Promise<{ heroImageUrl: string }> => {
      // Resolve (and org-scope) the subject course FIRST — a foreign or
      // non-course page must 404 before any R2 object exists. Stored keys come
      // back with it for the cleanup decision below (Codex-29fs0).
      const course = await ctx.services.courseJourney.getCourseStillImageKeys(
        ctx.organizationId,
        ctx.input.params.pageId
      );
      const { courseId } = course;

      const processed = await ctx.services.imageProcessing.processCourseHero(
        courseId,
        new File([ctx.files.image.buffer], ctx.files.image.name, {
          type: ctx.files.image.type,
        })
      );

      // The org-aware service owns the DB write (same split as the cover).
      //
      // The bump is BELT AND BRACES, and stated honestly rather than copied
      // from the cover. I checked what the org journeys version actually keys:
      // only the two CACHED list reads (`getCachedPublishedCourses` :134,
      // `getCachedPublishedJourneys` :477). The hero image reaches a visitor
      // through `/courses/:courseId/sell-preview`, which is an UNCACHED read, and
      // no card carries a hero today — so unlike the cover, this bump changes
      // nothing a creator can currently see.
      //
      // It stays for two reasons: the two still-image endpoints must not diverge
      // in their cache story for a reader to have to work out which one bumps,
      // and the moment a card does render a hero the omission would be a stale
      // rail with no obvious cause. The cost is one KV write on an
      // org-manager-only, rate-limited route. Like the cover's, it runs even
      // when the write throws (Codex-kk9nv.16).
      await ctx.services.imageProcessing
        .persistStillWithOrphanCleanup(
          {
            key: processed.heroImageKey,
            imageType: 'course_hero',
            entityType: 'course',
            entityId: courseId,
            storedKey: course.heroImageKey,
          },
          () =>
            ctx.services.courseJourney.setCourseHeroImageKey(
              ctx.organizationId,
              ctx.input.params.pageId,
              processed.heroImageKey
            )
        )
        .finally(() =>
          bumpOrgJourneysVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        );

      return { heroImageUrl: processed.url };
    },
  })
);

/**
 * DELETE /api/journeys/studio/journeys/:pageId/hero-image?organizationId=
 *
 * Clear the journey's uploaded hero image.
 *
 * This does NOT leave the hero blank — it drops the page back to A32's next link,
 * `courses.heroMediaId`'s poster frame, and then to the section's synthetic
 * plate. That graceful degradation is why the uploaded image is its own column
 * rather than a replacement for the media ref.
 *
 * Clears the DB key, then deletes the folder it named, as the cover's DELETE
 * does.
 * @returns {null} 204
 */
app.delete(
  '/studio/journeys/:pageId/hero-image',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      const course = await ctx.services.courseJourney.getCourseStillImageKeys(
        ctx.organizationId,
        ctx.input.params.pageId
      );
      // Bumped on a rejection too: the clear may have committed.
      try {
        await ctx.services.courseJourney.setCourseHeroImageKey(
          ctx.organizationId,
          ctx.input.params.pageId,
          null
        );
        await ctx.services.imageProcessing.deleteDroppedStill({
          imageType: 'course_hero',
          entityType: 'course',
          entityId: course.courseId,
          droppedKey: course.heroImageKey,
        });
      } finally {
        bumpOrgJourneysVersion(
          ctx.env,
          ctx.executionCtx,
          ctx.organizationId,
          ctx.obs
        );
      }
      return null;
    },
  })
);

/**
 * POST /api/journeys/studio/journeys/:pageId/signature-image?organizationId=
 *
 * Upload the course's SIGNATURE image — the third still-image slot, and the one
 * `guide.letter` needs to render what its name describes (Codex-wqxv4 option A,
 * contract A32). Deliberately identical in shape to the `hero-image` pair above
 * and to `cover`: `media_items` is CHECK-constrained to ('video','audio'), so a
 * still cannot live there, which is why all three of these are R2-key columns
 * rather than media refs.
 *
 * The page is resolved (and org-scoped) BEFORE R2 is written, so an out-of-org id
 * can never seed an orphaned object.
 * @returns {{ signatureImageUrl: string }}
 */
app.post(
  '/studio/journeys/:pageId/signature-image',
  multipartProcedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    files: {
      image: {
        required: true,
        maxSize: MAX_IMAGE_SIZE_BYTES,
        allowedMimeTypes: Array.from(SUPPORTED_IMAGE_MIME_TYPES),
      },
    },
    handler: async (ctx): Promise<{ signatureImageUrl: string }> => {
      // Resolve (and org-scope) the subject course FIRST — a foreign or
      // non-course page must 404 before any R2 object exists. Stored keys come
      // back with it for the cleanup decision below (Codex-29fs0).
      const course = await ctx.services.courseJourney.getCourseStillImageKeys(
        ctx.organizationId,
        ctx.input.params.pageId
      );
      const { courseId } = course;

      const processed =
        await ctx.services.imageProcessing.processCourseSignature(
          courseId,
          new File([ctx.files.image.buffer], ctx.files.image.name, {
            type: ctx.files.image.type,
          })
        );

      await ctx.services.imageProcessing.persistStillWithOrphanCleanup(
        {
          key: processed.signatureImageKey,
          imageType: 'course_signature',
          entityType: 'course',
          entityId: courseId,
          storedKey: course.signatureImageKey,
        },
        () =>
          ctx.services.courseJourney.setCourseSignatureImageKey(
            ctx.organizationId,
            ctx.input.params.pageId,
            processed.signatureImageKey
          )
      );

      // NO `bumpOrgJourneysVersion` HERE, and that is a decision rather than an
      // omission. The org journeys version keys only the two CACHED list reads,
      // and a signature reaches a visitor solely through
      // `/courses/:courseId/sell-preview`, which is UNCACHED. The hero route
      // above bumps it as belt-and-braces because a card may one day carry a
      // hero; a signature is a guide-section mark and will never be on a card,
      // so a KV write per upload would buy nothing. If a card ever renders one,
      // add the bump here and delete this comment.
      return { signatureImageUrl: processed.url };
    },
  })
);

/**
 * DELETE /api/journeys/studio/journeys/:pageId/signature-image?organizationId=
 *
 * Clear the course's uploaded signature.
 *
 * Unlike the hero, nothing stands in: the upload is the signature's only source
 * (Codex-61zsk.47), so the guide signs off with the typeset name. The
 * `courses.signatureMediaId` poster still used to, which is why the uploaded image
 * is its own column rather than a replacement for the media ref.
 *
 * Clears the DB key, then deletes the folder it named, as the cover's DELETE
 * does.
 * @returns {null} 204
 */
app.delete(
  '/studio/journeys/:pageId/signature-image',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      const course = await ctx.services.courseJourney.getCourseStillImageKeys(
        ctx.organizationId,
        ctx.input.params.pageId
      );
      await ctx.services.courseJourney.setCourseSignatureImageKey(
        ctx.organizationId,
        ctx.input.params.pageId,
        null
      );
      await ctx.services.imageProcessing.deleteDroppedStill({
        imageType: 'course_signature',
        entityType: 'course',
        entityId: course.courseId,
        droppedKey: course.signatureImageKey,
      });
      return null;
    },
  })
);

/**
 * POST /api/journeys/studio/journeys/:pageId/images?organizationId=
 *
 * Upload a FREE-PLACEMENT page image (contract amendment A3, Codex-61zsk.10)
 * — NOT another fixed still slot like the three routes above. The page-kit's
 * block inspector may put the returned `key` into ANY prop on ANY section
 * (`props.image`, `props.background`, `items[].image`, ...); this route has
 * no idea which, and does not need to — `ImageRef = { key, alt? }` is a
 * convention the web and the save-time orphan scan both honour, not
 * something this endpoint enforces or validates.
 *
 * Content-Type: multipart/form-data. Form field: `image` (file).
 *
 * NO DELETE ROUTE, and that is deliberate, not an oversight: unlike a still
 * slot, there is no column to clear. Every upload is queued for the orphan
 * sweep the moment it lands, and so is every image a save drops
 * (`CourseJourneyService.saveJourneyPage`'s deep-scan diff); the sweep keeps
 * an image for as long as a page references it and reclaims it once none does.
 *
 * `rateLimit: 'strict'` (20/min) rather than the siblings' `'api'`: those
 * keep one folder per course slot (each write deletes the one it replaces),
 * so their storage is bounded, while every call here mints a new key and
 * writes four new objects that only the sweep reclaims.
 *
 * The page is resolved (and org-scoped) BEFORE any R2 write, exactly like
 * the cover/hero/signature routes above, so a foreign or missing page 404s
 * and never seeds an orphaned object. UNLIKE those three, this does not
 * resolve a subject COURSE at all (`assertJourneyPageInOrg`, not
 * `getCourseStillImageKeys`) — a page image belongs to the page itself and
 * works for every `pageType`.
 *
 * `imageId` is minted HERE, not accepted from the client: every upload gets
 * a fresh uuid, so two uploads for the
 * same page never collide and neither ever overwrites the other (see
 * `ImageProcessingService.processPageImage`).
 * @returns {{ key: string; url: string; width: number; height: number }}
 */
app.post(
  '/studio/journeys/:pageId/images',
  multipartProcedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'strict',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    files: {
      image: {
        required: true,
        maxSize: MAX_IMAGE_SIZE_BYTES,
        allowedMimeTypes: Array.from(SUPPORTED_IMAGE_MIME_TYPES),
      },
    },
    handler: async (
      ctx
    ): Promise<{
      key: string;
      url: string;
      width: number;
      height: number;
    }> => {
      // Resolve (and org-scope) the page FIRST — a foreign or missing page
      // must 404 before any R2 object exists (Codex-29fs0's ordering rule).
      await ctx.services.courseJourney.assertJourneyPageInOrg(
        ctx.organizationId,
        ctx.input.params.pageId
      );

      const processed = await ctx.services.imageProcessing.processPageImage(
        ctx.input.params.pageId,
        crypto.randomUUID(),
        new File([ctx.files.image.buffer], ctx.files.image.name, {
          type: ctx.files.image.type,
        })
      );

      // The picture's own size rides back so the page can store it on the
      // `ImageRef` (`w`/`h`): its shape, and the sign that it has an `xl`.
      return {
        key: processed.key,
        url: processed.url,
        width: processed.width,
        height: processed.height,
      };
    },
  })
);

/** Could somebody new join this portal today? By its offer's own ways in. */
async function isJoinable(
  courseAccess: Pick<CourseAccessService, 'getCourseOffer'>,
  courseId: string
): Promise<boolean> {
  const { paths } = await courseAccess.getCourseOffer(courseId, null);
  return paths.length > 0;
}

/**
 * GET /api/journeys/studio/journeys/:pageId/curriculum?organizationId=
 *
 * The admin CURRICULUM read for the two-pane editor (Codex-03cwh): the journey's
 * subject-course stages + practice joins, INCLUDING practices whose linked
 * content is still a draft (unlike the public/member reads), each with the
 * picker metadata the inspector needs (title/type/thumbnail/status). The course
 * is resolved from the landing-page `:pageId` (org-scoped) — a foreign, missing,
 * or non-course page 404s. The 4-segment path cannot collide with the 3-segment
 * `:pageId` route.
 * @returns {EditorCurriculum}
 */
app.get(
  '/studio/journeys/:pageId/curriculum',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
    },
    handler: async (ctx): Promise<EditorCurriculum> => {
      const courseId = await ctx.services.courseJourney.resolveCourseIdForPage(
        ctx.organizationId,
        ctx.input.params.pageId
      );
      const [curriculum, joinable] = await Promise.all([
        ctx.services.courseJourney.getCourseCurriculumForEditor(
          ctx.organizationId,
          courseId,
          // The canvas draws each practice's picture (Codex-e140e, -61zsk.52).
          ctx.env.R2_PUBLIC_URL_BASE
        ),
        isJoinable(ctx.services.courseAccess, courseId),
      ]);
      return { ...curriculum, joinable };
    },
  })
);

/**
 * PUT /api/journeys/studio/journeys/:pageId/curriculum?organizationId=  { stages }
 *
 * Bulk-save the whole curriculum (stages + practice joins) for the journey's
 * subject course in ONE transaction — diff against the persisted state and
 * reconcile (insert/rename/reorder/soft-delete stages; insert/remove/reorder
 * practice joins), space-guarding every practice's content to the course's org.
 * The stage reorder respects the `(courseId, sortOrder)` unique index. Returns
 * the freshly-persisted curriculum (server ids for newly-added stages).
 * @returns {EditorCurriculum}
 */
app.put(
  '/studio/journeys/:pageId/curriculum',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: journeyPageParamsSchema,
      query: journeyOrgQuerySchema,
      body: saveCurriculumBodySchema,
    },
    handler: async (ctx): Promise<EditorCurriculum> => {
      const courseId = await ctx.services.courseJourney.resolveCourseIdForPage(
        ctx.organizationId,
        ctx.input.params.pageId
      );
      // The CONTENT fan-out, not just the portals': every card reports
      // `stageCount`/`practiceCount`, which this write is the authoring path
      // for, AND the save sets `courseOnly` on the practices it links (and
      // clears it on those it drops). Every public content read leaves a
      // course-only practice out: the catalogue slots, the creators list and
      // the topic list with its per-topic counts. So they change too
      // (Codex-u3vil; Codex-8swlj review r2). `bumpOrgContentVersion` bumps
      // the org's journeys version along with them.
      //
      // On settle, not on success: the save commits, then reads the editor's
      // curriculum back, so it can reject after the flags have flipped
      // (Codex-kk9nv.16; review r3). The bump never throws, so it cannot
      // replace the save's own error.
      //
      // Read first: the save changes no way in, and a read that fails after it
      // would report a save that worked as one that did not.
      const joinable = await isJoinable(ctx.services.courseAccess, courseId);
      const curriculum = await ctx.services.courseJourney
        .saveCurriculum(
          ctx.organizationId,
          courseId,
          ctx.input.body,
          ctx.env.R2_PUBLIC_URL_BASE
        )
        .finally(() =>
          bumpOrgContentVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        );
      return { ...curriculum, joinable };
    },
  })
);

export default app;
