import {
  type CourseEntryResponse,
  type CourseFilmStreamResponse,
  createContentAccessService,
  type FilmTokenPayload,
  type FreePreviewResponse,
  type MediaPreviewTokenPayload,
  type OrgFilmStreamResponse,
  type OrgFilmTokenPayload,
  type PlaybackProgressResponse,
  publicUrl,
  type StreamingUrlResponse,
  type TokenRefusal,
  type UpdatePlaybackProgressResponse,
  verifyFilmToken,
  verifyHlsToken,
  verifyMediaPreviewToken,
  verifyOrgFilmToken,
} from '@codex/access';
import { CACHE_PRESETS } from '@codex/constants';
import {
  combineSubjects,
  type RateLimitSubjectResolver,
  rateLimit,
  trustedIpSubject,
} from '@codex/security';
import type { HonoEnv } from '@codex/shared-types';
import {
  canEnterCourseParamsSchema,
  canViewEachBodySchema,
  canViewParamsSchema,
  courseFilmParamsSchema,
  courseFilmQuerySchema,
  courseFilmVariantParamsSchema,
  courseParamsSchema,
  createIdParamsSchema,
  hlsProxyQuerySchema,
  hlsVariantParamsSchema,
  listSavedItemsSchema,
  listUserLibrarySchema,
  orgFilmParamsSchema,
  orgFilmVariantParamsSchema,
  savePlaybackProgressSchema,
  streamingUrlQuerySchema,
  unfinishPlaybackSchema,
  withdrawnContentQuerySchema,
} from '@codex/validation';
import { PaginatedResult, procedure } from '@codex/worker-utils';
import { type Context, Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { libraryBumpOf, writeThenBumpLibrary } from './library-bump';
import { resolveR2PublicBases, toPublicItem } from './r2-public-urls';

const app = new Hono<HonoEnv>();

/** The preview clip's length, as the transcoder cuts it (runpod handler). */
const FREE_PREVIEW_SECONDS = 30;

/**
 * Headers for every proxied playlist response (RFC 8216 §4 content type).
 *
 * `CACHE_PRESETS.fresh` (= `private, no-store`) because the body embeds
 * short-lived presigned URLs and a per-user HLS token: a copy on ANY disk —
 * a shared cache's or the viewer's own browser's — outlives the credential
 * inside it. Not merely per-viewer, per-REQUEST.
 *
 * NAMED RATHER THAN SPELLED OUT. The eight HLS playlist proxies (content,
 * course film, org film and media preview, master and variant) are plain Hono
 * handlers, not `procedure()` calls, so they cannot declare `policy.cache` and
 * must set the header themselves. Using the preset is what keeps the value on the same
 * dial as every other response in the platform: the string is unchanged
 * (byte-identical to the literal this replaced), but the reasoning above now
 * sits beside the five siblings it is being chosen over, and a central change
 * to what `fresh` means reaches here instead of stopping at a local literal.
 */
const HLS_PLAYLIST_HEADERS = {
  'Content-Type': 'application/vnd.apple.mpegurl',
  'Cache-Control': CACHE_PRESETS.fresh,
} as const;

/**
 * Count against the HLS token the caller presented.
 *
 * The eight playlist proxies carry no session: the video player authenticates with the
 * short-lived token in the query string, so `sessionSubject()` names nothing
 * and — when the player is reached through a worker hop — `trustedIpSubject()`
 * names nothing either. The token is the one subject this surface can ALWAYS
 * name, so keying on it is what keeps the limiter from permanently failing
 * open here. A content token is per-user and per-media, which is exactly the
 * granularity a segment-refresh budget wants; a film token is minted per
 * press for an anonymous visitor, so its bucket is per press and per course,
 * and the address bucket bounds the visitor. The middleware SHA-256s the value before it
 * reaches a bucket key or a log line.
 *
 * A random-token flood still mints a fresh bucket per request; the address
 * bucket beside it is what covers that, and the token is verified immediately
 * after, so a bogus one costs a signature check and a 403.
 */
const hlsTokenSubject = (): RateLimitSubjectResolver => (c) => {
  const token = c.req.query('token');
  return token ? { kind: 'credential', value: token } : null;
};

/**
 * Streaming rate-limit middleware for the raw HLS proxy routes. Built inline
 * (rather than at module load) so it can read the per-request env — mirrors
 * the `streaming` preset the `procedure()`-based `/stream` route declares.
 *
 * Mounted per-route rather than with `app.use`, so it does NOT double-charge
 * the procedure() routes in this file, which enforce their own declared preset
 * (Codex-kgrdp.9).
 */
const hlsStreamingRateLimit = createMiddleware<HonoEnv>((c, next) =>
  rateLimit({
    preset: 'streaming',
    binding: c.env.RATE_LIMIT_STREAMING,
    subject: combineSubjects(hlsTokenSubject(), trustedIpSubject()),
  })(c, next)
);

type PlaylistService = ReturnType<typeof createContentAccessService>['service'];

/**
 * The shared tail of the eight HLS playlist proxies (content, course film, org
 * film and media preview, master and variant), once each has parsed and
 * verified its own token (kept explicit in each route, because that is where
 * they differ): a
 * per-request access service, the read, a 404 for a playlist missing from R2,
 * the playlist headers, and the DB cleanup after the response.
 *
 * The 404 is logged: a token verified for a stream whose playlist is gone is
 * a stream the minter approved and the visitor cannot play, and nothing else
 * would say so (the player shows its error; the CDN never reaches a worker).
 */
async function servePlaylist(
  c: Context<HonoEnv>,
  read: (service: PlaylistService) => Promise<string | null>
): Promise<Response> {
  const { service, cleanup } = createContentAccessService(c.env);
  try {
    const playlist = await read(service);
    if (playlist === null) {
      // The path only: the token rides in the query and is never logged.
      c.get('obs')?.warn('hls.playlist_missing', { path: c.req.path });
      return c.text('Playlist not found', 404);
    }
    return c.body(playlist, 200, HLS_PLAYLIST_HEADERS);
  } finally {
    c.executionCtx.waitUntil(cleanup());
  }
}

/** Why a film (or media preview) proxy answered 403. */
type FilmRefusal =
  | TokenRefusal
  | 'course-mismatch'
  | 'org-mismatch'
  | 'media-mismatch'
  | 'no-token'
  | 'bad-path'
  | 'bad-variant';

/**
 * Log why a film proxy refused (owner P10). The caller always gets the same
 * 403, so this line is the only place a broken link differs from an expired
 * one. Expiry is routine (a paused film, a tab left open), so it is debug.
 * Every other reason is a link no player builds from a minted token (forged or
 * tampered, a content token, another course's, a path or rung that does not
 * exist), so it warns. `film` names the proxies: a course sales film's, an
 * org intro film's (Codex-376dl), or a creator's media preview's
 * (Codex-a6ofh.1.5).
 */
function logRefusal(
  c: Context<HonoEnv>,
  film: 'course_film' | 'org_film' | 'media_preview',
  reason: FilmRefusal,
  ids:
    | { courseId?: string }
    | { organizationId?: string }
    | { mediaId?: string }
): void {
  const obs = c.get('obs');
  if (reason === 'expired') {
    obs?.debug(`${film}.token_expired`, ids);
    return;
  }
  obs?.warn(`${film}.token_refused`, { reason, ...ids });
}

/** {@link logRefusal} for the course film proxies. */
function logFilmRefusal(
  c: Context<HonoEnv>,
  reason: FilmRefusal,
  courseId?: string
): void {
  logRefusal(c, 'course_film', reason, { courseId });
}

/** {@link logRefusal} for the org film proxies. */
function logOrgFilmRefusal(
  c: Context<HonoEnv>,
  reason: FilmRefusal,
  organizationId?: string
): void {
  logRefusal(c, 'org_film', reason, { organizationId });
}

/** {@link logRefusal} for the media preview proxies. */
function logPreviewRefusal(
  c: Context<HonoEnv>,
  reason: FilmRefusal,
  mediaId?: string
): void {
  logRefusal(c, 'media_preview', reason, { mediaId });
}

/**
 * A film token's payload when it verifies AND was minted for the course in the
 * path, else `null` with the reason logged. The content token's domain never
 * verifies here: it is a `signature` refusal.
 */
async function verifiedFilmToken(
  c: Context<HonoEnv>,
  courseId: string,
  token: string
): Promise<FilmTokenPayload | null> {
  const check = await verifyFilmToken(token, c.env.WORKER_SHARED_SECRET);
  if (!check.ok) {
    logFilmRefusal(c, check.reason, courseId);
    return null;
  }
  if (check.payload.courseId !== courseId) {
    logFilmRefusal(c, 'course-mismatch', courseId);
    return null;
  }
  return check.payload;
}

/**
 * {@link verifiedFilmToken} for the org film proxies: an org film token that
 * verifies AND was minted for the org in the path. A course film token or a
 * content token is a `signature` refusal here: each signs its own domain.
 */
async function verifiedOrgFilmToken(
  c: Context<HonoEnv>,
  organizationId: string,
  token: string
): Promise<OrgFilmTokenPayload | null> {
  const check = await verifyOrgFilmToken(token, c.env.WORKER_SHARED_SECRET);
  if (!check.ok) {
    logOrgFilmRefusal(c, check.reason, organizationId);
    return null;
  }
  if (check.payload.organizationId !== organizationId) {
    logOrgFilmRefusal(c, 'org-mismatch', organizationId);
    return null;
  }
  return check.payload;
}

/**
 * A media preview token's payload when it verifies AND was minted for the
 * media in the path, else `null` with the reason logged. A content or film
 * token is a `signature` refusal here: each kind signs its own domain.
 */
async function verifiedPreviewToken(
  c: Context<HonoEnv>,
  mediaId: string,
  token: string
): Promise<MediaPreviewTokenPayload | null> {
  const check = await verifyMediaPreviewToken(
    token,
    c.env.WORKER_SHARED_SECRET
  );
  if (!check.ok) {
    logPreviewRefusal(c, check.reason, mediaId);
    return null;
  }
  if (check.payload.mediaId !== mediaId) {
    logPreviewRefusal(c, 'media-mismatch', mediaId);
    return null;
  }
  return check.payload;
}

/**
 * Presign segments for the token's remaining lifetime, bounded to a minimum
 * floor so a near-expiry refresh still yields usable segment URLs.
 */
function presignWindow(exp: number): number {
  return Math.max(exp - Math.floor(Date.now() / 1000), 60);
}

/**
 * GET /api/access/courses/:courseId/can-enter
 *
 * Entitlement gate for a course DASHBOARD / journey (SPEC §6.3). Returns whether
 * the authenticated user currently holds a LIVE course entitlement — a stored
 * grant OR a derived tier grant, never a stale `course_enrollments` row — so a
 * lapsed tier loses entry instantly (instant-revocation). Delegates to the
 * frozen `EntitlementResolver.canEnterCourse` on the access service.
 *
 * On a refusal it also names an open payment dispute that holds the user's
 * grant back (`disputeHold`, Codex-2hxff.60), so the course page shows the
 * dispute notice instead of Buy or Join.
 * @returns {CourseEntryResponse}
 */
app.get(
  '/courses/:courseId/can-enter',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min - dashboard/library gate reads
    },
    input: {
      params: canEnterCourseParamsSchema,
    },
    handler: async (ctx): Promise<CourseEntryResponse> =>
      ctx.services.access.getCourseEntry(
        ctx.user.id,
        ctx.input.params.courseId
      ),
  })
);

