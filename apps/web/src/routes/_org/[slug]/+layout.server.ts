/**
 * Organization layout server load
 * Resolves org from slug and injects branding.
 *
 * Calls the public org info endpoint directly (no auth required) so
 * org pages work across subdomains where session cookies don't propagate.
 * Falls back to the authenticated endpoint ONLY when that call failed — never
 * when it definitively answered "no such org" (see resolveOrgOrThrow).
 */

import type { Cookies } from '@sveltejs/kit';
import { error } from '@sveltejs/kit';
import { dev } from '$app/environment';
import {
  parseSidebarFold,
  SIDEBAR_FOLD_COOKIE,
} from '$lib/components/layout/SidebarRail/sidebar-fold';
import {
  type SidebarPortal,
  toSidebarPortals,
} from '$lib/components/layout/SidebarRail/sidebar-lists';
import type { EnrolledCourseSummary } from '$lib/journeys/types';
import { lookOf } from '$lib/look/look';
import { logger } from '$lib/observability';
import { ALL_PARTS, type SetPart } from '$lib/org-copy/parts';
import {
  drawnForAnyoneSignedIn,
  drawnOnceInside,
  partsDrawnAt,
} from '$lib/org-copy/places';
import {
  lastKindOf,
  type OrgActivity,
  type SomeSets,
} from '$lib/org-copy/sets';
import type { createServerApi } from '$lib/server/api';
import { ApiError } from '$lib/server/errors';
import { markNotKept } from '$lib/server/front-copy';
import {
  absorbKnownMissingSlug,
  rememberMissingSlug,
  resetMissingOrgSlugs,
} from '$lib/server/missing-org-slugs';
import { readOrgAppIcon } from '$lib/server/org-app-icon';
import {
  readOrgSets,
  readOrgVersions,
  readStanding,
  type SetsContext,
} from '$lib/server/org-sets';
import { requestApi } from '$lib/server/request-reads';
import { readViewerInside } from '$lib/server/viewer-inside';
import type { SubscriptionTier } from '$lib/types';
import type { LayoutServerLoad } from './$types';

// The negative cache for slugs that do not resolve lives in
// `$lib/server/missing-org-slugs` (moved for Codex-4mxee.10.8, so a place that
// reads its org without `parent()` consults it too). Its reasoning is there.

/**
 * Test seam — clears the negative cache between cases.
 *
 * The `_` prefix is not decoration: SvelteKit's `validate_layout_server_exports`
 * rejects any export from a `+layout.server.ts` that isn't `load` / `prerender`
 * / `ssr` / `csr` / `trailingSlash` / `config`, and skips keys beginning with
 * `_`. That is the sanctioned escape hatch for a non-route export.
 */
export function _resetMissingOrgSlugCache(): void {
  resetMissingOrgSlugs();
}

