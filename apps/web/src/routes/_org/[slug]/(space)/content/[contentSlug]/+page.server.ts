/**
 * Content detail page - server load + checkout action
 *
 * Fetches content by slug, checks user access, and optionally
 * loads streaming URL and playback progress.
 *
 * Form actions:
 * - purchase: Creates a Stripe checkout session and returns the redirect URL
 */
import { publicContentSlugSchema } from '@codex/validation';
import { error } from '@sveltejs/kit';
import { hasStoredText, renderContentBody } from '$lib/editor/render';
import { CACHE_HEADERS } from '$lib/server/cache';
import {
  ACCESS_CHECK_FAILED_RESULT,
  detailPageCacheHeaders,
  EMPTY_SUB_CONTEXT,
  handlePurchaseAction,
  isPublicContent,
  loadAccessAndProgress,
  loadAccessWithBody,
  loadRelatedContent,
  loadSubscriptionContext,
  loadWithdrawnDetail,
  logAccessCheckFault,
  subscriptionContextFault,
  withoutRawBody,
} from '$lib/server/content-detail';
import { readAccess, readTopics } from '$lib/server/kind-view';
import { readPlaceOrg } from '$lib/server/org-place';
import { loadPieceMaker, pieceTopic } from '$lib/server/piece';
import { logReadFailure } from '$lib/server/read-failure';
import { requestApi } from '$lib/server/request-reads';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({
  params,
  parent,
  locals,
  setHeaders,
  platform,
  cookies,
  depends,
  isDataRequest,
}) => {
  depends('app:auth');
  // The org (part 10.11, the lead's call on the 10.11 finding, 2026-12-18):
  // - on a move (a data request), from this request's own read, never
  //   `parent()`: there `parent()` re-ran the whole org layout (its inside
  //   check and every part of the org's sets, streamed and thrown away). An
  //   unknown org still goes through `parent()` and its 404 (`readPlaceOrg`);
  // - on a first page, `parent()`: the org layout runs beside this load
  //   anyway, so it costs nothing, and this page's reads wait for the frame's
  //   inside check as they always did. Started beside it, they cost a signed-in
  //   first answer 59% (658 -> 1046 ms as a follower, median of 5 against the
  //   build; signed out unchanged), the same queueing on the same workers
  //   part 10.10 found for the frame's streamed sets.
  const { org } = isDataRequest
    ? await readPlaceOrg({ params, locals, platform, cookies, depends, parent })
    : await parent();
  // What `parent()` re-ran this load for, depended on directly. The org
  // layout re-runs on `cache:org-versions` alone, when the org's plans, its
  // info or its portals move (its version check, `+layout.svelte`): this page
  // gates and words a members' piece by the plans (the subscription context,
  // `$lib/utils/subscription-context.svelte` counts on this re-run) and lists
  // the portals the piece is in. The viewer's access follows `app:auth`
  // (above), the root layout's own. Content changes never re-ran it: the
  // check refreshes the browser's collections for them, not a load.
  depends('cache:org-versions');
  // Bought, or a plan changed, in another tab: the same check re-reads it.
  depends('cache:standing');
  const { contentSlug } = params;

  // This page renders auth-aware HTML — the org layout injects `user`, and the
  // CTA switches on isAuthenticated — so the SAME URL yields different markup
  // per auth state. Shared caches (Cloudflare edge, miniflare in CI) key by
  // URL, NOT by Cookie, so any `public` response cached for an anonymous
  // visitor is served to signed-in users too — the "You need to sign in" bug
  // for owners. PRIVATE keeps every auth-varying page out of shared caches. The
  // DB stays shielded: the public content list (incl. this slug lookup) is
  // KV-cached in content-api, so PRIVATE costs an SSR render, not a query.
  // See docs/caching-strategy.md §HTTP/CDN caching. A response carrying a
  // gated body is stored nowhere at all (`detailPageCacheHeaders`).
  const successCacheHeaders = CACHE_HEADERS.PRIVATE;

  // Fetch content via public endpoint with org.id + slug — 1 API call.
  // The old getContentBySlug() made 2 sequential HTTP calls:
  //   1. api.org.getBySlug(orgSlug) — redundant (org already resolved by layout)
  //   2. api.content.list({ organizationId, slug })
  // Now: single public call, no auth needed, CDN-cacheable.
  //
  // No result is a 404. A failed request is not: it propagates as a 500, as
  // the creator detail page's does. A `.catch(() => null)` here used to turn
  // every content-api outage into "Content not found". A slug the public list
  // refuses (too long, or with a NUL, which Postgres refuses in text) names
  // nothing, so it is a 404 before any call: the rule is the API's own.
  if (!publicContentSlugSchema.safeParse(contentSlug).success) {
    error(404, 'Content not found');
  }
  // Through the server API, NOT the `getPublicContent` remote query: SvelteKit
  // serialises every remote query's SSR result into the page for hydration
  // (`__sveltekit_*.data`), so the remote form shipped this row, body and all,
  // whatever the load returned. Measured live: the row's contentBodyJson sat
  // in that cache while the returned `content` had it nulled.
  // The request's own api (`request-reads`, Codex-4mxee.10.18 step 10): the
  // viewer reads below (`readAccess`) and the org's topics are the org
  // layout's, read once, not a second time beside it.
  const api = requestApi({ platform, cookies, locals });
  // The org's topics, to name the piece's in its meta line (Codex-4mxee.9.2,
  // H: "in Ritual"). Started beside the content read, not after it: the
  // read is KV-cached and never rejects, so awaiting it below adds no wait
  // in the usual case, and the line draws in the first paint with no shift.
  const topicsPromise = readTopics(api, org.id);
  const contentParams = new URLSearchParams();
  contentParams.set('orgId', org.id);
  contentParams.set('slug', contentSlug);
  contentParams.set('limit', '1');
  const contentResult = await api.content.getPublicContent(contentParams);
  const publicRow = contentResult.items[0];

  // Not on the storefront. For a signed-in reader it may be an item withdrawn
  // from sale that they still have: bought, in their course, or in their
  // subscription until it renews (Codex-ov2ii). Everyone else, with access or
  // not, gets the same 404 as before.
  const withdrawn =
    publicRow || !locals.user
      ? null
      : await loadWithdrawnDetail(
          { orgId: org.id, slug: contentSlug },
          platform,
          cookies
        );
  const content = publicRow ?? withdrawn?.content;
  if (!content) {
    error(404, 'Content not found');
  }

  // What the browser receives: the row without its raw body. The body is
  // rendered below into contentBodyHtml, only once access allows it: from
  // `content` when the piece is public, from the access check's body when it
  // is gated (a gated public row carries none, Codex-039vo).
  const pageContent = withoutRawBody(content);

  // Body gating: only render `contentBodyHtml` once access is confirmed.
  // Free content renders immediately (SEO + first-paint). Everything else
  // (followers / subscribers / paid / team) waits for the authenticated
  // access check below — this is what prevents a non-follower from reading
  // the article text through view-source or the SvelteKit load payload.
  const isPublic = isPublicContent(content);
  const renderContext = {
    contentId: content.id,
    surface: 'content-detail' as const,
  };
  const publicBodyHtml = isPublic
    ? await renderContentBody(content, renderContext)
    : null;
  // Stored text that rendered to nothing is a failure the reader is told
  // about, never "no body" (Codex-uuz1g); the view shows a note.
  const publicBodyUnavailable =
    isPublic && hasStoredText(content) && publicBodyHtml == null;

  // More from the same maker, in this org (Codex-4mxee.9.2: "More from
  // {name}", beside the piece) — a bare promise (streamed, below the hero).
  const relatedPromise = loadRelatedContent(api, {
    orgId: org.id,
    creatorId: content.creator?.id,
  });
  // Who made it (their face and their line), and what opens the cards beside
  // it: the viewer's own standing (their plan, team, following, purchases),
  // as Watch reads it, for someone signed in only; a visitor's cards say no
  // access line (`{ ok: false }`), and no subscription is read for them.
  // Streamed; neither rejects.
  const makerPromise = loadPieceMaker(
    api,
    org.slug,
    content.creator?.id ?? null
  );
  const cardAccessPromise: ReturnType<typeof readAccess> = locals.user
    ? readAccess(api, org.id)
    : Promise.resolve({ ok: false });
  // A piece withdrawn from sale comes without the public row's topics, so
  // it names none.
  const readOfTopics = await topicsPromise;
  const topic = pieceTopic(readOfTopics, publicRow?.categorySlugs);
  // All of them, for the look: named from the first paint, or the line that
  // names them grows once the rest are known.
  const topics = readOfTopics.ok
    ? readOfTopics.value
        .filter(({ slug }) => publicRow?.categorySlugs?.includes(slug))
        .map(({ name, slug }) => ({ name, slug }))
    : [];

  // Journey cross-link (Codex-2pryk.3.10, F19/F20): the PUBLISHED course(s) this
  // item belongs to. Streamed — it's below-the-fold context (breadcrumb signpost
  // + "part of a journey" + free upsell), not first-paint-critical. PUBLIC read
  // (no auth), so it runs for visitors and owners alike. The `.catch` keeps an
  // unhandled rejection from crashing the load and logs the failure; the FE
  // omits the cross-link gracefully on null / empty.
  const parentCoursesPromise = api.access
    .contentCourses(content.id)
    .catch((error: unknown) => {
      logReadFailure(
        'Content course links not loaded',
        { contentId: content.id },
        error
      );
      return null;
    });

  // Withdrawn from sale: the access check already ran and granted, so the page
  // renders the body and player that check returned, with the note in place
  // of any offer (there is nothing left to buy or subscribe to).
  if (withdrawn) {
    // Always a gated grant: a public piece never takes this path, and the
    // withdrawn read answered only because access was granted.
    const withdrawnBodyHtml = withdrawn.body
      ? await renderContentBody(withdrawn.body, renderContext)
      : null;
    const withdrawnBodyUnavailable =
      withdrawn.body != null &&
      hasStoredText(withdrawn.body) &&
      withdrawnBodyHtml == null;
    setHeaders(detailPageCacheHeaders(true));
    return {
      content: pageContent,
      contentBodyHtml: withdrawnBodyHtml,
      contentBodyUnavailable: withdrawnBodyUnavailable,
      hasAccess: true,
      streamingUrl: null,
      progress: null,
      accessAndProgress: Promise.resolve(withdrawn.access),
      withdrawnHeld: withdrawn.held,
      subscriptionContext: Promise.resolve(EMPTY_SUB_CONTEXT),
      relatedContent: relatedPromise,
      parentCourses: parentCoursesPromise,
      maker: makerPromise,
      cardAccess: cardAccessPromise,
      topic,
      topics,
    };
  }

  // Only run the subscription-context fetch when content is tier-gated (the
  // switch on, Codex-2hxff.91). Non-gated content (paid / free / followers /
  // team) never consumes the result — skipping saves 2-3 round-trips per page
  // load (Codex-585ie). The covering check is set membership in the item's
  // `includedInTierIds`; a gated item with none ticked is closed.
  const mayRequireSubscription = content.isTierGated;

  const subscriptionContext = mayRequireSubscription
    ? loadSubscriptionContext(
        org.id,
        content,
        platform,
        cookies,
        locals.user != null
      ).catch((error) => subscriptionContextFault(content.id, error))
    : Promise.resolve(EMPTY_SUB_CONTEXT);

  // For unauthenticated visitors — no streaming possible, but body unlocks
  // for public (free) content so visitors can read it. Gated content gets
  // null body (paywall teaser / CTA handles the display).
  if (!locals.user) {
    setHeaders(successCacheHeaders);
    return {
      content: pageContent,
      contentBodyHtml: publicBodyHtml,
      contentBodyUnavailable: publicBodyUnavailable,
      hasAccess: isPublic,
      streamingUrl: null,
      progress: null,
      accessAndProgress: null,
      subscriptionContext,
      relatedContent: relatedPromise,
      parentCourses: parentCoursesPromise,
      maker: makerPromise,
      cardAccess: cardAccessPromise,
      topic,
      topics,
    };
  }

  // For authenticated users on free content: fast path — body is already
  // rendered, stream the access+progress for the player/streaming URL.
  if (isPublic) {
    setHeaders(successCacheHeaders);
    return {
      content: pageContent,
      contentBodyHtml: publicBodyHtml,
      contentBodyUnavailable: publicBodyUnavailable,
      // Public never resolves false (fetchAccess); false autoplayed the preview (Codex-i8x6z).
      hasAccess: true,
      streamingUrl: null,
      progress: null,
      // fetchAccess catches a failed request itself, so this sees only a
      // fault in our own code; it fails closed, and logs (Codex-uuz1g).
      accessAndProgress: loadAccessAndProgress(
        content.id,
        platform,
        cookies,
        content
      ).catch((error: unknown) => {
        logAccessCheckFault(content.id, error);
        return { ...ACCESS_CHECK_FAILED_RESULT, hasAccess: isPublic };
      }),
      subscriptionContext,
      relatedContent: relatedPromise,
      parentCourses: parentCoursesPromise,
      maker: makerPromise,
      cardAccess: cardAccessPromise,
      topic,
      topics,
    };
  }

  // Gated content + authenticated user: await the access check so we can
  // render the body conditionally. No SEO cost — non-followers can't see
  // this content anyway, so there's no win in streaming. The security win
  // (body never lands in the payload for denied users) is worth the ~100ms.
  // The body comes from that check, not from `content`, whose public row
  // carries none for a gated piece (Codex-039vo).
  const { access: accessResult, body } = await loadAccessWithBody(
    content.id,
    platform,
    cookies,
    content
  ).catch((error: unknown) => {
    logAccessCheckFault(content.id, error);
    return { access: ACCESS_CHECK_FAILED_RESULT, body: null };
  });

  const gatedBodyHtml =
    accessResult.hasAccess && body
      ? await renderContentBody(body, renderContext)
      : null;
  const gatedBodyUnavailable =
    accessResult.hasAccess &&
    body != null &&
    hasStoredText(body) &&
    gatedBodyHtml == null;

  setHeaders(detailPageCacheHeaders(accessResult.hasAccess));
  return {
    content: pageContent,
    contentBodyHtml: gatedBodyHtml,
    contentBodyUnavailable: gatedBodyUnavailable,
    // Asked and answered above: whoever has it is told at once, and the page is
    // not drawn as shut until its scripts are there. A refusal waits for its
    // reason below: `false` alone began the preview by itself (Codex-i8x6z).
    hasAccess: accessResult.hasAccess || null,
    streamingUrl: null,
    progress: null,
    // Keep the promise shape so +page.svelte's reactive $effect still fires.
    accessAndProgress: Promise.resolve(accessResult),
    subscriptionContext,
    relatedContent: relatedPromise,
    parentCourses: parentCoursesPromise,
    maker: makerPromise,
    cardAccess: cardAccessPromise,
    topic,
    topics,
  };
};

export const actions: Actions = {
  /**
   * Create a Stripe checkout session for content purchase.
   *
   * Returns { sessionUrl } on success for client-side redirect to Stripe.
   * The successUrl points to /checkout/success on the same org subdomain.
   * The cancelUrl returns the user to this content detail page.
   */
  purchase: async ({ request, url, params, platform, cookies }) =>
    handlePurchaseAction({
      request,
      url,
      platform,
      cookies,
      buildSuccessUrl: (origin) =>
        `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}&contentSlug=${encodeURIComponent(params.contentSlug)}`,
    }),
};