/**
 * GET /api/access/content/:contentId/can-view
 *
 * Entitlement check gating whether the user may open a piece of content
 * ANYWHERE (SPEC §6.3) — the boolean the signed-stream gate is built on.
 * `auth: 'optional'` so an anonymous visitor resolves as `userId = null` and the
 * resolver decides public / free access; an authenticated caller resolves with
 * their id. Delegates to the frozen `EntitlementResolver.canView`.
 * @returns {{ canView: boolean }}
 */
app.get(
  '/content/:contentId/can-view',
  procedure({
    policy: {
      auth: 'optional',
      rateLimit: 'api', // 100 req/min - public-facing gate read
    },
    input: {
      params: canViewParamsSchema,
    },
    handler: async (ctx): Promise<{ canView: boolean }> => {
      const canView = await ctx.services.access.canView(
        ctx.user?.id ?? null,
        ctx.input.params.contentId
      );
      return { canView };
    },
  })
);

/**
 * POST /api/access/content/can-view
 *
 * Which of these pieces (24 at most) the signed-in person may open, for a page
 * of cards that must not ask a price for them. The same answer as the route
 * above for each, counted once against their limit. Only about themselves, and
 * only those they may open are named: one that is not there looks the same as
 * one that is not theirs. A POST for its list; it writes nothing.
 * @returns {{ canView: string[] }}
 */
