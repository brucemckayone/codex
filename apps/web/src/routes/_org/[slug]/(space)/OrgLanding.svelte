<!--
  @component OrgLandingPage

  Organization landing page with dramatic hero section over shader background.
  Content anchored bottom-left, editorial layout with big stat numbers.
  Structure adapts to any brand via design tokens.

  Since Org Home epic 5 (Codex-4mxee.5.1) this is what a VISITOR gets at the
  org's address: `+page.svelte` draws For you for someone inside, and this,
  unchanged, for everyone else, until the Front (epic 12) replaces it.
-->
<script lang="ts">
  import { subscriptionStatusGrantsAccess } from '@codex/constants';
  import { getDisplayThumbnail } from '$lib/utils/thumbnail';
  import { cappedSizes, getThumbnailDimensions, getThumbnailUrl } from '$lib/utils/image';
  import { logger } from '$lib/observability';
  import { queryErrorMessage } from '$lib/remote/query-result';
  import { toast } from '$lib/components/ui/Toast';
  import { formatDuration } from '$lib/utils/format';
  import { flushSync, onMount, tick } from 'svelte';
  import { browser } from '$app/environment';
  import { replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import { couldNotReach } from '$lib/utils/could-not-reach';
  import * as m from '$paraglide/messages';
  import { ContentCard } from '$lib/components/ui/ContentCard';
  import { deriveContentAccessKind } from '$lib/utils/content-access';
  import { CreatorCarouselCard, SkeletonCreatorCard } from '$lib/components/ui/CreatorCard';
  import Carousel from '$lib/components/carousel/Carousel.svelte';
  import JourneyCard from '$lib/components/journeys/JourneyCard.svelte';
  import FeatureCarousel from '$lib/components/carousel/FeatureCarousel.svelte';
  import type { FeatureItem } from '$lib/components/carousel/feature-carousel.types';
  import type { TopicItem } from '$lib/components/topic/topic-card.types';
  import BrowseModule from '$lib/components/browse/BrowseModule.svelte';
  import type {
    BrowseItem,
    BrowseType,
  } from '$lib/components/browse/browse-module.types';
  import SubscribeCTA from '$lib/components/subscription/SubscribeCTA.svelte';
  import SubscribeNudge from '$lib/components/subscription/SubscribeNudge.svelte';
  import { IntroVideoModal } from '$lib/components/ui/IntroVideoModal';
  import { HeroInlineVideo } from '$lib/components/ui/HeroInlineVideo';
  import { preloadPlayerOnIntent } from '$lib/components/player/load-core';
  import {
    type AskForFull,
    type PressSource,
    pressRenewal,
    pressSource,
  } from '$lib/components/player/press-source';
  import { createOrgFilmRequester } from '$lib/page-builder/film-request';
  import { buildContentUrl, buildJourneyUrl } from '$lib/utils/subdomain';
  import { getLibraryDisputeState } from '$lib/subscription/library-access';
  import { extractPlainText } from '@codex/validation';
  import {
    eq,
    hydrateIfNeeded,
    loadSubscriptionFromServer,
    progressCollection,
    subscriptionCollection,
    useLiveQuery,
    type PlaybackProgress,
    type SubscriptionItem,
  } from '$lib/collections';
  import {
    withoutDismissed,
    withoutDonePractices,
  } from '$lib/utils/continue-watching';
  import { followingStore } from '$lib/client/following.svelte';
  import {
    followOrganization,
    getMyMembership,
    requestOrgFilm,
    unfollowOrganization,
  } from '$lib/remote/org.remote';
  import { useAccessContext } from '$lib/utils/access-context.svelte';
  import { inAPlanOnSale } from '$lib/utils/plan-label';
  import { shouldShowSubscribeCta } from '$lib/utils/subscribe-cta';
  import { StructuredData } from '$lib/components/seo';
  import OrgHero from '$lib/components/org-hero/OrgHero.svelte';
  import { orgShader } from '$lib/page-builder/org-grounds';
  import { brandEditor, reportPreviewResolved } from '$lib/brand-editor';
  import { resolveTopicsStyle } from '$lib/brand-editor/topics-style';
  import {
    contentKindForHero,
    heroContentType,
    heroFacts,
    heroFreeNote,
    parseHeroOverrides,
    pieceMeta,
    portalMeta,
    readHeroSettings,
    resolveHero,
    type HeroFacts,
    type OrgHeroPiece,
  } from '$lib/org-hero/hero-config';
  import { buildReel, reelQualifies } from '$lib/org-hero/reel';
  import { reelShapes } from '$lib/org-hero/showreel/reel-shapes.svelte';
  import type { ContentItem } from './feed-types';
  import type { PageData } from './$types';

  /** The load's visitor branch: `view: 'landing'`. */
  type LandingData = Extract<PageData, { view: 'landing' }>;

  let { data }: { data: LandingData } = $props();

  let isDesktop = $state(false);

  // Browse-everything filter state. The active type/topic live in LOCAL $state
  // so a tab/chip tap updates the grid SYNCHRONOUSLY — SvelteKit's shallow
  // routing (replaceState) updates history but does NOT reliably re-fire a
  // `$derived` reading `page.url.searchParams` without a load, so relying on
  // URL-as-source-of-truth left taps only taking effect on refresh (R1 bug).
  // We treat local state as authoritative and MIRROR it to the URL for
  // deep-linking/SSR; the initial values are read from the URL once (covers a
  // server render and a shared `?type`/`?category` link).
  function readActiveType(url: URL): BrowseType {
    const raw = url.searchParams.get('type');
    return raw === 'video' || raw === 'audio' || raw === 'article'
      ? raw
      : 'all';
  }
  let activeType = $state<BrowseType>(readActiveType(page.url));
  let activeCategory = $state<string | null>(
    page.url.searchParams.get('category')
  );

  /** Mirror the active filter into the URL without navigating/refetching. */
  function syncBrowseUrl() {
    if (!browser) return;
    const url = new URL(page.url);
    if (activeType !== 'all') url.searchParams.set('type', activeType);
    else url.searchParams.delete('type');
    if (activeCategory) url.searchParams.set('category', activeCategory);
    else url.searchParams.delete('category');
    replaceState(url, {});
  }

  const handleTypeChange = (type: BrowseType) => {
    activeType = type;
    syncBrowseUrl();
  };
  const handleCategoryChange = (slug: string | null) => {
    activeCategory = slug;
    syncBrowseUrl();
  };

  onMount(() => {
    // Hydrate the org-scoped TanStack DB cache with whatever content we
    // already rendered server-side so client navigations feel instant.
    // The cache key is ['content', orgId] — different orgs get separate
    // cache entries, preventing cross-org leakage.
    if (data.allContent?.length && data.org?.id) {
      hydrateIfNeeded(
        { kind: 'content', orgId: data.org.id },
        data.allContent
      );
    }

    // Track desktop breakpoint for inline vs modal video
    const mql = window.matchMedia('(min-width: 48rem)');
    isDesktop = mql.matches;
    const handler = (e: MediaQueryListEvent) => {
      isDesktop = e.matches;
      // The film plays in the hero or in the pop-up, never moved between them.
      if (filmSrc !== null) closeFilm();
    };
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  });

  const orgName = $derived(data.org?.name ?? 'Organization');
  const orgDescription = $derived(data.org?.description ?? '');
  const logoUrl = $derived(data.org?.logoUrl ?? '');
  const stats = $derived(data.stats);
  const feedCategories = $derived(data.feedCategories ?? []);
  const user = $derived(data.user);
  // The intro film (Codex-376dl): its preview, or in full when nothing paid
  // depends on it. `?? null`: a public info cached before it existed has none.
  const introFilm = $derived(data.org?.introFilm ?? null);
  // Something to play: a preview, or a film offered in full.
  const filmPlayable = $derived(
    Boolean(introFilm && (introFilm.previewUrl || introFilm.fullFilm))
  );
  const filmDuration = $derived(formatDuration(introFilm?.durationSeconds));
  // The film's own shape, from its poster (cut from the film's first frame, at
  // the film's size). A poster address that records its size gives it at once,
  // in the server HTML too; an older one is read once it loads, keyed to that
  // poster so a replaced film never keeps the old shape. Unknown (no poster,
  // or one that never loads), the player's CSS keeps 16:9. A phone-shot film
  // is 9:16.
  const posterSize = $derived(getThumbnailDimensions(introFilm?.posterUrl));
  let probed = $state.raw<{ poster: string; aspect: number } | null>(null);
  const filmAspect = $derived(
    posterSize
      ? posterSize.width / posterSize.height
      : probed && probed.poster === introFilm?.posterUrl
        ? probed.aspect
        : undefined
  );
  $effect(() => {
    const poster = introFilm?.posterUrl;
    if (!poster || getThumbnailDimensions(poster)) return;
    let gone = false;
    const probe = new Image();
    probe.onload = () => {
      if (!gone && probe.naturalWidth > 0 && probe.naturalHeight > 0) {
        probed = { poster, aspect: probe.naturalWidth / probe.naturalHeight };
      }
    };
    probe.src = getThumbnailUrl(poster, 'sm');
    return () => {
      gone = true;
    };
  });
  /** What the open film plays; `null` while it is closed. */
  let filmSrc = $state.raw<PressSource | null>(null);
  let filmRenew = $state.raw<AskForFull | undefined>(undefined);
  let filmChip = $state<HTMLButtonElement | undefined>(undefined);
  // On a desktop the film grows out of the hero, so its text steps aside. It
  // reads what mounts the player, so a re-run that drops the film (removed
  // mid-play) never leaves the text hidden and inert behind no film.
  const filmInHero = $derived(introFilm !== null && filmSrc !== null && isDesktop);

  // ── Landing sections derived from the single catalogue fetch ──────────
  // Editor's picks: creator-flagged items → full-bleed feature slides.
  const featureContentItems = $derived<FeatureItem[]>(
    data.allContent
      .filter((c) => c.featured)
      .map((c) => ({
        id: c.id,
        title: c.title,
        kind: "Editor's pick",
        contentType: c.contentType === 'written' ? 'article' : c.contentType,
        // Flatten any stored ProseMirror/TipTap doc JSON to plain text so an
        // article pick never shows raw `{"type":"doc",…}` in its summary (R3 ②).
        description: extractPlainText(c.description),
        href: buildContentUrl(page.url, c),
        image: getDisplayThumbnail(c),
      }))
  );

  /*
    Featured PORTALS take slides in the SAME carousel, rather than getting a rail
    of their own — a promoted journey is an editorial pick, and the page already
    has a "Guided portals" rail for the un-promoted ones. Splitting promotion
    across two surfaces would leave "Editor's picks" meaning "picked content"
    rather than "picked".

    The slide id is namespaced. Content ids come from `content` and portal ids
    from `landing_pages`, so the carousel's `(item.id)` key would be mixing two
    tables' primary keys in one keyspace; a prefix makes a collision impossible
    instead of merely improbable.
  */
  const featurePortalItems = $derived<FeatureItem[]>(
    (data.featuredJourneys ?? []).map((j) => ({
      id: `portal:${j.pageId}`,
      title: j.title,
      kind: "Editor's pick",
      contentType: 'portal',
      description: j.tagline,
      href: buildJourneyUrl(
        page.url,
        { slug: j.slug, id: j.pageId },
        { surface: 'sales' }
      ),
      image: j.coverImageUrl,
    }))
  );

  /*
    Portals lead. This is a merchandising call, not a technical one: a journey is
    the larger commitment and the higher-value offer, so it gets the first slide.
    Flip the concat order to reverse it.
  */
  const featureItems = $derived<FeatureItem[]>([
    ...featurePortalItems,
    ...featureContentItems,
  ]);

  // New this week: most-recent items minus anything already promoted in
  // Editor's picks (dedupe). `allContent` is server-sorted newest-first.
  const NEW_THIS_WEEK_MAX = 12;
  const newThisWeek = $derived(
    data.allContent.filter((c) => !c.featured).slice(0, NEW_THIS_WEEK_MAX)
  );

  // Curated topics (streamed). Resolved into state so the browse module's topic
  // selector and result head read it synchronously without gating the awaited
  // catalogue on the (secondary) categories promise. Effects run only in the
  // browser, so SSR renders no selector and hydration fills it.
  let resolvedCategories = $state<TopicItem[]>([]);
  $effect(() => {
    let cancelled = false;
    Promise.resolve(data.categories)
      .then((cats) => {
        if (!cancelled) resolvedCategories = cats;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  });
  // Canonical URL is the org's own subdomain origin. Prevents SEO
  // duplicate-content issues if the platform ever links to the same org
  // via a different path shape.
  const canonicalUrl = $derived(`${page.url.origin}${page.url.pathname}`);

  // Organization schema for rich search results — helps Google show the
  // org name, logo, and description in SERP knowledge panels.
  const orgSchema = $derived<Record<string, unknown>>({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: orgName,
    url: page.url.origin,
    ...(orgDescription && { description: orgDescription }),
    ...(logoUrl && { logo: logoUrl, image: logoUrl }),
  });

  // Access context — tiers from server, subscription from client store (subscriptionCollection)
  const access = useAccessContext(() => ({
    subscriptionContext: data.subscriptionContext,
    isFollowing: followingStore.get(data.org.id),
    orgId: data.org.id,
  }));

  // Preview strip for the SubscribeCTA — member-only items ("You'll unlock:").
  // Filter allContent to subscriber/follower-gated items, cap at 5, and map
  // to the lightweight primitive shape SubscribeCTA expects. This is the
  // "honest fallback" path — if the org has no gated content, the strip
  // hides gracefully (the component checks `previewContent?.length > 0`).
  // A gated item counts only when a plan a new subscriber can join includes
  // it (Codex-2hxff.91): a closed one, or one only in switched-off plans, is
  // unlocked by no subscription on sale (owner U11, U13). Until the plans
  // arrive none counts, and the CTA waits for them too (`hasActiveTiers`).
  // Declared after `access`, whose plan list it reads.
  const subscribeGatedContent = $derived(
    data.allContent.filter(
      (c) =>
        (c.isTierGated && inAPlanOnSale(c.includedInTierIds, access.tiers)) ||
        c.isFollowerGated === true
    )
  );

  const subscribePreview = $derived(
    subscribeGatedContent.slice(0, 5).map((c) => ({
      id: c.id,
      title: c.title,
      thumbnail: getDisplayThumbnail(c),
      href: buildContentUrl(page.url, c),
    }))
  );

  // Total gated items — SubscribeCTA uses this to render "+N more" when
  // the full catalogue exceeds the visible 5 tiles.
  const subscribePreviewTotal = $derived(subscribeGatedContent.length);

  // Browse everything: one catalogue row flattened to the browse-card shape
  // (written → article; href resolved; categorySlugs carry the topic filter).
  // BrowseModule applies the SAME mapping to the rows its server-backed topic
  // filter fetches, so both grids read identically. Called only after `access`
  // exists (a $derived and the module's own reads are lazy).
  function toBrowseItem(c: ContentItem): BrowseItem {
    return {
      id: c.id,
      title: c.title,
      href: buildContentUrl(page.url, c),
      contentType: c.contentType === 'written' ? 'article' : c.contentType,
      thumbnail: getDisplayThumbnail(c),
      description: c.description,
      duration: c.mediaItem?.durationSeconds ?? null,
      creator: c.creator
        ? {
            username: c.creator.name ?? undefined,
            displayName: c.creator.name ?? undefined,
          }
        : undefined,
      price:
        c.priceCents != null ? { amount: c.priceCents, currency: 'GBP' } : null,
      category: c.category ?? null,
      categorySlugs: c.categorySlugs ?? [],
      featured: c.featured ?? false,
      contentAccessType: deriveContentAccessKind(c),
      included: access.isIncluded(c),
      isFollower: access.isFollowing,
      tierName: access.getTierName(c),
    };
  }
  const browseItems = $derived<BrowseItem[]>(data.allContent.map(toBrowseItem));

  // Org-access gate. The org's public layout doesn't load membership info
  // (only studio does), so we probe `getMyMembership` + subscription state
  // client-side and combine them. Without this, owners and team members —
  // who never carry a subscription record — would see the Subscribe CTA on
  // their own org's landing page.
  //
  // `accessChecked` defers rendering the CTA until both probes settle, so
  // a logged-in subscriber doesn't see a flash of the bar during the brief
  // verification window. Logged-out users skip the probes entirely.
  let accessChecked = $state(false);
  let hasActiveMembership = $state(false);

  // Subscription presence is sourced from TanStack DB so it participates in
  // collection reactivity (live updates after checkout/cancellation flows
  // propagate without the parent needing to manually re-read state).
  const subQuery = useLiveQuery(
    (q) =>
      q
        .from({ s: subscriptionCollection })
        .where(({ s }) => eq(s.organizationId, data.org.id)),
    [() => data.org?.id],
    { ssrData: [] as SubscriptionItem[] }
  );

  const hasActiveSubscription = $derived(
    (subQuery.data ?? []).some((s) => subscriptionStatusGrantsAccess(s.status))
  );

  // This device's progress store, for the Jump back in rail: a practice marked
  // done (Codex-bvctn) or a piece removed from Continue (Codex-4mxee.3.3)
  // leaves it at once, before the server's record lands.
  const progressQuery = useLiveQuery(
    (q) => q.from({ item: progressCollection }),
    undefined,
    { ssrData: [] as PlaybackProgress[] }
  );
  const localProgress = $derived(
    (progressQuery.data ?? []) as PlaybackProgress[]
  );

  const hasOrgAccess = $derived(
    !!browser &&
      !!data.org?.id &&
      !!user &&
      (hasActiveMembership || hasActiveSubscription)
  );

  // Only surface the Subscribe CTA when the org actually has something to
  // subscribe to. Gating on active tiers + the enableSubscriptions flag (in
  // addition to the existing "visitor lacks access" checks) stops orgs with
  // zero tiers / no Stripe account from advertising a dead /pricing page.
  // access.tiers defaults to [] and resolves async, so hasActiveTiers starts
  // false and the CTA simply defers until tiers are known — matching the
  // accessChecked-defers-render philosophy.
  const subscriptionsEnabled = $derived(data.enableSubscriptions ?? true);
  const hasActiveTiers = $derived(access.tiers.length > 0);

  const shouldShowSubscribeCTA = $derived(
    shouldShowSubscribeCta({
      hasOrgId: !!data.org?.id,
      subscriptionsEnabled,
      hasActiveTiers,
      accessChecked,
      hasOrgAccess,
    })
  );

  $effect(() => {
    if (!browser || !data.org?.id) return;
    // Reset on org change (cross-org navigation re-runs this effect).
    accessChecked = false;
    hasActiveMembership = false;

    if (!data.user) {
      // Logged-out users can't have access — flip the gate immediately so
      // the CTA renders without a round-trip.
      accessChecked = true;
      return;
    }

    const orgId = data.org.id;
    const orgSlug = data.org.slug;
    let cancelled = false;

    void Promise.allSettled([
      getMyMembership(orgId).then((m) => {
        if (cancelled) return;
        // 'invited' members haven't accepted yet — still treat them as
        // outsiders for CTA purposes.
        hasActiveMembership = !!m?.role && m.status === 'active';
      }),
      loadSubscriptionFromServer(orgId, orgSlug),
    ]).then(() => {
      if (!cancelled) accessChecked = true;
    });

    return () => {
      cancelled = true;
    };
  });

  // Follow toggle — reads from followingStore (localStorage-backed, reactive)
  const isFollowing = $derived(followingStore.get(data.org.id));
  let followLoading = $state(false);

  function signInToFollow() {
    window.location.href = `/login?redirect=${encodeURIComponent(page.url.pathname)}`;
  }

  async function handleFollowToggle() {
    if (!user) {
      signInToFollow();
      return;
    }
    followLoading = true;
    try {
      if (isFollowing) {
        await unfollowOrganization(data.org.id);
        followingStore.set(data.org.id, false);
      } else {
        await followOrganization(data.org.id);
        followingStore.set(data.org.id, true);
      }
    } catch (error) {
      // The store keeps the previous state, so the button already says the
      // truth. Every refusal is counted with its status, so the causes stay
      // apart; a session that ran out then signs in again, and anything else
      // is told it didn't take.
      const status =
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        typeof error.status === 'number'
          ? error.status
          : undefined;
      logger.warn('org_landing.follow_toggle_failed', {
        organizationId: data.org.id,
        action: isFollowing ? 'unfollow' : 'follow',
        status,
        error: queryErrorMessage(error)?.slice(0, 200),
      });
      if (status === 401) {
        signInToFollow();
        return;
      }
      toast.error(
        couldNotReach(error) ? m.offline_could_not_reach() : m.org_follow_failed()
      );
    } finally {
      followLoading = false;
    }
  }
  let videoOriginX = $state(50);
  let videoOriginY = $state(50);

  /** Where the chip is in the hero, so the film grows out of it. */
  function setFilmOrigin(chip: HTMLElement) {
    const hero = chip.closest('[data-hero-root]');
    if (!hero) return;
    const heroRect = hero.getBoundingClientRect();
    const chipRect = chip.getBoundingClientRect();
    videoOriginX = ((chipRect.left + chipRect.width / 2 - heroRect.left) / heroRect.width) * 100;
    videoOriginY = ((chipRect.top + chipRect.height / 2 - heroRect.top) / heroRect.height) * 100;
  }

  function pressFilm(e: MouseEvent) {
    const orgId = data.org?.id;
    if (!introFilm || !orgId) return;
    const ask = introFilm.fullFilm
      ? createOrgFilmRequester(orgId, requestOrgFilm)
      : undefined;
    setFilmOrigin(e.currentTarget as HTMLElement);
    filmRenew = pressRenewal(ask);
    filmSrc = pressSource(introFilm.previewUrl, ask);
    // Opened in the press's own tick, so the player's play() keeps the sound.
    flushSync();
  }

  async function closeFilm() {
    filmSrc = null;
    filmRenew = undefined;
    await tick();
    filmChip?.focus({ preventScroll: true });
  }

  function formatHours(totalSeconds: number): string {
    if (totalSeconds <= 0) return '0';
    const hours = totalSeconds / 3600;
    if (hours < 1) return `${Math.round(totalSeconds / 60)}m`;
    return hours % 1 === 0 ? `${Math.round(hours)}` : `${hours.toFixed(1)}`;
  }

  // ── The purpose-first hero (see $lib/org-hero/hero-config.ts) ──
  // On exactly when the org has a `hero-opt-purpose`; otherwise the classic
  // hero renders unchanged. In the brand editor's preview frame the editor's
  // pending overrides drive it live, the same way they drive the hide flags in
  // the org layout. Everything below reads data this page already loads.
  const heroOverrides = $derived(
    brandEditor.isOpen
      ? (brandEditor.pending?.tokenOverrides ?? {})
      : parseHeroOverrides(data.org?.brandFineTune?.tokenOverrides)
  );
  const heroSettings = $derived(readHeroSettings(heroOverrides));

  const HERO_PIECE_WORDS = {
    article: { featured: m.org_hero_kicker_featured_essay, latest: m.org_hero_kicker_new_essay, cta: m.org_hero_cta_read },
    audio: { featured: m.org_hero_kicker_featured_recording, latest: m.org_hero_kicker_new_recording, cta: m.org_hero_cta_listen },
    video: { featured: m.org_hero_kicker_featured_film, latest: m.org_hero_kicker_new_film, cta: m.org_hero_cta_watch },
  } as const;
  /** An essay's row has no media item: no preview, no length. */
  const NO_MEDIA: NonNullable<ContentItem['mediaItem']> = { durationSeconds: null, thumbnailUrl: null, hlsPreviewUrl: null };

  function heroContentPiece(c: ContentItem, mode: 'featured' | 'latest'): OrgHeroPiece {
    const kind = c.contentType === 'written' ? 'article' : c.contentType === 'audio' ? 'audio' : 'video';
    const words = HERO_PIECE_WORDS[kind];
    const media = c.mediaItem ?? NO_MEDIA;
    const seconds = media.durationSeconds;
    const minutes = seconds && seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : null;
    return {
      kind,
      kicker: words[mode](),
      title: c.title,
      meta: pieceMeta(kind, minutes),
      // a description can be stored rich text: the hero shows its words only
      line: c.description ? extractPlainText(c.description) || null : null,
      href: buildContentUrl(page.url, c),
      imageUrl: getDisplayThumbnail(c) ?? null,
      previewUrl: media.hlsPreviewUrl,
      durationSeconds: seconds,
      cta: words.cta(),
    };
  }

  function heroPortalPiece(j: NonNullable<PageData['featuredJourneys']>[number]): OrgHeroPiece {
    return {
      kind: 'portal',
      kicker: m.org_hero_kicker_featured_portal(),
      title: j.title,
      meta: portalMeta(j.stageCount, j.practiceCount),
      line: j.tagline,
      href: buildJourneyUrl(page.url, { slug: j.slug, id: j.pageId }, { surface: 'sales' }),
      imageUrl: j.coverImageUrl,
      previewUrl: null,
      durationSeconds: null,
      cta: m.org_hero_cta_portal(),
    };
  }

  const heroFeaturedPortals = $derived((data.featuredJourneys ?? []).map(heroPortalPiece));
  // The spotlight: a featured portal leads (the larger commitment), then featured content.
  const heroFeatured = $derived.by((): OrgHeroPiece | null => {
    const c = data.allContent.find((item) => item.featured);
    return heroFeaturedPortals[0] ?? (c ? heroContentPiece(c, 'featured') : null);
  });
  const heroLatest = $derived(data.allContent[0] ? heroContentPiece(data.allContent[0], 'latest') : null);
  // The Showreel's reel: its order, sources and the film's own row are
  // decided in $lib/org-hero/reel.ts.
  const heroReel = $derived(
    buildReel({
      film: filmPlayable ? introFilm : null,
      rows: data.allContent,
      portals: heroFeaturedPortals,
      toPiece: heroContentPiece,
    })
  );
  const heroShelf = $derived.by((): OrgHeroPiece[] => {
    const seen = new Set<string>();
    const out: OrgHeroPiece[] = [];
    const add = (piece: OrgHeroPiece | null) => {
      if (!piece || seen.has(piece.href) || out.length >= 3) return;
      seen.add(piece.href);
      out.push(piece);
    };
    add(heroFeatured);
    for (const c of data.allContent) {
      if (out.length >= 3) break;
      add(heroContentPiece(c, c.featured ? 'featured' : 'latest'));
    }
    return out;
  });
  const heroFactsList = $derived(
    heroFacts({
      // the rail's read stops at its cap, so a full list is not a count
      portals: data.journeysAtCap ? 0 : data.journeys.length,
      videos: stats?.content?.video ?? 0,
      audio: stats?.content?.audio ?? 0,
      written: stats?.content?.written ?? 0,
      totalSeconds: stats?.totalDurationSeconds ?? 0,
    })
  );
  // The org layout's own rule for whether a shader runs behind the page.
  const heroHasShader = $derived(orgShader(data.org, brandEditor.isOpen ? brandEditor.pending : null));
  // The classic hero's Layout switches (hero-hide-*) hold for this hero too: a
  // hidden logo, line or stats line is one the org doesn't show.
  const heroHides = (part: string) => heroOverrides[`hero-hide-${part}`] === '1';
  const heroFactFlags = $derived<HeroFacts>({
    hasLogo: !!logoUrl && !heroHides('logo'),
    hasShader: heroHasShader,
    hasFilm: filmPlayable,
    hasFilmLoop: filmPlayable && !!introFilm?.previewUrl,
    hasFeatured: !!heroFeatured,
    hasLatest: !!heroLatest,
    hasFeaturedImage: !!heroFeatured?.imageUrl,
    hasLatestImage: !!heroLatest?.imageUrl,
    hasFacts: heroFactsList.length > 0 && !heroHides('stats'),
    hasDescription: !!orgDescription && !heroHides('description'),
    // Join needs a plan on sale: known in the server HTML for an org whose
    // hero can offer it, else (the editor's live preview) from the tiers read
    canJoin: subscriptionsEnabled && (data.heroHasPlans ?? hasActiveTiers),
    hideTitle: heroHides('title'),
    hasReel: reelQualifies(heroReel),
  });
  const heroOptions = $derived(
    heroSettings.purpose ? resolveHero(heroSettings.purpose, heroSettings.options, heroFactFlags) : null
  );
  const heroSpot = $derived(
    heroOptions?.spot === 'featured' ? heroFeatured : heroOptions?.spot === 'latest' ? heroLatest : null
  );
  // The button's words follow the spotlighted piece, so the hero tells one story.
  const heroContentKind = $derived(
    contentKindForHero(heroOptions?.spot === 'film' ? { kind: 'video' } : heroSpot, stats?.content)
  );
  // In the brand studio's live preview, tell the editor what this hero
  // resolved to, and from which choices, for its hints. Null when it
  // draws the classic hero. Inert on a visitor's page.
  $effect(() => {
    reportPreviewResolved(
      heroOptions
        ? { options: heroOptions, kind: heroContentKind, chosen: heroSettings, bandShows: reelShapes.landscape }
        : null
    );
  });
  // Leaving the landing inside the preview (a link followed) withdraws the
  // report, so no hint stays up about a hero that is no longer drawn.
  $effect(() => () => reportPreviewResolved(null));
  const heroConsumeNote = $derived(
    data.allContent.some((c) => deriveContentAccessKind(c) === 'free')
      ? heroFreeNote(heroContentKind)
      : null
  );
  const heroFilm = $derived(
    introFilm && filmPlayable
      ? {
          duration: filmDuration || null,
          posterUrl: introFilm.posterUrl ? getThumbnailUrl(introFilm.posterUrl, 'sm') : null,
          stillUrl: introFilm.posterUrl ? getThumbnailUrl(introFilm.posterUrl, 'lg') : null,
          previewUrl: introFilm.previewUrl ?? null,
        }
      : null
  );
  // The consume button opens the explore page on the kind it names when the
  // org has some of it; with no counts, or none of that kind, on everything.
  const heroConsumeHref = $derived.by(() => {
    const type = heroContentType(heroContentKind);
    return (stats?.content?.[type] ?? 0) > 0 ? `/explore?type=${type}` : '/explore';
  });
</script>

<svelte:head>
  <title>{orgName} | Revelations</title>
  <link rel="canonical" href={canonicalUrl} />
  <meta property="og:title" content={orgName} />
  {#if orgDescription}
    <meta property="og:description" content={orgDescription} />
    <meta name="description" content={orgDescription} />
  {/if}
  <meta property="og:type" content="website" />
  <meta property="og:url" content={canonicalUrl} />
  {#if logoUrl}
    <meta property="og:image" content={logoUrl} />
    <!-- LCP: the hero logo is the above-the-fold image. Preload signals
         to the browser to fetch it alongside the critical chain, not
         after the main stylesheet resolves. fetchpriority reinforces. -->
    <link rel="preload" as="image" href={logoUrl} fetchpriority="high" />
  {/if}
  <meta name="twitter:card" content={logoUrl ? 'summary_large_image' : 'summary'} />
  <meta name="twitter:title" content={orgName} />
  {#if orgDescription}
    <meta name="twitter:description" content={orgDescription} />
  {/if}
</svelte:head>

<StructuredData data={orgSchema} />

<!-- Desktop: the intro film, grown out of its chip, in whichever hero shows -->
{#snippet inlineFilm()}
  {#if introFilm && filmSrc !== null && isDesktop}
    <HeroInlineVideo
      src={filmSrc}
      renew={filmRenew}
      title={introFilm.title}
      poster={introFilm.posterUrl}
      originX={videoOriginX}
      originY={videoOriginY}
      aspect={filmAspect}
      onclose={closeFilm}
    />
  {/if}
{/snippet}

<div class="org-landing">
  {#if heroOptions}
    <!-- The purpose-first hero: only for an org with a hero purpose. -->
    <OrgHero
      options={heroOptions}
      name={orgName}
      description={heroFactFlags.hasDescription ? orgDescription : ''}
      logoUrl={heroFactFlags.hasLogo ? logoUrl : ''}
      contentKind={heroContentKind}
      spot={heroSpot}
      shelf={heroShelf}
      facts={heroFactsList}
      hrefs={{ explore: '/explore', consume: heroConsumeHref, join: '/pricing', search: '/explore' }}
      consumeNote={heroConsumeNote}
      film={heroFilm}
      filmOpen={filmInHero}
      filmPlaying={introFilm !== null && filmSrc !== null}
      following={isFollowing}
      followBusy={followLoading}
      onfilm={pressFilm}
      onfollow={handleFollowToggle}
      filmLayer={inlineFilm}
      reel={heroReel}
      bind:filmChip
    />
  {:else}
  <!-- Hero: full viewport, content anchored bottom-left, editorial -->
  <section class="hero" class:hero--video-playing={filmInHero} data-hero-root>
    <!-- Title lives OUTSIDE hero__content, out of that z-index. Its
         mix-blend-mode still cannot reach the shader canvas: the org
         layout's .org-main is a stacking context (position: relative;
         z-index: 1) and the canvas sits outside it, so the blend stays
         inside .org-main. Over a shader the title measured as its plain
         ink (Codex-hdzjw). -->
    <h1 class="hero__title">{orgName}</h1>

    <!-- Desktop: the intro film, grown out of its chip -->
    {@render inlineFilm()}

    <div class="hero__content" inert={filmInHero}>
      <!-- Logo badge -->
      {#if logoUrl}
        <div class="hero__logo-wrap">
          <img
            src={logoUrl}
            alt="{orgName} logo"
            class="hero__logo"
            loading="eager"
            fetchpriority="high"
            decoding="async"
          />
        </div>
      {/if}

      <!-- Description -->
      {#if orgDescription}
        <p class="hero__description">{orgDescription}</p>
      {/if}

      <!-- Content type + category pills -->
      {#if stats?.content?.total > 0 || feedCategories.length > 0}
        <div class="hero__pills">
          {#if stats?.content?.video > 0}
            <span class="hero__pill">{m.org_hero_video_count({ count: String(stats.content.video) })}</span>
          {/if}
          {#if stats?.content?.audio > 0}
            <span class="hero__pill">{m.org_hero_audio_count({ count: String(stats.content.audio) })}</span>
          {/if}
          {#if stats?.content?.written > 0}
            <span class="hero__pill">{m.org_hero_written_count({ count: String(stats.content.written) })}</span>
          {/if}
          {#if feedCategories.length > 0}
            <span class="hero__pills-sep"></span>
          {/if}
          {#each feedCategories as category (category.name)}
            <a href="/explore?category={encodeURIComponent(category.name)}" class="hero__pill hero__pill--category">
              {category.name}
            </a>
          {/each}
        </div>
      {/if}

      <!-- CTAs -->
      <div class="hero__actions">
        {#if user}
          <a href="/explore" class="hero__cta hero__cta--primary">{m.org_hero_browse()}</a>
          <a href="/library" class="hero__cta hero__cta--glass">{m.org_hero_my_library()}</a>
        {:else}
          <a href="/explore" class="hero__cta hero__cta--primary">{m.org_hero_explore()}</a>
          <a href="/creators" class="hero__cta hero__cta--glass">{m.org_hero_meet_creators()}</a>
        {/if}
        <button
          class="hero__cta hero__cta--glass hero__follow"
          class:hero__follow--active={isFollowing}
          onclick={handleFollowToggle}
          disabled={followLoading}
        >
          {isFollowing ? m.org_following() : m.org_follow()}
        </button>
        {#if introFilm && filmPlayable}
          <!-- The intro film's chip: a poster that carries its own contrast
               over any shader, in the row every layout already places. -->
          <button
            type="button"
            class="hero__cta hero__cta--glass hero__film"
            bind:this={filmChip}
            onclick={pressFilm}
            {@attach preloadPlayerOnIntent}
          >
            <span class="hero__film-poster" aria-hidden="true">
              {#if introFilm.posterUrl}
                <img src={getThumbnailUrl(introFilm.posterUrl, 'sm')} alt="" decoding="async" />
              {/if}
              <svg class="hero__film-mark" viewBox="0 0 16 16" fill="currentColor">
                <path d="M4 2.5L13 8L4 13.5V2.5Z" />
              </svg>
            </span>
            <span class="hero__film-text">
              {m.org_hero_watch_film()}
              {#if filmDuration}
                <span class="hero__film-duration"><span aria-hidden="true">·</span> {filmDuration}</span>
              {/if}
            </span>
          </button>
        {/if}
      </div>

      <!-- Stats — big numbers, separated by border -->
      {#if stats?.content?.total > 0}
        <div class="hero__stats">
          <div class="hero__stat">
            <span class="hero__stat-number">{stats.content.total}</span>
            <span class="hero__stat-label">{stats.content.total === 1 ? 'Item' : 'Items'}</span>
          </div>
          {#if stats.creators > 0}
            <div class="hero__stat">
              <span class="hero__stat-number">{stats.creators}</span>
              <span class="hero__stat-label">{stats.creators === 1 ? 'Creator' : 'Creators'}</span>
            </div>
          {/if}
          {#if stats.totalDurationSeconds > 0}
            <div class="hero__stat">
              <span class="hero__stat-number">{formatHours(stats.totalDurationSeconds)}</span>
              <span class="hero__stat-label">Hours</span>
            </div>
          {/if}
          {#if stats.totalViews > 0}
            <div class="hero__stat">
              <span class="hero__stat-number">{stats.totalViews.toLocaleString()}</span>
              <span class="hero__stat-label">Views</span>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </section>
  {/if}

  <div class="content-area">
  <!-- Editor's picks — contained multi-feature carousel over the creator's
       promoted portals + content (R3 ⑥: sits within the page's content column,
       not edge-to-edge).

       FIRST in the feed, directly under the hero. It is the creator's own
       curation — the one rail that says "start here" — so it leads rather than
       sitting below the catalogue rails it is meant to introduce. Everything here
       is AWAITED (`featuredJourneys` + `allContent`), so leading with it costs no
       layout shift: the carousel cannot gain slides after hydration. -->
  {#if featureItems.length > 0}
    <section class="section">
      <header class="lede">
        <p class="lede__eyebrow">Editor's picks</p>
      </header>
      <FeatureCarousel items={featureItems} ariaLabel="Editor's picks" />
    </section>
  {/if}

  <!-- Continue watching — server-backed cross-device resume rail (WP-6).
       Streamed; hidden when empty (logged-out visitors get an empty list). -->
  {#await data.continueWatching then served}
    {@const resume = withoutDismissed(
      withoutDonePractices(served, localProgress),
      localProgress
    )}
    {#if resume.length > 0}
      <section class="section section--tight">
        <header class="lede">
          <p class="lede__eyebrow">Jump back in</p>
          <div class="lede__title-row">
            <h2 class="lede__title">{m.org_continue_watching_title()}</h2>
            <a href="/library" class="lede__view-all">
              {m.org_continue_watching_view_library()}
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </header>
        <Carousel
          items={resume}
          itemMinWidth="18rem"
          gap="var(--space-4)"
          showArrows={false}
          ariaLabel={m.org_continue_watching_title()}
        >
          {#snippet renderItem(item)}
            {@const access = getLibraryDisputeState({
              accessType: item.accessType,
              organizationSlug: item.organizationSlug,
              purchaseDisputedAt: item.purchaseDisputedAt,
            })}
            <!-- A purchase paused by a payment dispute is dimmed and
                 labelled, as in the platform library (Codex-2hxff.60). -->
            <ContentCard
              variant="resume"
              shape="16:9"
              sizes={cappedSizes(82, '18rem')}
              chrome="transparent"
              id={item.id}
              title={item.title}
              thumbnail={item.thumbnail}
              contentType={item.contentType}
              duration={item.duration}
              href={buildContentUrl(page.url, {
                slug: item.slug,
                id: item.id,
                organizationSlug: item.organizationSlug,
              })}
              progress={item.progress}
              accessState={access.kind}
            />
          {/snippet}
        </Carousel>
      </section>
    {/if}
  {/await}

  <!-- Guided portals — published course-journeys for this org (Codex-oi2w4).
       Hidden only when the org has NO published portals at all.

       AWAITED, not streamed (Codex-kgrdp.23): ONE `listPublishedJourneys` read
       now serves this rail AND the featured picks above, so this array is
       already resolved when the load returns, so it needs no await block. It
       was two calls to the same endpoint — see +page.server.ts.

       Shows EVERY portal, including the ones promoted into "Editor's picks"
       below. This rail is the org's complete set of portals, so omitting the
       promoted ones made the most important portals the only ones missing from
       the place a visitor goes to see them all — and on an org with one portal,
       featuring it emptied the rail entirely. A pick appearing here as well is
       repetition by design, the same way a shop's window display also sits on
       the shelves; portals differ from featured CONTENT (which `newThisWeek`
       still de-duplicates) because there are few enough of them that the full
       set is the point. -->
  {#if data.journeys.length > 0}
    <section class="section section--tight">
      <header class="lede">
        <p class="lede__eyebrow">Go deeper</p>
        <div class="lede__title-row">
          <h2 class="lede__title">Guided portals</h2>
          <a href="/explore" class="lede__view-all">
            Explore all
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </header>
      <!-- 15rem, not the 20rem this carried when the tile was 16/9: the shared
           journey card is a 3:4 portrait now (matching the content tiles it
           shares pages with), so a 20rem track made a ~34rem-tall rail. -->
      <Carousel
        items={data.journeys}
        itemMinWidth="15rem"
        gap="var(--space-4)"
        ariaLabel="Guided portals"
      >
        {#snippet renderItem(journey)}
          <JourneyCard
            {journey}
            href={buildJourneyUrl(
              page.url,
              { slug: journey.slug, id: journey.pageId },
              { surface: 'sales' }
            )}
          />
        {/snippet}
      </Carousel>
    </section>
  {/if}

  <!-- Shared grid/carousel tile. `shape` drives the per-section aspect ratio
       (WP-7); chrome="transparent" lets a tile sit on the section background
       and earn chrome only on hover. -->
  {#snippet gridCard(c: ContentItem, shape: '16:9' | '1:1' | '3:4' | '3:2')}
    <!-- The card is its Carousel item: `flex: 0 0 min(24rem, 82vw)` in the one
         rail that renders it ("New this week"). ContentCard then scales this
         for its 3:4 crop. As `92vw` it ran past the item's 24rem cap from a
         468px viewport, to 1.54x over at 640px (Codex-kk9nv.1). -->
    <ContentCard
      variant="grid"
      {shape}
      sizes={cappedSizes(82, '24rem')}
      titleInCover
      chrome="transparent"
      id={c.id}
      title={c.title}
      thumbnail={getDisplayThumbnail(c)}
      description={c.description}
      contentType={c.contentType === 'written' ? 'article' : c.contentType}
      duration={c.mediaItem?.durationSeconds ?? null}
      creator={c.creator
        ? {
            username: c.creator.name ?? undefined,
            displayName: c.creator.name ?? undefined,
          }
        : undefined}
      href={buildContentUrl(page.url, c)}
      price={c.priceCents != null
        ? { amount: c.priceCents, currency: 'GBP' }
        : null}
      contentAccessType={deriveContentAccessKind(c)}
      included={access.isIncluded(c)}
      isFollower={access.isFollowing}
      tierName={access.getTierName(c)}
      category={c.category ?? null}
      featured={c.featured ?? false}
    />
  {/snippet}

  <!-- New this week — 3:4 portrait rail of recent items (featured excluded). -->
  {#if newThisWeek.length > 0}
    <section class="section section--tight">
      <header class="lede">
        <p class="lede__eyebrow">New</p>
        <hr class="lede__rule" aria-hidden="true" />
        <div class="lede__title-row">
          <h2 class="lede__title">New this week</h2>
          <a href="/explore?sort=newest" class="lede__view-all">
            All new <span aria-hidden="true">→</span>
          </a>
        </div>
      </header>
      <Carousel
        items={newThisWeek}
        itemMinWidth="24rem"
        gap="var(--space-4)"
        showArrows={false}
        ariaLabel="New this week"
      >
        {#snippet renderItem(c)}
          {@render gridCard(c, '3:4')}
        {/snippet}
      </Carousel>
    </section>
  {/if}

  <!-- Browse everything — the brand-chosen topic selector, type tabs and
       result head over a single uniform grid (Codex-8swlj). Controlled — it
       owns no state; the landing threads {type, category} from local state +
       handlers. A topic tap filters in place (it supersedes the old "Browse by
       topic" rail, whose taps navigated to Explore). -->
  <section class="section">
    <header class="lede">
      <p class="lede__eyebrow">The catalogue</p>
      <hr class="lede__rule" aria-hidden="true" />
      <div class="lede__title-row">
        <h2 class="lede__title">Browse everything</h2>
      </div>
    </header>
    {#if browseItems.length > 0}
      <BrowseModule
        items={browseItems}
        topics={resolvedCategories}
        topicStyle={resolveTopicsStyle(heroOverrides)}
        catalogueTotal={data.catalogueTotal}
        orgId={data.org.id}
        {toBrowseItem}
        type={activeType}
        category={activeCategory}
        onTypeChange={handleTypeChange}
        onCategoryChange={handleCategoryChange}
      />
    {:else}
      <div class="empty-state">
        <p>{m.org_no_content_yet()}</p>
      </div>
    {/if}
  </section>

  <!--
    Contributors masthead — kept as a dedicated section below the main
    feed so creator discovery remains a first-class surface. Treatment:
    magazine masthead (small-caps eyebrow, display title, hairline,
    horizontal carousel). Streamed so it doesn't delay first paint.
  -->
  <section class="section section--stacked">
    <header class="lede">
      <p class="lede__eyebrow">The Contributors</p>
      <hr class="lede__rule" aria-hidden="true" />
      <div class="lede__title-row">
        <h2 class="lede__title">{m.org_creators_preview_title()}</h2>
        {#await data.creators then creators}
          {#if (creators?.total ?? 0) > (creators?.items?.length ?? 0)}
            <a href="/creators" class="lede__view-all">
              View all {creators?.total ?? 0}
              <span aria-hidden="true">→</span>
            </a>
          {/if}
        {/await}
      </div>
    </header>

    {#await data.creators}
      <div class="creators-skeleton">
        {#each Array(4) as _, i (i)}
          <SkeletonCreatorCard />
        {/each}
      </div>
    {:then creators}
      {#if creators?.items?.length > 0}
        <Carousel
          items={creators.items}
          itemMinWidth="calc(var(--space-24) * 3)"
          gap="var(--space-6)"
          showArrows={false}
          ariaLabel={m.org_creators_preview_title()}
        >
          {#snippet renderItem(creator: typeof creators.items[number])}
            <CreatorCarouselCard
              name={creator.name}
              username={creator.username}
              avatarUrl={creator.avatarUrl}
              bio={creator.bio}
              role={creator.role}
            />
          {/snippet}
        </Carousel>
      {/if}
    {/await}
  </section>

  <!-- Subscribe CTA — quiet closing banner at the very bottom of the feed
       (R4 ⑤): moved here so it never interrupts the content flow. Pricing is
       streamed; it renders immediately and swaps "From £X/mo" in on resolve.
       The SubscribeNudge below is intentionally kept as the always-visible
       prompt. -->
  {#if shouldShowSubscribeCTA}
    {@const orgId = data.org.id}
    {@const orgDisplayName = data.org.name ?? 'us'}
    {@const previewProp =
      subscribePreview.length > 0 ? subscribePreview : undefined}
    {#await data.subscriptionPricing}
      <SubscribeCTA
        organizationId={orgId}
        orgName={orgDisplayName}
        isAuthenticated={!!user}
        previewContent={previewProp}
        totalPreviewCount={subscribePreviewTotal}
      />
    {:then pricing}
      <SubscribeCTA
        organizationId={orgId}
        orgName={orgDisplayName}
        isAuthenticated={!!user}
        startingPriceCents={pricing?.startingPriceCents}
        monthlyPriceCents={pricing?.monthlyPriceCents}
        annualPriceCents={pricing?.annualPriceCents}
        currency={pricing?.currency}
        previewContent={previewProp}
        totalPreviewCount={subscribePreviewTotal}
      />
    {:catch}
      <SubscribeCTA
        organizationId={orgId}
        orgName={orgDisplayName}
        isAuthenticated={!!user}
        previewContent={previewProp}
        totalPreviewCount={subscribePreviewTotal}
      />
    {/await}
  {/if}

  </div>
</div>

<!-- Phone: the intro film in the pop-up -->
{#if introFilm && filmSrc !== null && !isDesktop}
  <IntroVideoModal
    open={true}
    src={filmSrc}
    renew={filmRenew}
    title={introFilm.title}
    poster={introFilm.posterUrl}
    aspect={filmAspect}
    onclose={closeFilm}
  />
{/if}

<!-- The subscribe nudge, offered to the page's floating banner (the dock's
     on a phone) once the visitor has scrolled past the hero. Not offered to
     members of this org; dismissable for 4 days via the dismissalCollection. -->
{#if shouldShowSubscribeCTA && data.org?.id}
  <SubscribeNudge
    orgName={orgName}
    dismissKey={`subscribe-cta:${data.org.id}`}
  />
{/if}

<style>
  .org-landing {
    /* the band where the feed rises over the hero's foot; the hero's veil fades
       out across the same band, so the two meet without an edge */
    --landing-overlap: 250px;
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }

  /* ══════════════════════════════════════════
     HERO — full viewport, bottom-left editorial
     Brand gradient overlay guarantees text contrast
     regardless of shader brightness.
     ══════════════════════════════════════════ */
  .hero {
    position: relative;
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;

    /* Hero ink (Codex-okfrf). Every `--brand-hero-*` colour, and the white
       each falls back to, is authored for the dark ground a SHADER paints
       (preset-axes.ts HERO_INK: "the hero sits over a shader, not over
       --color-surface"). Until a shader is actually painting — no preset,
       WebGL unavailable, a renderer that fails, or the moment before one
       loads — the ground is the page itself, so the hero takes the org's
       page ink, which the brand tokens keep legible on --color-background
       in both themes. White on the parchment page measured 1.14:1.
       `--color-heading` only exists inside a branded subtree. */
    --_hero-ink: var(--color-text);
    --_hero-ink-heading: var(--color-heading, var(--color-text));
    --_hero-ink-muted: var(--color-text);
    --_hero-tint: var(--color-text);
    --_hero-glass-ink: var(--color-text);
    --_hero-glass-tint: var(--color-text);
    --_hero-title-blend: normal;
    color: var(--_hero-ink);
  }

  /* A shader is painting behind the hero. ShaderHero publishes `data-live`
     on its root once a renderer has drawn a frame the canvas shows, and
     clears it for preset 'none', a renderer that failed, or a lost context.
     So this rule matches exactly the frames that have the dark ground. The
     org's explicit hero ink wins here, with the white it was designed around
     as the fallback, unchanged for orgs with a shader. `hero-ink.test.ts`
     pins both sides of this contract.

     The canvas FADES in (ShaderHero's --transition-opacity), starting in the
     task that sets `data-live`. An instant swap would put white on a page
     that is still unpainted for the first half of the fade. Transitioning
     the ink discretely, with the fade's own duration and easing, flips it
     when the canvas crosses half opacity instead. It lives on this rule
     only, so a theme switch without a shader stays instant. */
  :global(.org-layout:has(> .shader-hero--fullpage[data-live])) .hero {
    --_hero-ink: var(--brand-hero-text, white);
    --_hero-ink-heading: var(--brand-hero-title-color, white);
    --_hero-ink-muted: var(--brand-hero-text-muted, white);
    --_hero-tint: var(--brand-hero-border-tint, white);
    --_hero-glass-ink: var(--brand-hero-glass-text, white);
    --_hero-glass-tint: var(--brand-hero-glass-tint, white);
    --_hero-title-blend: var(--brand-hero-title-blend, difference);
    transition-property: --_hero-ink, --_hero-ink-heading, --_hero-ink-muted, --_hero-tint, --_hero-glass-ink,
      --_hero-glass-tint, --_hero-title-blend;
    transition-duration: var(--duration-normal);
    transition-timing-function: var(--ease-default);
    transition-behavior: allow-discrete;
  }

  /* Registered only so the swap above can run: Chromium will not transition
     an unregistered custom property at all. `syntax: '*'` keeps each one
     parsing and inheriting exactly like an unregistered property. */
  @property --_hero-ink { syntax: '*'; inherits: true; }
  @property --_hero-ink-heading { syntax: '*'; inherits: true; }
  @property --_hero-ink-muted { syntax: '*'; inherits: true; }
  @property --_hero-tint { syntax: '*'; inherits: true; }
  @property --_hero-glass-ink { syntax: '*'; inherits: true; }
  @property --_hero-glass-tint { syntax: '*'; inherits: true; }
  @property --_hero-title-blend { syntax: '*'; inherits: true; }

  /* Bottom-weighted darken over the shader for stat/CTA legibility. Sits
     ABOVE the title (z-index 1 > title's implicit 0) so it adds contrast
     to the content block sitting at the bottom of the hero. Intentionally
     subtle — orgs WITH a shader want the shader to breathe.
     Keyed to the same painting-shader state as the hero ink, so a page
     without one (or before it appears) shows its natural background
     instead of a dark overlay under page-coloured text.
     Uses `hsl(0 0% 0% / α)` direct (same pattern as player.css) — semantic
     surface tokens flip to light in dark-theme orgs, which would invert
     the intended darkening effect. */
  :global(.org-layout:has(> .shader-hero--fullpage[data-live])) .hero::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    background: linear-gradient(
      180deg,
      transparent 0%,
      transparent 35%,
      hsl(0 0% 0% / 0.12) 55%,
      hsl(0 0% 0% / 0.38) 80%,
      hsl(0 0% 0% / 0.55) 100%
    );
  }

  .hero__content {
    position: relative;
    z-index: 3;
    width: 100%;
    max-width: var(--container-max);
    margin: 0 auto;
    padding: var(--space-8) var(--space-8) var(--space-10);
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
  }

  .hero__logo-wrap {
    display: inline-flex;
  }

  /* Sized by height; the reset's `max-width: 100%` caps the width, and a
     capped box is narrower than the logo's own proportions. `contain` draws
     the logo inside that box at its own shape: without it a wide logo
     stretched once the Scale dial outgrew the column (Codex-1g5lh.6). */
  .hero__logo {
    --_logo-base: var(--space-14);
    height: calc(var(--_logo-base) * var(--brand-hero-logo-scale, 1));
    width: auto;
    object-fit: contain;
  }

  .hero__title {
    /* No z-index, and outside hero__content. The blend below still stays
       inside .org-main's stacking context and never reaches the shader
       canvas (see the markup comment; Codex-hdzjw). */
    position: relative;
    margin: 0;
    width: 100%;
    max-width: var(--container-max);
    margin-left: auto;
    margin-right: auto;
    padding: 0 var(--space-8);
    font-family: var(--font-heading);
    font-size: clamp(3.5rem, 8vw, 8rem);
    font-weight: var(--font-bold);
    line-height: 0.95;
    letter-spacing: -0.03em;
    color: var(--_hero-ink-heading);
    mix-blend-mode: var(--_hero-title-blend);
  }

  .hero__description {
    margin: 0;
    font-size: var(--text-xl);
    line-height: var(--leading-relaxed);
    max-width: 40ch;
    color: color-mix(in srgb, var(--_hero-ink) 80%, transparent);
  }

  /* ── Content type pills ── */
  .hero__pills {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-1);
  }

  .hero__pill {
    padding: var(--space-1) var(--space-3);
    background: color-mix(in srgb, var(--_hero-tint) 15%, transparent);
    border: var(--border-width) solid color-mix(in srgb, var(--_hero-tint) 20%, transparent);
    border-radius: var(--radius-base);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    color: var(--_hero-ink);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
  }

  .hero__pill--category {
    text-decoration: none;
    text-transform: none;
    font-weight: var(--font-normal);
    letter-spacing: normal;
    color: color-mix(in srgb, var(--_hero-ink-muted) 75%, transparent);
    border-color: color-mix(in srgb, var(--_hero-tint) 15%, transparent);
    background: transparent;
    transition: color var(--duration-fast) var(--ease-default);
  }

  .hero__pill--category:hover {
    color: var(--_hero-ink);
  }

  /* Separator dot between content pills and category pills */
  .hero__pills-sep {
    width: var(--space-1);
    height: var(--space-1);
    border-radius: var(--radius-full);
    background: color-mix(in srgb, var(--_hero-tint) 40%, transparent);
  }

  /* ── CTAs ── */
  .hero__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    margin-top: var(--space-2);
  }

  .hero__cta {
    display: inline-flex;
    align-items: center;
    padding: var(--space-3) var(--space-7);
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    border-radius: var(--radius-base);
    text-decoration: none;
    transition: transform var(--duration-fast) var(--ease-default),
      box-shadow var(--duration-normal) var(--ease-default),
      opacity var(--duration-fast) var(--ease-default);
  }

  .hero__cta:hover {
    transform: translateY(-2px);
  }

  .hero__cta:active {
    transform: translateY(0);
  }

  .hero__cta--primary {
    background: var(--brand-hero-cta-bg, white);
    /* The brand mixed with black, then held at OKLCH lightness 0.5 or below:
       the mix alone fell to 2.22:1 on the white button for a white brand.
       Measured over a 4 096-colour lattice in Chrome and WebKit: every brand clears AA
       (worst 5.27:1), and no seeded org's label moves (Codex-mik4h). */
    color: var(--brand-hero-cta-text, oklch(from color-mix(in oklch, var(--color-brand-primary) 75%, black) min(l, 0.5) c h));
    box-shadow: var(--shadow-md);
  }

  .hero__cta--primary:hover {
    box-shadow: var(--shadow-xl);
  }

  .hero__cta--glass {
    background: color-mix(in srgb, var(--_hero-glass-tint) 12%, transparent);
    color: var(--_hero-glass-ink);
    border: var(--border-width) solid color-mix(in srgb, var(--_hero-glass-tint) 25%, transparent);
  }

  .hero__cta--glass:hover {
    background: color-mix(in srgb, var(--_hero-glass-tint) 20%, transparent);
    box-shadow: var(--shadow-md);
  }

  .hero__follow--active {
    background: color-mix(in srgb, var(--_hero-glass-tint) 25%, transparent);
    border-color: color-mix(in srgb, var(--_hero-glass-tint) 40%, transparent);
  }

  /* ── Intro film chip (Codex-376dl) ──
     A small poster with a play mark, as tall as the row's other buttons, so
     every layout places it as one of them. The poster brings its own dark
     ground, so the mark reads over any shader. */
  .hero__film {
    gap: var(--space-3);
    padding: var(--space-1) var(--space-6) var(--space-1) var(--space-1);
  }

  .hero__film-text {
    padding-block: var(--space-2);
  }

  .hero__film-duration {
    opacity: var(--opacity-80);
    font-weight: var(--font-medium);
    white-space: nowrap;
  }

  /* Exactly the label's box (one line and its padding), so the chip stays as
     tall as its neighbours. The height is KNOWN, not stretched: a stretched
     height arrives after the chip is measured, so the 16:9 width came too
     late, squeezed the label onto two lines, and collapsed to a sliver in a
     full-width phone button. */
  .hero__film-poster {
    position: relative;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    block-size: calc(1lh + 2 * var(--space-2));
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border-radius: calc(var(--radius-base) - var(--space-1));
    background: var(--color-neutral-900);
    color: var(--color-player-text);
  }

  .hero__film-poster img {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .hero__film-mark {
    position: relative;
    inline-size: var(--space-4);
    block-size: var(--space-4);
  }

  /* ── Hero video-playing state ──
     Fades out hero content when inline video is active.
     Title goes first (no delay), content follows (50ms stagger). */
  .hero__title,
  .hero__content {
    transition: opacity var(--duration-slow) var(--ease-out),
      transform var(--duration-slow) var(--ease-out);
  }

  .hero--video-playing .hero__title {
    opacity: 0;
    transform: translateY(var(--space-4));
    pointer-events: none;
  }

  .hero--video-playing .hero__content {
    opacity: 0;
    transform: translateY(var(--space-4));
    pointer-events: none;
    transition-delay: 50ms;
  }

  /* Reduce gradient overlay when video plays so it doesn't darken the video */
  .hero--video-playing::after {
    opacity: 0.3;
    transition: opacity var(--duration-slow) var(--ease-out);
  }

  /* ── Stats — big numbers ── */
  .hero__stats {
    display: flex;
    gap: var(--space-10);
    padding-top: var(--space-6);
    border-top: var(--border-width) solid color-mix(in srgb, var(--_hero-tint) 25%, transparent);
    margin-top: var(--space-2);
  }

  .hero__stat {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .hero__stat-number {
    font-family: var(--font-heading);
    font-size: clamp(2rem, 4vw, 3.5rem);
    font-weight: var(--font-bold);
    line-height: 1;
    letter-spacing: -0.02em;
    color: var(--_hero-ink);
  }

  .hero__stat-label {
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    text-transform: uppercase;
    letter-spacing: var(--tracking-wider);
    color: color-mix(in srgb, var(--_hero-ink-muted) 62%, transparent);
  }

  /* ══════════════════════════════════════════
     CONTENT AREA
     Overlaps hero via negative margin. Gradient background
     fades from transparent (blurred shader visible) to opaque.
     Mask fades the element in over the overlap zone so there
     is no hard edge at the hero/content boundary.
     ══════════════════════════════════════════ */
  .content-area {
    position: relative;
    z-index: 1;
    /* Pull up into hero for seamless overlap */
    margin-top: calc(var(--landing-overlap) * -1);
    padding-top: var(--landing-overlap);
    /* Blur the fixed shader behind for frosted-glass effect */
    backdrop-filter: blur(var(--blur-2xl));
    -webkit-backdrop-filter: blur(var(--blur-2xl));
    /* Gradient: lightly tinted at top, becomes opaque to match
       content-page blur density further down */
    background: linear-gradient(
      to bottom,
      color-mix(in srgb, var(--color-brand-primary) 20%, color-mix(in srgb, var(--color-background) 40%, transparent)) 0%,
      color-mix(in srgb, var(--color-background) 55%, transparent) 300px,
      color-mix(in srgb, var(--color-background) 70%, transparent) 600px,
      color-mix(in srgb, var(--color-background) 80%, transparent) 900px,
      color-mix(in srgb, var(--color-background) 88%, transparent) 1200px
    );
    /* Mask fades entire element in over the overlap zone */
    mask-image: linear-gradient(to bottom, transparent 0%, black var(--landing-overlap));
    -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black var(--landing-overlap));
  }

  /* The hero's peek (the owner's choice): a hero that stops short of the
     screen's foot (`data-peek`) hands that room to the first section's cards,
     so the section starts at the hero's foot, its label kept. Keyed on the
     hero's own mark, a sibling of this area, so no section knows of the reel
     and no root `:has()` restyles the page. With the peek off, unchanged.
     The sibling step sits inside `:global()`: the hero is a component's
     root, which Svelte cannot see as a sibling, so it dropped the rule as
     unused (css_unused_selector). The section itself stays scoped. */
  :global([data-hero-root][data-peek] ~ .content-area) > :first-child {
    padding-top: 0;
  }

  /*
    Generic page section shell — centered, gutter padding, capped at the
    project's --container-xl. Stacked sections use flex to space the header
    from the content grid below it.
  */
  .section {
    padding: var(--space-12) var(--space-6);
    max-width: var(--container-xl);
    width: 100%;
    margin: 0 auto;
  }

  .section--stacked {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    /* Contributors section is far below the fold. content-visibility: auto
       lets the browser skip its render/paint until it's scrolled near.
       contain-intrinsic-size reserves realistic space so the scroll bar
       and page layout stay stable. HTML remains in the DOM for SEO. */
    content-visibility: auto;
    contain-intrinsic-size: auto 400px;
  }

  /* ══════════════════════════════════════════
     LANDING SECTION MODIFIERS
     The redesigned landing composes its bands from self-styled
     primitives (FeatureCarousel / BrowseModule / Carousel),
     so the page only needs section-rhythm modifiers here. Per-section
     card shape + transparent-until-hover chrome is now driven by the
     ContentCard `shape`/`chrome` props (WP-7), not page-level overrides.
     ══════════════════════════════════════════ */

  /* Curated rails (continue watching, new-this-week) sit
     closer together than the default section rhythm so they read as one
     continuous discovery flow. */
  .section--tight {
    padding-block: var(--space-8);
  }

  /* Align sections with the site's 16px inline gutter on mobile so every
     row shares one vertical edge (matches explore / creators / library). */
  @media (--below-md) {
    .section {
      padding: var(--space-8) var(--space-4);
    }
  }

  /*
    .lede — shared editorial section-header used by every content block on
    the landing page. Structure (top to bottom):
      eyebrow   → small-caps contextual label
      rule      → short heavy hairline (decorative chapter mark)
      title-row → display-type section title + optional flush-right view-all
    Kept as a single component so every section on the page has the same
    editorial rhythm.
  */
  .lede {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .lede__eyebrow {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    text-transform: uppercase;
    letter-spacing: var(--tracking-wider);
    color: var(--color-text-tertiary);
  }

  .lede__rule {
    width: var(--space-10);
    height: 0;
    margin: 0;
    border: none;
    border-top: var(--border-width-thick) var(--border-style) var(--color-text-primary);
    opacity: var(--opacity-80);
  }

  .lede__title-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-4);
    flex-wrap: wrap;
  }

  .lede__title {
    margin: 0;
    font-family: var(--font-heading);
    /* Fluid display ramp anchored to typography tokens */
    font-size: clamp(var(--text-2xl), var(--_fluid-lede, 3.5vw), var(--text-4xl));
    font-weight: var(--font-bold);
    line-height: var(--leading-tight);
    letter-spacing: var(--tracking-tighter);
    color: var(--color-text-primary);
    /* Cap line length at a comfortable editorial measure */
    max-width: 32ch;
  }

  .lede__view-all {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text-secondary);
    text-decoration: none;
    white-space: nowrap;
    transition: color var(--duration-fast) var(--ease-default);
  }

  .lede__view-all:hover {
    color: var(--color-text-primary);
  }

  .lede__view-all > span {
    display: inline-block;
    transition: transform var(--duration-normal) var(--ease-out);
  }

  .lede__view-all:hover > span {
    transform: translateX(var(--space-1));
  }

  .empty-state {
    text-align: center;
    padding: var(--space-16) var(--space-4);
    color: var(--color-text-muted);
  }

  .empty-state p {
    margin: 0;
    font-size: var(--text-lg);
  }

  /* Skeleton row used while the streamed creators promise resolves.
     overflow:hidden prevents skeletons bleeding past the section edge. */
  .creators-skeleton {
    display: flex;
    gap: var(--space-5);
    overflow: hidden;
  }

  .creators-skeleton :global(> *) {
    flex: 0 0 calc(var(--space-24) * 3);
  }

  /* ══════════════════════════════════════════
     RESPONSIVE
     ══════════════════════════════════════════ */
  @media (--below-md) {
    /* Replace expensive backdrop-filter blur with higher-opacity background
       on mobile — avoids per-frame GPU blur during scroll over WebGL canvas */
    .content-area {
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
      background: linear-gradient(
        to bottom,
        color-mix(in srgb, var(--color-brand-primary) 30%, color-mix(in srgb, var(--color-background) 50%, transparent)) 0%,
        color-mix(in srgb, var(--color-background) 70%, transparent) 300px,
        color-mix(in srgb, var(--color-background) 85%, transparent) 600px,
        var(--color-background) 900px
      );
    }

    .hero__content {
      padding: var(--space-6) var(--space-5) var(--space-8);
    }

    .hero__actions {
      flex-direction: column;
      width: 100%;
    }

    .hero__cta {
      width: 100%;
      justify-content: center;
    }

    .hero__stats {
      gap: var(--space-6);
      flex-wrap: wrap;
    }
  }

  @media (--below-sm) {
    .hero {
      min-height: 115vh;
      min-height: 115dvh;
    }

    .hero__content {
      padding: var(--space-4) var(--space-4) var(--space-10);
    }

    .hero__logo {
      --_logo-base: var(--space-11);
    }

    .hero__stats {
      gap: var(--space-5);
    }
  }

  /* Skeleton shimmer is provided by the SkeletonCreatorCard primitive,
     so no page-level skeleton CSS is needed here. */

  /* ══════════════════════════════════════════
     HERO LAYOUT VARIANTS
     Driven by data-hero-layout attribute on
     .org-layout (set by the org layout component).
     Layouts control POSITIONING only — element
     visibility is controlled separately via
     data-hero-hide-* attributes.
     ══════════════════════════════════════════ */

  /* ── Centered ── */
  :global([data-hero-layout="centered"]) .hero {
    justify-content: center;
    align-items: center;
  }

  :global([data-hero-layout="centered"]) .hero__title {
    text-align: center;
  }

  :global([data-hero-layout="centered"]) .hero__content {
    align-items: center;
    text-align: center;
  }

  :global([data-hero-layout="centered"]) .hero__description {
    margin-left: auto;
    margin-right: auto;
  }

  :global([data-hero-layout="centered"]) .hero__pills {
    justify-content: center;
  }

  :global([data-hero-layout="centered"]) .hero__actions {
    justify-content: center;
  }

  :global([data-hero-layout="centered"]) .hero__stats {
    justify-content: center;
  }

  /* ── Logo Hero ── positioning: centered, enlarged logo */
  :global([data-hero-layout="logo-hero"]) .hero {
    justify-content: center;
    align-items: center;
  }

  :global([data-hero-layout="logo-hero"]) .hero__title {
    text-align: center;
  }

  :global([data-hero-layout="logo-hero"]) .hero__content {
    align-items: center;
    text-align: center;
  }

  /* 192px × density × Scale from md up (--space-32 below md), never more
     than 45% of the screen height, so a high Scale cannot push the actions
     and stats below the first screen. */
  :global([data-hero-layout="logo-hero"]) .hero__logo {
    --_logo-base: var(--space-48);
    max-height: 45svh;
  }

  :global([data-hero-layout="logo-hero"]) .hero__description {
    margin-left: auto;
    margin-right: auto;
  }

  :global([data-hero-layout="logo-hero"]) .hero__pills {
    justify-content: center;
  }

  :global([data-hero-layout="logo-hero"]) .hero__actions {
    justify-content: center;
  }

  :global([data-hero-layout="logo-hero"]) .hero__stats {
    justify-content: center;
  }

  /* ── Minimal ── positioning: title centered large, CTAs at bottom */
  :global([data-hero-layout="minimal"]) .hero {
    justify-content: center;
    align-items: center;
  }

  :global([data-hero-layout="minimal"]) .hero__title {
    text-align: center;
    font-size: clamp(4rem, 10vw, 10rem);
  }

  :global([data-hero-layout="minimal"]) .hero__content {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    max-width: var(--container-max);
    margin: 0 auto;
    padding: var(--space-8);
    align-items: center;
  }

  :global([data-hero-layout="minimal"]) .hero__pills {
    justify-content: center;
  }

  :global([data-hero-layout="minimal"]) .hero__actions {
    justify-content: center;
  }

  :global([data-hero-layout="minimal"]) .hero__stats {
    justify-content: center;
  }

  /* ── Split ── restrained luxury: content left half, canvas right half.
     padding-right reserves the right portion for the shader to breathe —
     no markup changes, no centring overrides. The title block keeps its
     container-centred alignment; its text simply wraps at 50%. */
  :global([data-hero-layout="split"]) .hero__title,
  :global([data-hero-layout="split"]) .hero__content {
    padding-right: 50%;
  }

  /* ── Magazine ── stats lifted to top-right as a vertical masthead.
     Title stays bottom-left classic. Description picks up small-caps
     treatment for a print-editorial feel.

     Making `.hero__content` static lets the stats' absolute positioning
     escape to `.hero` (the hero viewport) rather than anchoring to the
     bottom-aligned content column. */
  :global([data-hero-layout="magazine"]) .hero__content {
    position: static;
  }

  :global([data-hero-layout="magazine"]) .hero__stats {
    position: absolute;
    top: var(--space-10);
    right: var(--space-8);
    flex-direction: column;
    align-items: flex-end;
    text-align: right;
    gap: var(--space-5);
    border-top: none;
    border-right: var(--border-width) solid
      color-mix(in srgb, var(--_hero-tint) 30%, transparent);
    padding-top: 0;
    padding-right: var(--space-5);
    margin-top: 0;
    z-index: 3;
  }

  :global([data-hero-layout="magazine"]) .hero__stat-number {
    font-size: clamp(1.5rem, 2.5vw, 2.25rem);
  }

  :global([data-hero-layout="magazine"]) .hero__description {
    font-variant-caps: all-small-caps;
    letter-spacing: var(--tracking-wider);
    font-size: var(--text-base);
  }

  /* ── Asymmetric ── title top-right, content bottom-left.

     Title is absolutely positioned at the top so toggling it off never
     affects content's flex-end position. A previous version used
     `justify-content: space-between` on `.hero`, which reflowed the
     sole remaining flex item (content) to the top when the title was
     hidden — the exact "things jump to the top" bug. */
  :global([data-hero-layout="asymmetric"]) .hero__title {
    position: absolute;
    top: var(--space-10);
    left: 0;
    right: 0;
    text-align: right;
    margin-top: 0;
  }

  /* ── Portrait ── everything right-aligned in a narrow right column.
     Mirror of default with text-align: right. Narrow via padding-left. */
  :global([data-hero-layout="portrait"]) .hero__title {
    text-align: right;
    padding-left: 55%;
  }

  :global([data-hero-layout="portrait"]) .hero__content {
    align-items: flex-end;
    text-align: right;
    padding-left: 55%;
  }

  :global([data-hero-layout="portrait"]) .hero__description {
    margin-left: auto;
  }

  :global([data-hero-layout="portrait"]) .hero__pills,
  :global([data-hero-layout="portrait"]) .hero__actions,
  :global([data-hero-layout="portrait"]) .hero__stats {
    justify-content: flex-end;
  }

  /* ── Gallery ── museum/cinema: huge title centred at top, content
     flows horizontally as a single strip at the bottom (row-wrap).

     Same fix as asymmetric — title absolutely positioned at the top
     so hiding it never shifts the content strip upward. */
  :global([data-hero-layout="gallery"]) .hero__title {
    position: absolute;
    top: var(--space-12);
    left: 0;
    right: 0;
    text-align: center;
    font-size: clamp(4rem, 10vw, 9rem);
    margin-top: 0;
  }

  :global([data-hero-layout="gallery"]) .hero__content {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-8);
  }

  :global([data-hero-layout="gallery"]) .hero__description {
    max-width: 30ch;
    margin: 0;
  }

  :global([data-hero-layout="gallery"]) .hero__stats {
    border-top: none;
    padding-top: 0;
    margin-top: 0;
    gap: var(--space-6);
  }

  :global([data-hero-layout="gallery"]) .hero__stat-number {
    font-size: clamp(1.5rem, 2.5vw, 2.25rem);
  }

  /* ── Stacked ── Swiss typographic: one word per line.
     `word-spacing: 100vw` is the classic CSS-only trick to force each
     word onto its own line without touching markup. */
  :global([data-hero-layout="stacked"]) .hero__title {
    word-spacing: 100vw;
    line-height: 0.9;
    font-size: clamp(3rem, 7vw, 6.5rem);
  }

  /* ══════════════════════════════════════════
     HERO ENTRANCE ANIMATIONS
     Staggered choreography on initial mount.

     Title uses `clip-path` (not opacity/transform). Its blend never
     reaches the shader canvas during the reveal or after it:
     .org-main's stacking context confines it (Codex-hdzjw).

     Content children use opacity + translateY (they have no blend-mode
     dependency). Reduced-motion is handled globally by motion.css — it
     collapses every duration to 0.01ms, so these animations vanish
     automatically for users who have the preference set.
     ══════════════════════════════════════════ */
  @keyframes hero-title-reveal {
    from { clip-path: inset(0 0 100% 0); }
    to { clip-path: inset(0 0 0 0); }
  }

  @keyframes hero-rise {
    from {
      opacity: 0;
      transform: translateY(var(--space-4));
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .hero__title {
    animation: hero-title-reveal var(--duration-slower) var(--ease-smooth) backwards;
  }

  .hero__logo-wrap,
  .hero__description,
  .hero__pills,
  .hero__actions,
  .hero__stats {
    animation: hero-rise var(--duration-slower) var(--ease-smooth) backwards;
  }

  .hero__logo-wrap { animation-delay: 150ms; }
  .hero__description { animation-delay: 250ms; }
  .hero__pills { animation-delay: 350ms; }
  .hero__actions { animation-delay: 450ms; }
  .hero__stats { animation-delay: 550ms; }

  /* When the hero switches to video-playing mode we want the existing
     fade-out transition to own the animation — not the entrance keyframes.
     Setting `animation: none` on the playing state cedes control to the
     transition property already defined on .hero__title / .hero__content. */
  .hero--video-playing .hero__title,
  .hero--video-playing .hero__logo-wrap,
  .hero--video-playing .hero__description,
  .hero--video-playing .hero__pills,
  .hero--video-playing .hero__actions,
  .hero--video-playing .hero__stats {
    animation: none;
  }

  /* ── Layout mobile overrides ── */
  @media (--below-md) {
    :global([data-hero-layout="centered"]) .hero__actions,
    :global([data-hero-layout="logo-hero"]) .hero__actions,
    :global([data-hero-layout="minimal"]) .hero__actions,
    :global([data-hero-layout="split"]) .hero__actions,
    :global([data-hero-layout="magazine"]) .hero__actions,
    :global([data-hero-layout="asymmetric"]) .hero__actions,
    :global([data-hero-layout="portrait"]) .hero__actions,
    :global([data-hero-layout="gallery"]) .hero__actions,
    :global([data-hero-layout="stacked"]) .hero__actions {
      flex-direction: column;
      width: 100%;
    }

    :global([data-hero-layout="logo-hero"]) .hero__logo {
      --_logo-base: var(--space-32);
    }

    /* Collapse asymmetric splits on mobile — not enough horizontal room
       for the padding-reserved empty halves to feel intentional. */
    :global([data-hero-layout="split"]) .hero__title,
    :global([data-hero-layout="split"]) .hero__content,
    :global([data-hero-layout="portrait"]) .hero__title,
    :global([data-hero-layout="portrait"]) .hero__content {
      padding-right: var(--space-5);
      padding-left: var(--space-5);
    }

    :global([data-hero-layout="portrait"]) .hero__title,
    :global([data-hero-layout="portrait"]) .hero__content {
      text-align: left;
      align-items: flex-start;
    }

    :global([data-hero-layout="portrait"]) .hero__pills,
    :global([data-hero-layout="portrait"]) .hero__actions,
    :global([data-hero-layout="portrait"]) .hero__stats {
      justify-content: flex-start;
    }

    /* Magazine stats: re-flow inline at the bottom on mobile */
    :global([data-hero-layout="magazine"]) .hero__stats {
      position: static;
      flex-direction: row;
      align-items: flex-start;
      text-align: left;
      border-right: none;
      border-top: var(--border-width) solid
        color-mix(in srgb, var(--_hero-tint) 25%, transparent);
      padding-top: var(--space-6);
      padding-right: 0;
      margin-top: var(--space-2);
    }

    /* Gallery: drop the horizontal content strip back to column flow */
    :global([data-hero-layout="gallery"]) .hero__content {
      flex-direction: column;
      align-items: flex-start;
    }

    :global([data-hero-layout="asymmetric"]) .hero__title {
      text-align: left;
    }
  }

  /* ══════════════════════════════════════════
     HERO ELEMENT VISIBILITY
     Individual element toggles — independent of
     layout. Driven by data-hero-hide-* attributes
     on .org-layout.
     ══════════════════════════════════════════ */

  :global([data-hero-hide-stats]) .hero__stats {
    display: none;
  }

  :global([data-hero-hide-pills]) .hero__pills {
    display: none;
  }

  :global([data-hero-hide-description]) .hero__description {
    display: none;
  }

  :global([data-hero-hide-logo]) .hero__logo-wrap {
    display: none;
  }

  /* Title sr-only: visually hidden but stays in DOM for SEO/a11y */
  :global([data-hero-hide-title]) .hero__title {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border-width: 0;
  }
</style>
