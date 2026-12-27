<!--
  @component JourneySalesPage

  Public journey sales page (SPEC §8.2). The awaited `coursePage` drives the SEO
  head + JSON-LD (rendered synchronously — never gated on streamed data), and
  the page is a portal's own (Codex-4mxee.10.2, prototype H rounds P1 to P5):
  `PortalSalesPage` draws the creator's builder sections as its chapters
  (`$lib/portals/sales/chapters`), the whole window on the portal's own world.
  The streamed `sellPreview` promise reaches the chapters that show its films
  and the guide's portrait, which wait for it without holding the page.

  It wears the org's brand, as H's page does: the world gives each portal its
  own colours, from its cover. (A page's own brand overrides belonged to the
  old renderer's sections.)
-->
<script lang="ts">
  import { headPicture } from '$lib/utils/image';
  import { navigating, page } from '$app/state';
  import PortalSalesPage from '$lib/components/portal-page/PortalSalesPage.svelte';
  import { resolveWorld } from '$lib/components/ui/PortalWorld';
  import { StructuredData } from '$lib/components/seo';
  import { type SalesInput, salesPageOf } from '$lib/portals/sales/chapters';
  import {
    checkoutUrlForPath,
    deriveOfferPathsForPage,
    type OfferBillingInterval,
    type OfferPath,
  } from '$lib/page-builder/offer-paths';
  import { createFilmRequester } from '$lib/page-builder/film-request';
  import { offerAsVisitor } from '$lib/page-builder/public-context';
  import { portalHref } from '$lib/portal-maker/row-words';
  import { requestCourseFilm } from '$lib/remote/journeys.remote';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import type { PageData, Snapshot } from './$types';

  let { data }: { data: PageData } = $props();

  const course = $derived(data.coursePage.course);

  // Served by the management-gated draft read, not the published one — the ONLY
  // difference between a preview and the live page, and previously invisible
  // (Codex-xzwl5). Only a manager can ever get here (a non-manager 404s), so the
  // builder deep-link is safe to offer.
  const draftPreview = $derived(data.draftPreview === true);
  const builderHref = $derived(
    data.coursePage.fromMaker
      ? portalHref(course.id, 'page')
      : `/studio/journeys/${data.coursePage.page.id}/page`
  );

  // The page's own SEO bag (the builder's SEO panel writes it) takes precedence
  // over the derived default. `||` rather than `??` deliberately: a creator who
  // BLANKS the field leaves an empty string behind, and an empty <title> is
  // worse than the derived one.
  const seo = $derived(data.coursePage.page.seo);
  const metaTitle = $derived(seo?.title || course.title);

  // ONE derivation site, and it is deliberately not here (O32).
  // `<meta name="description">` is emitted by the ROOT layout from
  // `data.pageMeta` so that this page OVERRIDES it rather than appending a
  // second tag — `+page.server.ts` is where the string is derived, and its
  // comment records the measurement. `og:description` / `twitter:description`
  // are not duplicated by the root, so they stay below and read that same value.
  const description = $derived(data.pageMeta?.description ?? '');

  // Canonical identity of this page — origin + pathname, deliberately WITHOUT
  // the query string. The builder's View-live link opens `?preview=1` and the
  // load treats ANY `?preview` value as a bypass (`+page.server.ts`), so the URL
  // a creator copies out of that tab addresses the same page under a second
  // address. Canonical consolidates it; `robots` below is the hard signal.
  const canonicalUrl = $derived(`${page.url.origin}${page.url.pathname}`);

  // ── ONE PREDICATE FOR "THIS IS A PREVIEW", AND EVERYTHING BRANCHES ON IT ────
  // A draft (manager-only, proven by which read served the page) or ANY
  // `?preview` value. The `.has()` test mirrors the load's bypass exactly —
  // `?preview=0` bypasses the redirect, so it must earn the same treatment here,
  // or the two would disagree about what a preview is.
  //
  // It is NAMED because three separate things now read it — `robots`, the banner,
  // and how the CTA resolves — and an inline re-derivation at each site is how
  // they drift apart silently.
  const previewing = $derived(
    draftPreview || page.url.searchParams.has('preview')
  );

  // NEVER INDEXED: a preview URL is a second, fully-rendered address for the
  // canonical page, and the builder's "View live ↗" hands the creator one.
  const noIndex = $derived(previewing);

  // ── `?preview` MEANS "SHOW ME WHAT A VISITOR SEES" — INCLUDING THE BUTTON ───
  // The most important element on a sales page is the one that takes the money,
  // and it was the one thing a creator could never preview. Measured signed in
  // as the of-blood-and-bones owner on `/journeys/ancestral-threads?preview=1`
  // (a course with a real £49 one-off path): ALL THREE CTAs — the hero's, the
  // invite's and the floating pill — read "Go to your dashboard" and pointed at
  // `/dashboard`. So a creator could preview their copy, layout, media and
  // atmosphere, and never the offer. `View live ↗` promises "the real sales
  // page"; this is the half of that promise that was missing.
  //
  // `+page.server.ts` already bypasses the entitled→dashboard REDIRECT on this
  // same predicate. Nothing changed how the CTA RESOLVED, so the bypass got the
  // creator onto the sell page and then showed them the wrong page.
  //
  // The page only sells (H round P8): someone it is yours for is handed to its
  // inside by the load's redirect. Under `?preview` there is no redirect, and
  // the offer is the visitor's (`offerAsVisitor`): the page prices itself from
  // `offer` alone, so a manager sees their own buy buttons. `data.enrolled`
  // stays the TRUE entitlement, read by the load only.
  const pageOffer = $derived(previewing ? offerAsVisitor(data.offer) : data.offer);

  // ── THE PAGE: what it is made from, whichever page draws it ────────────────
  const salesInput = $derived<SalesInput>({
    sections: data.kitPage.sections,
    course,
    stages: data.coursePage.stages,
    testimonials: data.coursePage.testimonials,
    needs: data.coursePage.needs,
    offer: pageOffer,
    offSale: data.coursePage.offSale,
    orgName: data.org?.name ?? '',
    // A disputed owner is offered no Buy or Join (Codex-2hxff.60); under
    // `?preview` the page is a visitor's, so the creator sees their own.
    hold: previewing ? null : (data.disputeHold ?? null),
    lettered: data.kitPage.design.lettered === true,
  });
  // A space whose look is drawn has a page of its own (`+page.ts`); every other
  // space's is the creator's sections as chapters (Codex-4mxee.10.2).
  const drawn = $derived(data.drawn ?? null);
  const sales = $derived(drawn ? null : salesPageOf(salesInput));
  /**
   * Back from the checkout, the way in they had picked is picked again: the
   * page is a new one then. Not on a page that is loaded again: there the
   * browser puts it back, and what is pressed before the scripts are there is
   * newer than what is kept here.
   */
  let drawnPage = $state.raw<ReturnType<typeof import('$lib/components/portal-page/drawn/SalesPage.svelte').default> | null>(null);
  export const snapshot: Snapshot<string | null> = {
    capture: () => drawnPage?.chosen() ?? null,
    restore: (way) => {
      if (way && navigating.type === 'popstate') drawnPage?.choose(way);
    },
  };
  const world = $derived(resolveWorld(data.kitPage.design.world));
  // The checkout, and a way in on it, by the PAGE slug the checkout resolves.
  const checkoutHref = $derived(
    buildJourneyUrl(
      page.url,
      { slug: data.coursePage.page.slug, id: data.coursePage.page.id },
      { surface: 'checkout' }
    )
  );
  const checkoutFor = (pathId: string | null) =>
    pathId ? checkoutUrlForPath(checkoutHref, pathId) : checkoutHref;
  // "Open in the builder", on a draft only: `draftPreview` is proof that the
  // viewer manages this org (the management-gated read served the page).
  const builderFor = $derived(
    draftPreview
      ? (sectionId: string | null) =>
          sectionId && !data.coursePage.fromMaker
            ? `${builderHref}?section=${encodeURIComponent(sectionId)}` : builderHref
      : null
  );

  // ── THE FULL FILM, ON PRESS (owner P10, "Full film unless it's paid") ───────
  // A clip the server marked `fullFilm` asks for its 10-minute signed stream
  // through this, and only when a visitor presses play: one call per press,
  // nothing on load. A refusal, a failure or a hang all end as `null`
  // (`createFilmRequester` times out), so the player keeps the 30s preview.
  // The studio canvas renders the same kit with no such function, so a film
  // there never asks.
  const requestFilm = $derived(
    createFilmRequester(
      { organizationId: data.org?.id, courseId: data.coursePage.course.id },
      requestCourseFilm
    )
  );

  // The share image. `courses.coverImageKey` resolved to a public CDN URL by the
  // service (`resolveCourseCoverUrl`) and carried on the AWAITED envelope — the
  // hero's `heroImageUrl` could not be used here because it arrives on the
  // STREAMED `sellPreview` promise, which the head has structurally already
  // flushed past. Null → a text-only share card, same as today.
  //
  // The cover URL names its md (400px), and a large share card wants about
  // 1200x630: the JPEG content-api makes for links (`share`), and where it says
  // none the largest file there is, xl when the address records the picture's
  // size, else lg (Codex-kk9nv.2; owner: "xl when known, else lg").
  const shareImage = $derived(
    headPicture(data.coursePage.course.share, course.coverImageUrl)
  );
  const shareImageUrl = $derived(shareImage?.url ?? null);

  // ── PRICE: ONE SOURCE OF TRUTH, AND IT IS THE OFFER ─────────────────────────
  // Everything below used to price itself from `course.priceCents` while the
  // visible sections priced themselves from `context.offer`. Two sources for one
  // number is a structured-data lie the moment they disagree, and they disagree
  // BY DESIGN: `updateJourneyOffer` NULLs `courses.price_cents` when the one-off
  // path is switched off (`course-journey-service.ts`), while `getCourseOffer`
  // composes `price_cents` + `course_subscription_plans` +
  // `course_tier_access ⋈ subscription_tiers`. So a course sold only by
  // subscription or by tier grant published a `Course` with NO `offers` node to a
  // crawler while the invite section showed the reader a real monthly price — the
  // page and its machine-readable twin contradicting each other, with the price
  // lost from the search result entirely.
  //
  // `deriveOfferPathsForPage` is the SAME derivation the invite cards and the
  // checkout radio list run, so the JSON-LD cannot drift from what the visitor is
  // shown. It reads the AWAITED `data.coursePage.page.sections`: authored copy
  // may only rename a path (it
  // "may DECORATE a real path … and may create NOTHING" — `offer-paths.ts`), so
  // the prices are identical either way.
  //
  // Note also what is NOT here any more: `course.priceCents !== null`. With
  // `strictNullChecks: false` that test also passes for an ABSENT field, and
  // `(undefined / 100).toFixed(2)` is the literal string "NaN" — which is what an
  // older worker deployment omitting `priceCents` would have published as a price.
  const offerPaths = $derived(
    deriveOfferPathsForPage(
      // Off sale nothing is in stock, whatever offer was kept.
      data.coursePage.offSale ? null : data.offer,
      course,
      data.coursePage.page.sections ?? []
    )
  );

  // The checkout each path deep-links to — absolute, because JSON-LD is consumed
  // outside page context. As the pre-kit renderer's `checkoutUrl` was: the PAGE
  // slug, which is the key the checkout route resolves by.
  const checkoutUrl = $derived(
    new URL(
      buildJourneyUrl(
        page.url,
        { slug: data.coursePage.page.slug, id: data.coursePage.page.id },
        { surface: 'checkout' }
      ),
      page.url.origin
    ).href
  );

  /** GBP major units — schema.org's price convention, and never USD. */
  function majorUnits(cents: number): string {
    return (cents / 100).toFixed(2);
  }

  /**
   * UN/CEFACT codes for the two cadences a recurring path bills at. They exist
   * so a subscription price is never published as if it were the whole cost of
   * the course: "£27" and "£27 a month" are different claims, and
   * `priceSpecification` is the only place schema.org can carry the difference.
   */
  const CADENCE_UNIT_CODE: Record<OfferBillingInterval, string> = {
    monthly: 'MON',
    annual: 'ANN',
  };

  function toOfferNode(path: OfferPath): Record<string, unknown> {
    const price = majorUnits(path.priceCents);
    return {
      '@type': 'Offer',
      name: path.name,
      price,
      priceCurrency: 'GBP',
      availability: 'https://schema.org/InStock',
      url: checkoutUrlForPath(checkoutUrl, path.id),
      ...(path.recurring
        ? {
            priceSpecification: {
              '@type': 'UnitPriceSpecification',
              price,
              priceCurrency: 'GBP',
              referenceQuantity: {
                '@type': 'QuantitativeValue',
                value: 1,
                unitCode:
                  CADENCE_UNIT_CODE[path.billingInterval ?? 'monthly'] ?? 'MON',
              },
            },
          }
        : {}),
    };
  }

  /**
   * The one-off path, and only the one-off path, backs `product:price:amount`.
   * Open Graph's product price is a single flat amount with nowhere to state a
   * cadence, so putting a monthly figure there would advertise £27 as the cost of
   * the course. No one-off way in ⇒ no price meta, which is also what this page
   * did before for a course whose `price_cents` is NULL.
   */
  const oneOffPath = $derived(offerPaths.find((p) => p.kind === 'purchase'));

  /** The selling organisation, from the org layout's awaited data. */
  const orgName = $derived(data.org?.name ?? null);
  // Course JSON-LD for rich results.
  //
  // `name` stays the COURSE's title, NOT `metaTitle`, and that split is
  // deliberate: schema.org `name` is the identity of the thing being described,
  // while a meta title is copy written for a search result ("… · a 6-week
  // descent"). The description follows the head, because there both mean the
  // same thing.
  //
  // `offers` is an ARRAY of per-path `Offer` nodes rather than one
  // `AggregateOffer` carrying lowPrice/highPrice. An aggregate has no cadence
  // field, so a course sold at £27 a month OR £49 outright would publish
  // "lowPrice: 27.00" as though that were the price of the course — the exact
  // class of claim this block exists to stop. An array is valid for
  // `Course.offers`, keeps every cadence attached to its own price, and still
  // gives a crawler the whole range. Omitted entirely when the course has no
  // available way in, so a withdrawn course never advertises one.
  const structuredData = $derived({
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description,
    url: canonicalUrl,
    ...(shareImageUrl ? { image: shareImageUrl } : {}),
    ...(orgName
      ? {
          provider: {
            '@type': 'Organization',
            name: orgName,
            url: page.url.origin,
          },
        }
      : {}),
    ...(offerPaths.length > 0
      ? { offers: offerPaths.map((path) => toOfferNode(path)) }
      : {}),
  });
</script>

<svelte:head>
  <title>{draftPreview ? `Draft · ${metaTitle}` : metaTitle}</title>
  <link rel="canonical" href={canonicalUrl} />
  <meta property="og:title" content={metaTitle} />
  <!--
    NO `<meta name="description">` and NO `og:type` here. The ROOT layout emits
    exactly one of each from `data.pageMeta` (O32); re-adding them would restore
    the duplication, and since a parser takes the FIRST value of a repeated Open
    Graph property, it is the root's generic value that would win — which is
    precisely how `og:type="product"` came to be dead on arrival.
    `og:site_name` is likewise the root's, as `ContentDetailView` relies on too.
  -->
  {#if description}
    <meta property="og:description" content={description} />
  {/if}
  <meta property="og:url" content={canonicalUrl} />
  {#if shareImageUrl}
    <meta property="og:image" content={shareImageUrl} />
    {#if shareImage?.width && shareImage.height}
      <meta property="og:image:width" content={String(shareImage.width)} />
      <meta property="og:image:height" content={String(shareImage.height)} />
    {/if}
  {/if}
  {#if oneOffPath}
    <!-- GBP, in major units — the same convention the JSON-LD Offers use. -->
    <meta
      property="product:price:amount"
      content={majorUnits(oneOffPath.priceCents)}
    />
    <meta property="product:price:currency" content="GBP" />
  {/if}
  <meta
    name="twitter:card"
    content={shareImageUrl ? 'summary_large_image' : 'summary'}
  />
  <meta name="twitter:title" content={metaTitle} />
  {#if description}
    <meta name="twitter:description" content={description} />
  {/if}
  <!--
    A draft is manager-only, and a `?preview` URL is a second address for the
    canonical page that the builder itself hands the creator (View live opens
    `?preview=1`) — neither may be indexed or ranked as a duplicate.
  -->
  {#if noIndex}
    <meta name="robots" content="noindex, nofollow" />
  {/if}
</svelte:head>

<StructuredData data={structuredData} />

{#if drawn}
  <!-- Named here: `<drawn.Shell>` on a `$derived` draws nothing on the server. -->
  {@const DrawnShell = drawn.Shell}
  <!-- A move from one portal to another starts the page afresh: its wall is that portal's. -->
  {#key course.id}
    <DrawnShell
      bind:this={drawnPage}
      {drawn}
      input={salesInput}
      signedIn={!!data.user}
      checkout={checkoutHref}
      sellPreview={data.sellPreview}
      {requestFilm}
      builder={draftPreview ? builderHref : null}
      path={page.url.pathname}
      world={data.kitPage.design.world}
    />
  {/key}
{:else if sales}
  <PortalSalesPage
    chapters={sales.chapters}
    lead={sales.lead}
    {world}
    cover={course.coverImageUrl ?? null}
    title={course.title}
    sellPreview={data.sellPreview}
    {requestFilm}
    checkout={checkoutFor}
    builder={builderFor}
    backHref="/portals"
  />
{/if}