app.post(
  '/content/can-view',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api',
    },
    input: {
      body: canViewEachBodySchema,
    },
    handler: async (ctx): Promise<{ canView: string[] }> => ({
      canView: await ctx.services.access.listViewable(
        ctx.user.id,
        ctx.input.body.contentIds
      ),
    }),
  })
);

/**
 * GET /api/access/content/:id/stream
 *
 * Generate signed streaming URL for content.
 * Protected by authenticated user policy with streaming rate limiting (60 req/min)
 * to prevent abuse while allowing legitimate HLS segment refreshes.
 *
 * Access verification done at service layer:
 * - Content's organizationId is fetched from database
 * - Access is decided by `decideContentAccess` (price, tier, followers, team,
 *   course-only), as for every other content read
 * - Works from both org subdomains and root domain (revelations.studio)
 *
 * `?include=body` also returns the content's body once access is granted (a row
 * never released is granted to no one, Codex-nacky): the body source for an entitled
 * reader of a gated piece, whose public row carries none (Codex-039vo). Only
 * the detail pages send it.
 * @returns {StreamingUrlResponse}
 */
app.get(
  '/content/:id/stream',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'streaming', // 60 req/min - allows HLS segment refreshes
      // `private, no-store`, as the HLS playlist routes: this response carries
      // a per-user HLS token, and with `include=body` a gated piece's body, so
      // no copy of IT may outlive the request on any disk. That covers this
      // response only: the detail page that renders the body sends its own
      // header, `private, no-store` too when it carries a gated body
      // (`detailPageCacheHeaders`, Codex-hyz1c).
      cache: 'fresh',
    },
    input: {
      params: createIdParamsSchema(),
      query: streamingUrlQuerySchema,
    },
    handler: async (ctx): Promise<StreamingUrlResponse> => {
      const { params, query } = ctx.input;

      // Service fetches content's organizationId and verifies access
      const result = await ctx.services.access.getStreamingUrl(
        ctx.user.id,
        { contentId: params.id, expirySeconds: query?.expirySeconds },
        { includeBody: query?.include === 'body' }
      );

      // `body` is undefined unless asked for, granted, and released; JSON
      // drops it.
      return {
        streamingUrl: result.streamingUrl,
        waveformUrl: result.waveformUrl,
        expiresAt: result.expiresAt.toISOString(),
        contentType: result.contentType,
        readyVariants: result.readyVariants,
        body: result.body,
      };
    },
  })
);