export const load: LayoutServerLoad = async ({
  params,
  locals,
  platform,
  cookies,
  depends,
  route,
  untrack,
  fetch,
}) => {
  // Enable invalidate('cache:org-versions') on the client.
  // Separate from platform 'cache:versions' to prevent cross-subdomain invalidation.
  depends('cache:org-versions');
  // Who you are here decides the frame and its sets (`inside`), as it does the
  // page under it (`org-place`): a follow, or a sign-in in another tab, re-runs
  // both. The page alone drew For you with no sets: a blank page.
  depends('app:auth');
  const { slug } = params;

  // Cheapest possible answer first: a slug this isolate already resolved as a
  // definitive 404 never reaches the network again inside the TTL window.
  if (absorbKnownMissingSlug(slug)) {
    error(404, `Organization "${slug}" not found`);
  }

  const layoutTimer = logger.startTimer('org-layout', { threshold: 3000 });
  // This request's viewer facts are read once and shared with the place
  // beside it (`$lib/server/request-reads`, Codex-4mxee.10.8).
  const api = requestApi({ platform, cookies, locals });
  // The studio draws none of the org's sets, and only a local-first place
  // waits for them. Untracked: the route must not make this load re-run on
  // every move (Kit re-runs a load that read it).
  const studio = untrack(() => route.id?.includes('/studio') ?? false);
  const drawn = untrack(() => partsDrawnAt(route.id));
  const forSignedIn = untrack(() => drawnForAnyoneSignedIn(route.id));
  const onceInside = untrack(() => drawnOnceInside(route.id));

  /**
   * Why control reached the bottom of this load, if it does.
   *
   * The bottom used to be a single `error(404)` serving two unrelated
   * situations: an endpoint RAN and said the row does not exist, and no
   * endpoint answered at all. They are not the same claim, and conflating
   * them cost a real diagnosis — five studio E2E failures on main showed a
   * rendered "Organization not found" page for orgs the test fixture had
   * just verified as present (`db=1 orgApi=200`), and nothing in the page or
   * on the wire could say which branch produced it (Codex-4p2l7).
   *
   * DEFAULTS TO `unavailable`, deliberately, because the two mistakes are not
   * equally cheap. Answering 404 while the directory is down tells a crawler
   * to delist a real org and tells its owner it does not exist; answering 503
   * for a slug nobody owns costs one retry from a scanner. Only an endpoint
   * that actually replied may downgrade this to `not-found`.
   *
   * Note the wildcard-scan path is untouched: a truly missing slug is
   * answered by the public endpoint with 404 + NOT_FOUND and returns above,
   * remembered, long before it reaches here.
   */
  let bottom: 'not-found' | 'unavailable' = 'unavailable';

  // Try public endpoint first (works across subdomains without cookies)
  try {
    const publicTimer = logger.startTimer('org-layout:public-info', {
      threshold: 1000,
    });
    const org = await api.org.getPublicInfo(slug);
    publicTimer.end({ slug });

    if (org && typeof org === 'object' && 'id' in org) {
      layoutTimer.end({ slug, path: 'public' });
      // A part of the org the worker could not read (its brand, its film's
      // host) fell back to empty: no copy of this page is kept
      // (Codex-4mxee.13.1).
      if (org.partial) markNotKept(locals, 'org');

      // Stream version keys for client-side staleness detection (non-blocking).
      // Versions don't affect first paint — only used by $effect after hydration.
      const versions = readOrgVersions(platform, org, locals.user?.id);

      // Fetch tiers for "Included" badges (public, KV-cached ~10ms).
      // User subscription data is loaded client-side via subscriptionCollection.
      const tiers = loadOrgTiers(api, org.id, locals);
      const frame = await loadFrame(api, org, locals.user, cookies, {
        studio,
        drawn,
        forSignedIn,
        onceInside,
        stages: lookOf(org) === 'drawn',
        context: setsContext(org, platform, fetch),
      });

      return {
        org,
        enableSubscriptions: org.enableSubscriptions ?? true,
        user: locals.user,
        versions,
        subscriptionContext: tiers
          .then((t) => ({ tiers: t }))
          .catch(() => ({ tiers: [] as SubscriptionTier[] })),
        ...frame,
      };
    }
  } catch (err) {
    /*
      Separate "there is no such org" from "the call did not complete".

      Both endpoints resolve the slug through the SAME auth-independent query —
      `OrganizationService.getBySlug`, a single `slug = ? AND deleted_at IS
      NULL` lookup with no membership, visibility or role predicate (see
      packages/organization/src/services/organization-service.ts). So a 404
      from the public endpoint is not "you may not see this org", it is "the row
      does not exist", and the authenticated endpoint is guaranteed to return
      the same 404 one Neon query later. Running it doubled the cost of every
      miss and bought nothing.

      The fallback is preserved for the case it was actually written for: the
      public endpoint FAILING. `/public/:slug/info` does strictly more work than
      `/slug/:slug` — branding + feature settings + a KV round trip — so it can
      500, time out (ApiError 408 from the 10s abort in $lib/server/api), or hit
      the API rate limit while the leaner authenticated route still answers.
      Every non-404 status, and every non-ApiError throw (a network failure
      carries no status), still falls through to it. So an org that legitimately
      needs the authenticated path — a signed-in visitor whose public read broke
      — is unaffected; only the provably-pointless retry is gone.

      The status alone is not enough: a 404 must ALSO carry the worker's
      `NOT_FOUND` error code. A 404 with no parseable envelope is a ROUTE that
      isn't there — a deploy skew where `/public/:slug/info` is missing but
      `/slug/:slug` is not, or an edge 404 that never reached the worker (Hono's
      default 404 is plain text, so `code` comes back undefined). Treating that
      as "the org does not exist" would 404 every real org for the TTL. The
      ambiguous case therefore falls through to the fallback, which is the
      fail-safe direction: at worst we pay the old double cost.
    */
    const status = err instanceof ApiError ? err.status : undefined;
    const code = err instanceof ApiError ? err.code : undefined;

    if (status === 404 && code === 'NOT_FOUND') {
      rememberMissingSlug(slug);
      layoutTimer.end({ slug, path: 'not-found' });
      // `info`, not `error`: a request for a subdomain nobody owns is a normal
      // outcome of an open-ended wildcard route, not a platform fault.
      logger.info('Org layout: slug does not resolve to an organization', {
        slug,
      });
      error(404, `Organization "${slug}" not found`);
    }

    // Public endpoint failed — try authenticated fallback
    logger.warn('Org layout public endpoint failed, trying auth fallback', {
      slug,
      status,
      code,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // Fall back to authenticated endpoint (direct API, no query() wrapper)
  try {
    const authTimer = logger.startTimer('org-layout:auth-fallback', {
      threshold: 2000,
    });
    const org = await api.org.getBySlug(slug);
    authTimer.end({ slug });

    if (org) {
      layoutTimer.end({ slug, path: 'auth-fallback' });
      // The fallback's org has none of the public read's brand and settings:
      // no copy of this page is kept (Codex-4mxee.13.1).
      markNotKept(locals, 'org');

      const versions = readOrgVersions(platform, org, locals.user?.id);

      // Fetch tiers for "Included" badges (public, KV-cached ~10ms).
      // User subscription data is loaded client-side via subscriptionCollection.
      const tiers = loadOrgTiers(api, org.id, locals);
      const frame = await loadFrame(api, org, locals.user, cookies, {
        studio,
        drawn,
        forSignedIn,
        onceInside,
        stages: lookOf(org) === 'drawn',
        context: setsContext(org, platform, fetch),
      });

      return {
        ...frame,
        org: {
          id: org.id,
          slug: org.slug,
          name: org.name,
          description: org.description,
          logoUrl: org.logoUrl,
          brandColors: org.brandColors,
          brandFonts: org.brandFonts,
          brandRadius: org.brandRadius,
          brandDensity: org.brandDensity,
          brandFineTune: org.brandFineTune,
          // No intro film on this fallback: it is drawn only from the public
          // info, which reads it by its minter's own check (Codex-376dl).
          introFilm: null,
          // Auth fallback doesn't carry feature flags — fall back to the
          // same default the public endpoint uses so consumers reading
          // `data.org.enableSubscriptions` don't see `undefined` and
          // silently render the wrong UI.
          enableSubscriptions: true,
        },
        // Auth fallback doesn't include feature flags — default to true
        enableSubscriptions: true,
        user: locals.user,
        versions,
        subscriptionContext: tiers
          .then((t) => ({ tiers: t }))
          .catch(() => ({ tiers: [] as SubscriptionTier[] })),
      };
    }

    // The fallback RAN and returned nothing. That is an answer, not a
    // failure — the resolver is a plain `slug = ? AND deleted_at IS NULL`
    // lookup, so an empty result means the row is not there.
    bottom = 'not-found';
  } catch (err) {
    // Both endpoints failed — distinguish 404 from other errors
    const status = err instanceof ApiError ? err.status : 500;
    const code = err instanceof ApiError ? err.code : undefined;
    // A definitive not-found here is definitive for the same reason as above
    // (same resolver), so it is worth remembering even though this path is
    // narrow: it needs an authenticated caller, since an anonymous one gets a
    // 401 from `/slug/:slug`.
    if (status === 404 && code === 'NOT_FOUND') {
      rememberMissingSlug(slug);
      bottom = 'not-found';
    }
    logger.error('Org layout: both endpoints failed', {
      slug,
      status,
      code,
      signal:
        bottom === 'not-found'
          ? 'org_resolve_not_found'
          : 'org_resolve_unavailable',
      error: err instanceof Error ? err.message : String(err),
    });
  }

  if (bottom === 'not-found') {
    layoutTimer.end({ slug, path: 'not-found' });
    error(404, `Organization "${slug}" not found`);
  }

  // NOTHING ANSWERED. The status is the honest one, and the WORDING is the
  // load-bearing part: a load-thrown error on a client-rendered subtree comes
  // back as HTTP 200 with the payload embedded (see apps/web/e2e/helpers/
  // journeys.ts "TRAP 3"), so the status alone is invisible to a Playwright
  // trace. The rendered sentence is what an `error-context.md` page snapshot
  // captures, and it is now impossible to mistake this for "no such org".
  layoutTimer.end({ slug, path: 'unavailable' });
  error(
    503,
    `Organization "${slug}" could not be loaded right now. This is a temporary problem on our side — please try again in a moment.`
  );
};

/**
 * The app's frame (Org Home epic 4, Codex-4mxee.4.2): whether this person is
 * inside (they get the sidebar, the action bar and the dock's places; see
 * `$lib/server/viewer-inside`), the sidebar's remembered fold (a cookie, so
 * the first HTML has the page column's width right), and the portals the
 * sidebar lists. The gate is AWAITED: it sets the page's structure. The
 * portals are STREAMED (secondary, under the sidebar's own skeleton) and read
 * only for someone inside.
 *
 * THE SETS RIDE ALONG (Codex-4mxee.10.9): for someone inside, the org's
 * catalogue and their standing here (`$lib/server/org-sets`), so the browser
 * keeps them: every move to a local-first place after it is drawn from that
 * copy and asks nothing. Only the PARTS a place draws are AWAITED
 * (`$lib/org-copy/places`), read beside the gate (the standing shares the
 * gate's own reads of who you are, `request-reads`), so its first page is
 * drawn complete. Every other part is STREAMED (`setsLater`,
 * Codex-4mxee.10.10): awaited, they held the first answer back on reads the
 * place does not draw (whole sets cost Your library 62% and Watch 10% on
 * their first answer, the lead's step 2, 2026-12-17). A visitor gets none (their pages are
 * unchanged); the studio draws none. And the kind Browse opens (the last-kind
 * cookie), so Browse goes straight to its place.
 */
async function loadFrame(
  api: ReturnType<typeof createServerApi>,
  org: { id: string; slug: string },
  user: App.Locals['user'],
  cookies: Cookies,
  place: {
    studio: boolean;
    drawn: readonly SetPart[];
    /** The place is for anyone signed in: its own sets are read for them too. */
    forSignedIn: boolean;
    /** Its sets wait for the gate: the address is the Front's for anyone else. */
    onceInside: boolean;
    /** The org's look draws a ring for each stage of the panel's portals. */
    stages: boolean;
    context: SetsContext;
  }
): Promise<{
  inside: boolean;
  sidebarFold: ReturnType<typeof parseSidebarFold>;
  /** Null when they could not be read, which is never none. */
  yourPortals: Promise<SidebarPortal[] | null>;
  sets: SomeSets | null;
  setsLater: Promise<SomeSets | null> | null;
  /**
   * Your standing by itself, on a page a look draws that waits for no set
   * (Explore): its cards are worded by it, and in `setsLater` it comes after
   * the slowest of the thirteen. The same reads, asked once in a request.
   */
  standingLater: ReturnType<typeof readStanding> | null;
  lastKind: string | null;
}> {
  const readSets = !!user && !place.studio;
  // The parts this place draws its first page from are awaited, read beside
  // the gate (the standing shares the gate's reads of who you are). Every
  // other part is streamed once the gate has said you are inside: the
  // browser still keeps it for the next move, and the first answer waits on
  // none of it.
  const drawn = readSets ? place.drawn : [];
  const early =
    drawn.length > 0 && !place.onceInside
      ? readOrgSets(api, org, drawn, place.context)
      : null;
  const inside = await readViewerInside(api, org.id, user);
  const awaited =
    early ??
    (inside && drawn.length > 0
      ? readOrgSets(api, org, drawn, place.context)
      : null);
  const rest = ALL_PARTS.filter((name) => !drawn.includes(name));
  // The rest is read once the parts drawn here are in. Started beside them,
  // its dozen reads queued the first answer's own behind them on the same
  // workers (Watch +16%, Your library +30% against the base, fair-2.json,
  // 2026-12-17); after them, it costs the first answer nothing.
  const later =
    readSets && inside && rest.length > 0
      ? (awaited ?? Promise.resolve(null))
          .catch(() => null)
          .then(() => readOrgSets(api, org, rest, place.context))
          .catch(() => null)
      : null;
  const sets = (inside || place.forSignedIn) && awaited ? await awaited : null;
  // The sidebar's portals are your activity's: read once, by it, awaited or
  // streamed (its own read otherwise, as before).
  const activity = <K extends keyof OrgActivity>(part: K) =>
    (sets?.activity?.[part] ? Promise.resolve(sets) : later)?.then(
      (read) => read?.activity?.[part]
    );
  const courses = activity('courses');
  const paths = place.stages ? activity('yours') : undefined;
  return {
    inside,
    sets,
    setsLater: later,
    standingLater:
      later && place.stages && drawn.length === 0
        ? readStanding(api, org.id)
        : null,
    lastKind: lastKindOf((name) => cookies.get(name)) ?? null,
    sidebarFold: parseSidebarFold(cookies.get(SIDEBAR_FOLD_COOKIE)),
    yourPortals: inside
      ? (courses
          ? courses.then((read) => {
              if (!read?.ok) throw new Error('your portals were not read');
              return read.value;
            })
          : api.access.listEnrolledCourses(org.id)
        )
          .then(async (rows: EnrolledCourseSummary[]) => {
            const read = await paths;
            return toSidebarPortals(rows, read?.ok ? read.value : []);
          })
          .catch(() => null)
      : Promise.resolve([] as SidebarPortal[]),
  };
}

/**
 * What a read of the sets needs from this request: its time (where "since"
 * starts on a first visit), and the app icon check (You's install row), which
 * reads the logo through the request's own platform.
 */
function setsContext(
  org: { logoUrl?: string | null } & NonNullable<Parameters<typeof lookOf>[0]>,
  platform: App.Platform | undefined,
  fetch: typeof globalThis.fetch
): SetsContext {
  return {
    now: new Date(),
    appIcon: async () =>
      (await readOrgAppIcon(org.logoUrl ?? null, {
        platform,
        fetch,
        local: dev,
      })) !== null,
    namesStages: async () => lookOf(org) === 'drawn',
  };
}

/**
 * Load org tiers for badge display.
 *
 * Tiers are public and KV-cached (~10ms). User subscription data
 * is now loaded client-side via subscriptionCollection (localStorage-backed),
 * removing the ~567ms server-side subscription.getCurrent() call.
 */
async function loadOrgTiers(
  api: ReturnType<typeof createServerApi>,
  orgId: string,
  locals: App.Locals
): Promise<SubscriptionTier[]> {
  return api.tiers.list(orgId).catch(() => {
    // Drawn with no plans: no copy of this page is kept (Codex-4mxee.13.1).
    markNotKept(locals, 'tiers');
    return [] as SubscriptionTier[];
  });
}