/**
 * GET /api/access/content/:id/preview
 *
 * A free piece's 30-second preview, for anyone (Codex-4mxee.12.4, D2
 * decision 5): the Front's "Play a 30-second preview", pressed by someone
 * signed out. The clip is the one the transcoder already cuts; the answer is
 * its address on the public preview host, the host the catalogue's own
 * `hlsPreviewUrl` uses (`resolveR2PublicBases`).
 *
 * `auth: 'none'`, so nothing here depends on who asks. The gate is the piece,
 * re-checked on every call (`getFreePreview`): published, live, in a live org,
 * ready, with a preview, and plainly free. Otherwise `{ data: null }`, the
 * same for every reason, so a paid or gated piece's preview is never
 * answered here and the answer says nothing about why. Null data, not a 404,
 * as the film routes above answer "nothing here".
 *
 * `streaming` (60/min), chosen on purpose for an anonymous route: the
 * tightest preset any public play-address route uses (the two film minters
 * above), well below `api`'s 100, and the binding exists in this worker. A
 * press asks once; nothing polls it. `fresh` (`private, no-store`): the
 * answer must follow the piece's access at the moment of the press, never a
 * cached one from before it stopped being free.
 * @returns {FreePreviewResponse | null}
 */
app.get(
  '/content/:id/preview',
  procedure({
    policy: {
      auth: 'none',
      rateLimit: 'streaming', // 60 req/min - one answer per press
      cache: 'fresh',
    },
    input: { params: createIdParamsSchema() },
    handler: async (ctx): Promise<FreePreviewResponse | null> => {
      const preview = await ctx.services.access.getFreePreview(
        ctx.input.params.id
      );
      if (!preview) return null;
      const previewUrl = publicUrl(
        resolveR2PublicBases(ctx.env).mediaPreview,
        preview.previewKey
      );
      if (!previewUrl) {
        ctx.obs?.warn('r2_public_base.missing', { route: 'free-preview' });
        return null;
      }
      return {
        previewUrl,
        kind: preview.kind,
        durationSeconds:
          preview.durationSeconds === null
            ? null
            : Math.min(FREE_PREVIEW_SECONDS, preview.durationSeconds),
      };
    },
  })
);

/**
 * GET /api/access/content/withdrawn?slug=…&(orgId=…|creatorId=…)
 *
 * An item that was published once, is not now, and that this reader still
 * has access to (a buyer, a course owner, a subscriber until their next
 * renewal), by its detail URL's key (Codex-ov2ii). The detail pages ask for it
 * when the public lookup misses for a signed-in reader, so an item withdrawn
 * from sale opens for whoever still has it instead of "Content not found".
 *
 * Every other case is a 404, the same one whether or not the item exists.
 * `private, no-store`: the answer is per reader, and nothing caches it.
 * @returns `{ content, held }`, `content` the public list's wire item
 *   (`toPublicItem`), never the row: the same three media fields and four org
 *   fields (Codex-ve5eh, Codex-567de). Typed on the web as
 *   `WithdrawnContentItem`.
 */
app.get(
  '/content/withdrawn',
  procedure({
    policy: { auth: 'required', cache: 'fresh' },
    input: { query: withdrawnContentQuerySchema },
    handler: async (ctx) => {
      const { content, held } = await ctx.services.access.getWithdrawnContent(
        ctx.user.id,
        ctx.input.query
      );
      // The public list's item, built the same way, so the page draws the
      // thumbnail and preview it drew on the storefront.
      return {
        content: toPublicItem(content, resolveR2PublicBases(ctx.env), ctx.obs),
        held,
      };
    },
  })
);

/**
 * GET /api/access/content/:id/hls/master.m3u8?token=...
 *
 * Token-authenticated HLS MASTER playlist proxy (WP-14 / Codex-fc5oh.14).
 *
 * The short-lived HMAC token (minted by `getStreamingUrl`) IS the auth — no
 * session cookie, no CORS, no per-request DB access check. This route does NOT
 * use `procedure()` because it returns a RAW text body (the rewritten playlist)
 * with custom HLS headers, not the JSON envelope. It applies the same
 * `streaming` rate-limit preset as `/stream` so segment/manifest refreshes
 * stay bounded.
 *
 * The token payload carries `{ creatorId, mediaId, exp }`, so the R2 master
 * key is built without a DB round-trip. The service reads + rewrites the
 * playlist (all R2/rewrite logic stays in the service layer).
 *
 * On invalid/expired token → 403; on missing playlist object → 404.
 */
app.get('/content/:id/hls/master.m3u8', hlsStreamingRateLimit, async (c) => {
  const contentId = c.req.param('id');
  const queryResult = hlsProxyQuerySchema.safeParse({
    token: c.req.query('token'),
  });
  if (!queryResult.success) {
    return c.text('Missing streaming token', 403);
  }
  const { token } = queryResult.data;

  const payload = await verifyHlsToken(token, c.env.WORKER_SHARED_SECRET);
  if (!payload) {
    return c.text('Invalid or expired streaming token', 403);
  }

  return servePlaylist(c, (service) =>
    service.getHlsMasterPlaylist({
      contentId,
      creatorId: payload.creatorId,
      mediaId: payload.mediaId,
      token,
    })
  );
});

/**
 * GET /api/access/content/:id/hls/:variant/index.m3u8?token=...
 *
 * Token-authenticated HLS VARIANT playlist proxy (WP-14). Reads the variant
 * playlist from R2 and rewrites each relative `segment_NNN.ts` URI to an
 * absolute SigV4-presigned R2 URL — segments then load direct R2 → client.
 *
 * `:variant` is validated against the canonical HLS rung enum so the proxy can
 * never build an arbitrary R2 key. Token TTL drives the presigned-segment
 * expiry, deriving the remaining lifetime from the token's `exp`.
 *
 * On invalid/expired token or bad variant → 403; on missing playlist → 404.
 */
app.get(
  '/content/:id/hls/:variant/index.m3u8',
  hlsStreamingRateLimit,
  async (c) => {
    const paramsResult = hlsVariantParamsSchema.safeParse({
      id: c.req.param('id'),
      variant: c.req.param('variant'),
    });
    const queryResult = hlsProxyQuerySchema.safeParse({
      token: c.req.query('token'),
    });
    if (!paramsResult.success || !queryResult.success) {
      return c.text('Invalid request', 403);
    }
    const { variant } = paramsResult.data;
    const { token } = queryResult.data;

    const payload = await verifyHlsToken(token, c.env.WORKER_SHARED_SECRET);
    if (!payload) {
      return c.text('Invalid or expired streaming token', 403);
    }

    return servePlaylist(c, (service) =>
      service.getHlsVariantPlaylist({
        creatorId: payload.creatorId,
        mediaId: payload.mediaId,
        variant,
        expirySeconds: presignWindow(payload.exp),
      })
    );
  }
);

/**
 * GET /api/access/courses/:courseId/films/:film/stream?organizationId=...
 *
 * A course sales film's signed FULL stream, asked for by a visitor's press on
 * the public sales page (owner P10, "Full film unless it's paid"). `film` is
 * `intro`, `reel` or `guide`; the service reads the media from that slot of
 * the course, so a caller can never name a media item.
 *
 * `auth: 'none'`: the sales page is public, so nothing here may depend on who
 * asks. The gate is the film, re-checked on every call (`resolveCourseFilm`):
 * a published course of this org holds it, no content item that is anything
 * but plainly free uses it, it is ready, and its creator is still an active
 * member of the org. Otherwise `{ data: null }`, the
 * same for every reason, and the page plays the 30-second preview. Null data,
 * not a 404, because that is how the public journey reads answer "nothing
 * here" (`sell-preview`, `pages/by-slug`), and a worker 4xx thrown through a
 * remote function surfaces in production as a 500.
 *
 * `organizationId` arrives from the browser, so it is a CONSISTENCY filter,
 * not an authorisation input: it can only narrow, and the course→org join in
 * the service is the check. Naming another org gets the same null.
 *
 * `streaming` (60/min), the `/stream` route's preset: each call signs a token.
 * Through the web's server hop there is no client address, so the limiter
 * counts nothing there; the film proxies' token-keyed limiter bounds the
 * playback itself. Tracked in Codex-i0gv7. `fresh` (`private, no-store`): the
 * body is a credential.
 * @returns {CourseFilmStreamResponse | null}
 */
app.get(
  '/courses/:courseId/films/:film/stream',
  procedure({
    policy: {
      auth: 'none',
      rateLimit: 'streaming', // 60 req/min - one token per call
      cache: 'fresh',
    },
    input: {
      params: courseFilmParamsSchema,
      query: courseFilmQuerySchema,
    },
    handler: async (ctx): Promise<CourseFilmStreamResponse | null> =>
      ctx.services.access.getCourseFilmStream({
        organizationId: ctx.input.query.organizationId,
        courseId: ctx.input.params.courseId,
        film: ctx.input.params.film,
      }),
  })
);

/**
 * GET /api/access/courses/:courseId/films/hls/master.m3u8?token=...
 *
 * The FILM master playlist proxy: the content proxy above, keyed by course
 * instead of content, and opened only by a FILM token (`verifyFilmToken`).
 * A content token, minted after a paid access decision, is refused here, as a
 * film token is refused there, so neither route grants what the other's
 * decision did not. The token must name the course in the path too.
 *
 * On an invalid, expired or foreign token → 403; on a missing playlist → 404.
 */
app.get(
  '/courses/:courseId/films/hls/master.m3u8',
  hlsStreamingRateLimit,
  async (c) => {
    const paramsResult = courseParamsSchema.safeParse({
      courseId: c.req.param('courseId'),
    });
    const queryResult = hlsProxyQuerySchema.safeParse({
      token: c.req.query('token'),
    });
    if (!paramsResult.success) {
      logFilmRefusal(c, 'bad-path');
      return c.text('Invalid request', 403);
    }
    const { courseId } = paramsResult.data;
    if (!queryResult.success) {
      logFilmRefusal(c, 'no-token', courseId);
      return c.text('Invalid request', 403);
    }
    const { token } = queryResult.data;

    const payload = await verifiedFilmToken(c, courseId, token);
    if (!payload) {
      return c.text('Invalid or expired streaming token', 403);
    }

    return servePlaylist(c, (service) =>
      service.getFilmMasterPlaylist({
        courseId,
        creatorId: payload.creatorId,
        mediaId: payload.mediaId,
        token,
      })
    );
  }
);

/**
 * GET /api/access/courses/:courseId/films/hls/:variant/index.m3u8?token=...
 *
 * The FILM variant playlist proxy: the content variant proxy's work (segments
 * presigned for the token's remaining life), behind the film master's checks.
 */
app.get(
  '/courses/:courseId/films/hls/:variant/index.m3u8',
  hlsStreamingRateLimit,
  async (c) => {
    const paramsResult = courseFilmVariantParamsSchema.safeParse({
      courseId: c.req.param('courseId'),
      variant: c.req.param('variant'),
    });
    const queryResult = hlsProxyQuerySchema.safeParse({
      token: c.req.query('token'),
    });
    if (!paramsResult.success) {
      // A rung the transcoder never writes is told apart from a bad course
      // id: a player only ever follows the master's own variant lines.
      const badVariant = paramsResult.error.issues.some(
        (issue) => issue.path[0] === 'variant'
      );
      logFilmRefusal(c, badVariant ? 'bad-variant' : 'bad-path');
      return c.text('Invalid request', 403);
    }
    const { courseId, variant } = paramsResult.data;
    if (!queryResult.success) {
      logFilmRefusal(c, 'no-token', courseId);
      return c.text('Invalid request', 403);
    }
    const { token } = queryResult.data;

    const payload = await verifiedFilmToken(c, courseId, token);
    if (!payload) {
      return c.text('Invalid or expired streaming token', 403);
    }

    return servePlaylist(c, (service) =>
      service.getHlsVariantPlaylist({
        creatorId: payload.creatorId,
        mediaId: payload.mediaId,
        variant,
        expirySeconds: presignWindow(payload.exp),
      })
    );
  }
);

/**
 * GET /api/access/orgs/:organizationId/film/stream
 *
 * An org intro film's signed FULL stream (Codex-376dl), asked for by a
 * visitor's press on the org's landing page: the course film minter above,
 * for the film the org's branding holds. The service reads the media from
 * that slot, so a caller can name an org but never a media item.
 *
 * `auth: 'none'`, as the landing is public. The procedure org resolver runs
 * only for `requireOrg*` policies, so `:organizationId` here is a plain input.
 * The gate is the film, re-checked on every call (`resolveIntroFilm`): a live
 * org, a ready video, its creator still on the team, and no content that is
 * anything but plainly free using it. Otherwise `{ data: null }`, the same
 * for every reason, and the landing plays the 30-second preview.
 *
 * `streaming` and `fresh` for the reasons the course film route gives.
 * @returns {OrgFilmStreamResponse | null}
 */
app.get(
  '/orgs/:organizationId/film/stream',
  procedure({
    policy: {
      auth: 'none',
      rateLimit: 'streaming', // 60 req/min - one token per call
      cache: 'fresh',
    },
    input: { params: orgFilmParamsSchema },
    handler: async (ctx): Promise<OrgFilmStreamResponse | null> =>
      ctx.services.access.getOrgFilmStream({
        organizationId: ctx.input.params.organizationId,
      }),
  })
);

/**
 * GET /api/access/orgs/:organizationId/film/hls/master.m3u8?token=...
 *
 * The org film's master playlist proxy, opened only by an ORG film token
 * minted for the org in the path. A course film token or a content token is
 * refused here, as this one is refused on their routes.
 *
 * On an invalid, expired or foreign token → 403; on a missing playlist → 404.
 */
app.get(
  '/orgs/:organizationId/film/hls/master.m3u8',
  hlsStreamingRateLimit,
  async (c) => {
    const paramsResult = orgFilmParamsSchema.safeParse({
      organizationId: c.req.param('organizationId'),
    });
    const queryResult = hlsProxyQuerySchema.safeParse({
      token: c.req.query('token'),
    });
    if (!paramsResult.success) {
      logOrgFilmRefusal(c, 'bad-path');
      return c.text('Invalid request', 403);
    }
    const { organizationId } = paramsResult.data;
    if (!queryResult.success) {
      logOrgFilmRefusal(c, 'no-token', organizationId);
      return c.text('Invalid request', 403);
    }
    const { token } = queryResult.data;

    const payload = await verifiedOrgFilmToken(c, organizationId, token);
    if (!payload) {
      return c.text('Invalid or expired streaming token', 403);
    }

    return servePlaylist(c, (service) =>
      service.getOrgFilmMasterPlaylist({
        organizationId,
        creatorId: payload.creatorId,
        mediaId: payload.mediaId,
        token,
      })
    );
  }
);

/**
 * GET /api/access/orgs/:organizationId/film/hls/:variant/index.m3u8?token=...
 *
 * The org film's variant playlist proxy: segments presigned for the token's
 * remaining life, behind the org film master's checks.
 */
app.get(
  '/orgs/:organizationId/film/hls/:variant/index.m3u8',
  hlsStreamingRateLimit,
  async (c) => {
    const paramsResult = orgFilmVariantParamsSchema.safeParse({
      organizationId: c.req.param('organizationId'),
      variant: c.req.param('variant'),
    });
    const queryResult = hlsProxyQuerySchema.safeParse({
      token: c.req.query('token'),
    });
    if (!paramsResult.success) {
      const badVariant = paramsResult.error.issues.some(
        (issue) => issue.path[0] === 'variant'
      );
      logOrgFilmRefusal(c, badVariant ? 'bad-variant' : 'bad-path');
      return c.text('Invalid request', 403);
    }
    const { organizationId, variant } = paramsResult.data;
    if (!queryResult.success) {
      logOrgFilmRefusal(c, 'no-token', organizationId);
      return c.text('Invalid request', 403);
    }
    const { token } = queryResult.data;

    const payload = await verifiedOrgFilmToken(c, organizationId, token);
    if (!payload) {
      return c.text('Invalid or expired streaming token', 403);
    }

    return servePlaylist(c, (service) =>
      service.getHlsVariantPlaylist({
        creatorId: payload.creatorId,
        mediaId: payload.mediaId,
        variant,
        expirySeconds: presignWindow(payload.exp),
      })
    );
  }
);

/**
 * GET /api/access/media/:id/hls/master.m3u8?token=...
 *
 * A creator's media PREVIEW master playlist proxy (Codex-a6ofh.1.5), opened
 * only by a preview token minted for the media in the path, after the
 * creator-scoped read in `GET /api/media/:id/preview`. A content or film
 * token is refused here, as a preview token is on their routes.
 *
 * On an invalid, expired or foreign token → 403; on a missing playlist → 404.
 */
app.get('/media/:id/hls/master.m3u8', hlsStreamingRateLimit, async (c) => {
  const paramsResult = createIdParamsSchema().safeParse({
    id: c.req.param('id'),
  });
  const queryResult = hlsProxyQuerySchema.safeParse({
    token: c.req.query('token'),
  });
  if (!paramsResult.success) {
    logPreviewRefusal(c, 'bad-path');
    return c.text('Invalid request', 403);
  }
  const { id: mediaId } = paramsResult.data;
  if (!queryResult.success) {
    logPreviewRefusal(c, 'no-token', mediaId);
    return c.text('Invalid request', 403);
  }
  const { token } = queryResult.data;

  const payload = await verifiedPreviewToken(c, mediaId, token);
  if (!payload) {
    return c.text('Invalid or expired streaming token', 403);
  }

  return servePlaylist(c, (service) =>
    service.getMediaPreviewMasterPlaylist({
      creatorId: payload.creatorId,
      mediaId,
      token,
    })
  );
});

/**
 * GET /api/access/media/:id/hls/:variant/index.m3u8?token=...
 *
 * The media preview's variant playlist proxy: segments presigned for the
 * token's remaining life, behind the preview master's checks.
 */
app.get(
  '/media/:id/hls/:variant/index.m3u8',
  hlsStreamingRateLimit,
  async (c) => {
    const paramsResult = hlsVariantParamsSchema.safeParse({
      id: c.req.param('id'),
      variant: c.req.param('variant'),
    });
    const queryResult = hlsProxyQuerySchema.safeParse({
      token: c.req.query('token'),
    });
    if (!paramsResult.success) {
      const badVariant = paramsResult.error.issues.some(
        (issue) => issue.path[0] === 'variant'
      );
      logPreviewRefusal(c, badVariant ? 'bad-variant' : 'bad-path');
      return c.text('Invalid request', 403);
    }
    const { id: mediaId, variant } = paramsResult.data;
    if (!queryResult.success) {
      logPreviewRefusal(c, 'no-token', mediaId);
      return c.text('Invalid request', 403);
    }
    const { token } = queryResult.data;

    const payload = await verifiedPreviewToken(c, mediaId, token);
    if (!payload) {
      return c.text('Invalid or expired streaming token', 403);
    }

    return servePlaylist(c, (service) =>
      service.getHlsVariantPlaylist({
        creatorId: payload.creatorId,
        mediaId,
        variant,
        expirySeconds: presignWindow(payload.exp),
      })
    );
  }
);

/**
 * POST /api/access/content/:id/progress
 *
 * Save playback progress for video content.
 * Protected by authenticated user policy with standard API rate limiting (100 req/min).
 * Answers 200 with where the piece is now, and whether this save was kept: one
 * from before the piece was last started again is not.
 * @returns {UpdatePlaybackProgressResponse}
 */
app.post(
  '/content/:id/progress',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min - standard for API updates
    },
    input: {
      params: createIdParamsSchema(),
      body: savePlaybackProgressSchema.omit({ contentId: true }),
    },
    handler: async (ctx): Promise<UpdatePlaybackProgressResponse> => {
      const { params, body } = ctx.input;

      return ctx.services.access.savePlaybackProgress(ctx.user.id, {
        contentId: params.id,
        ...body,
      });
    },
  })
);

/**
 * POST /api/access/content/:id/progress/restart
 *
 * Start a piece again: the signed-in person's place goes to 0 on every
 * device, and no save from before it is kept. A finished piece stays
 * finished. Only their own row: the service scopes by `ctx.user.id`. 200 also
 * for a piece never begun, with nothing written. Bumps their library version
 * when a place moved, so another device's stores take it in.
 * @returns {{ restarts: number }}
 */
app.post(
  '/content/:id/progress/restart',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api',
    },
    input: {
      params: createIdParamsSchema(),
    },
    handler: async (ctx): Promise<{ restarts: number }> => {
      const { restarts } = await writeThenBumpLibrary(
        libraryBumpOf(ctx),
        () =>
          ctx.services.access.restartPlayback(ctx.user.id, ctx.input.params.id),
        (restarted) => restarted.written
      );
      return { restarts };
    },
  })
);

/**
 * POST /api/access/content/:id/progress/dismiss
 *
 * Remove a piece from the signed-in person's Continue, on every device, until
 * their next progress save for it (Codex-4mxee.3.3, D1 decision 3). Only their
 * own row: the service scopes by `ctx.user.id`. 404 when they have no progress
 * on it. Bumps their library version so another device's library store, whose
 * Continue reads the row's `dismissedAt`, refetches.
 */
app.post(
  '/content/:id/progress/dismiss',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api',
    },
    input: {
      params: createIdParamsSchema(),
    },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      await writeThenBumpLibrary(libraryBumpOf(ctx), () =>
        ctx.services.access.dismissFromContinue(
          ctx.user.id,
          ctx.input.params.id
        )
      );
      return null;
    },
  })
);

/**
 * POST /api/access/content/:id/progress/restore
 *
 * Undo "Remove from Continue" (Codex-4mxee.10.6; prototype H's Undo): the
 * piece is back in the signed-in person's Continue on every device, in its
 * own place (its last play's time is kept). Only their own row: the service
 * scopes by `ctx.user.id`. 404 when they have no progress on it. Bumps their
 * library version, as the removal does.
 */
app.post(
  '/content/:id/progress/restore',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api',
    },
    input: {
      params: createIdParamsSchema(),
    },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      await writeThenBumpLibrary(libraryBumpOf(ctx), () =>
        ctx.services.access.restoreToContinue(ctx.user.id, ctx.input.params.id)
      );
      return null;
    },
  })
);

/**
 * POST /api/access/content/:id/progress/unfinish
 *
 * Undo "Mark as finished" (Codex-4mxee.10.6): the signed-in person's row back
 * as the card showed it, its position, unfinished, at its own time, so the
 * piece returns to its place in Continue. Only their own, finished row, and
 * only back in time; 409 when there is nothing finished to undo. Bumps their
 * library version.
 */
app.post(
  '/content/:id/progress/unfinish',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api',
    },
    input: {
      params: createIdParamsSchema(),
      body: unfinishPlaybackSchema.omit({ contentId: true }),
    },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      await writeThenBumpLibrary(libraryBumpOf(ctx), () =>
        ctx.services.access.unfinishPlayback(ctx.user.id, {
          contentId: ctx.input.params.id,
          ...ctx.input.body,
        })
      );
      return null;
    },
  })
);

/**
 * GET /api/access/content/:id/progress
 *
 * Get playback progress for video content.
 * Protected by authenticated user policy with standard API rate limiting (100 req/min).
 * @returns {PlaybackProgressResponse}
 */
app.get(
  '/content/:id/progress',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min - standard for API reads
    },
    input: {
      params: createIdParamsSchema(),
    },
    handler: async (ctx): Promise<PlaybackProgressResponse> => {
      const { params } = ctx.input;

      const progress = await ctx.services.access.getPlaybackProgress(
        ctx.user.id,
        {
          contentId: params.id,
        }
      );

      if (!progress) {
        return { progress: null };
      }

      return {
        progress: {
          ...progress,
          updatedAt: progress.updatedAt.toISOString(),
        },
      };
    },
  })
);

/**
 * GET /api/access/user/library
 *
 * List user's purchased content with playback progress.
 * Protected by authenticated user policy with standard API rate limiting (100 req/min).
 * Complex database queries (purchases + content + media + playback) with pagination.
 * @returns {UserLibraryResponse}
 */
app.get(
  '/user/library',
  procedure({
    policy: {
      auth: 'required',
      rateLimit: 'api', // 100 req/min - prevents pagination abuse
    },
    input: {
      query: listUserLibrarySchema,
    },
    handler: async (ctx) => {
      const result = await ctx.services.access.listUserLibrary(
        ctx.user.id,
        ctx.input.query
      );
      return new PaginatedResult(result.items, result.pagination);
    },
  })
);

// ── Saved, with the account (Codex-4mxee.3.2, D1 decision 3) ────────────
// The signed-in person's own rows only: the service scopes by `ctx.user.id`.
// A save or a removal that changed something bumps their library version, so
// another device's Saved store refetches.

/**
 * PUT /api/access/user/saved/:id
 *
 * Save a piece. 204; saving one already saved changes nothing. A piece the
 * person may not see (a draft, deleted, in a deleted org, or no such id) is
 * the same 404, so a save reveals nothing.
 */
app.put(
  '/user/saved/:id',
  procedure({
    policy: { auth: 'required', rateLimit: 'api' },
    input: { params: createIdParamsSchema() },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      // Unchanged when it was already so: no bump.
      await writeThenBumpLibrary(
        libraryBumpOf(ctx),
        () => ctx.services.access.saveItem(ctx.user.id, ctx.input.params.id),
        (changed) => changed
      );
      return null;
    },
  })
);

/**
 * DELETE /api/access/user/saved/:id
 *
 * Remove a piece from Saved (soft delete). 204, also when it was not saved.
 */
app.delete(
  '/user/saved/:id',
  procedure({
    policy: { auth: 'required', rateLimit: 'api' },
    input: { params: createIdParamsSchema() },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      // Unchanged when it was already so: no bump.
      await writeThenBumpLibrary(
        libraryBumpOf(ctx),
        () => ctx.services.access.unsaveItem(ctx.user.id, ctx.input.params.id),
        (changed) => changed
      );
      return null;
    },
  })
);

/**
 * GET /api/access/user/saved
 *
 * The person's Saved, newest first: only pieces they may still see (one
 * unpublished, deleted or in a deleted org since is left out, and saved
 * again if it comes back). `?organizationId=` keeps one org's pieces.
 */
app.get(
  '/user/saved',
  procedure({
    policy: { auth: 'required', rateLimit: 'api' },
    input: { query: listSavedItemsSchema },
    handler: async (ctx) => {
      const result = await ctx.services.access.listSavedItems(
        ctx.user.id,
        ctx.input.query
      );
      return new PaginatedResult(result.items, result.pagination);
    },
  })
);

export default app;
