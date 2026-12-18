<!--
  @component ContentDetailView

  Shared content detail view used by both org and creator content detail pages.
  Handles player/preview rendering, metadata display, a single-gate CTA chain,
  "What you'll get" benefits, and the written-article body. The related-content
  grid is rendered by the page wrappers via the shared RelatedContent component.

  The purchase form and creator attribution are passed as snippets to allow
  page-specific customization (form actions, creator link styling).

  @prop {ContentWithRelations} content - The content item with all relations
  @prop {string | null} contentBodyHtml - Rendered HTML for written content body
  @prop {boolean} hasAccess - Whether the current user has full access
  @prop {string | null} streamingUrl - HLS streaming URL (null if no access)
  @prop {object | null} progress - Playback progress data
  @prop {boolean} isAuthenticated - Whether the user is logged in
  @prop {{ sessionUrl?: string; checkoutError?: string; info?: string; alreadyOwned?: boolean; retryCount?: number } | null} formResult - Form action result
  @prop {string} creatorName - Display name for the creator
  @prop {string} titleSuffix - Suffix for the page title
  @prop {Snippet} [creatorAttribution] - Custom creator attribution line
  @prop {Snippet} [purchaseForm] - Purchase form with use:enhance
  @prop {boolean} [preview] - The studio's preview of the creator's own piece: no progress, nothing for search engines
  @prop {Snippet} [player] - Played in the player's place (the preview's own); the content players never mount
-->
<script lang="ts">
  import {
    getShareImage,
    getThumbnailDimensions,
    getThumbnailSrcset,
    getThumbnailUrl,
  } from '$lib/utils/image';
  import { getDisplayThumbnail } from '$lib/utils/thumbnail';
  import type { Snippet } from 'svelte';
  import { page } from '$app/state';
  import { browser } from '$app/environment';
  import { invalidate } from '$app/navigation';
  import { couldNotReach } from '$lib/utils/could-not-reach';
  import * as m from '$paraglide/messages';
  // PreviewPlayer must stay statically imported: it imports from
  // $lib/remote/checkout.remote, and SvelteKit's experimental remote
  // functions plugin can't resolve *.remote.ts through a dynamic
  // import boundary (Expected to find metadata for remote file).
  // VideoPlayer and AudioPlayer are heavy but don't touch remote
  // files, so they're dynamically loaded further down.
  import {
    PreviewPlayer,
    deriveAccessState,
    describePreviewEnd,
  } from '$lib/components/player';
  import SubscribeButton from '$lib/components/subscription/SubscribeButton.svelte';
  import {
    formatPrice,
    formatDurationHuman,
    formatSentenceDate,
    readingSeconds,
  } from '$lib/utils/format';
  import { supportMailto } from '$lib/utils/support-mailto';
  import { PriceBadge } from '$lib/components/ui/PriceBadge';
  import {
    LockIcon,
    CheckIcon,
    XIcon,
    PlayIcon,
    LibraryIcon,
  } from '$lib/components/ui/Icon';
  import { Alert } from '$lib/components/ui';
  import { AccessRevokedOverlay } from '$lib/components/AccessRevokedOverlay';
  import type {
    AccessRevocationReason,
    ContentHeld,
  } from '$lib/server/content-detail';
  import ProseContent from '$lib/components/editor/ProseContent.svelte';
  import { StructuredData } from '$lib/components/seo';
  import { toast } from '$lib/components/ui/Toast';
  import { followingStore } from '$lib/client/following.svelte';
  import { followOrganization } from '$lib/remote/org.remote';
  import { MediaLiveRegion } from '$lib/components/media-a11y';
  import { extractPlainText } from '@codex/validation/pure';
  import { canBeSold } from '@codex/constants';
  import { updateLocalProgress } from '$lib/collections/progress';
  import PlayerStage from '$lib/components/player/PlayerStage.svelte';
  import type { SavedItem } from '@codex/access';
  import PieceAbout from '$lib/components/piece/PieceAbout.svelte';
  import PieceActions from '$lib/components/piece/PieceActions.svelte';
  import { kindLine, resumeSeconds } from '$lib/piece/piece-page';
  import {
    hasPlayerHost,
    type PieceStream,
    type PlayablePiece,
  } from '$lib/components/player/global-player.svelte';
  import type { CatalogueHiddenField, ContentWithRelations } from '$lib/types';
  import {
    describePlanPaywall,
    planPaywallCopy,
    type PendingPlan,
    type PlanListStatus,
    type PlanOption,
    type ViewerPlan,
  } from '$lib/utils/plan-label';

  /**
   * The media item fields this view reads. The public content API sends the
   * first three and nothing else (Codex-ve5eh): R2 keys are resolved to CDN
   * URLs on the server, and the rest of the media_items row stays there.
   *
   * `captions` is the list of `<track>` entries forwarded to VideoPlayer (Ref 05 §Media
   * Elements §2). Back-end delivery is pending but the prop wiring + empty-array default
   * below mean captions flow through automatically the moment the API starts emitting them.
   */
  type CaptionTrack = {
    src: string;
    srclang: string;
    label: string;
    default?: boolean;
  };
  type ContentDetailMedia = {
    durationSeconds?: number | null;
    thumbnailUrl?: string | null;
    hlsPreviewUrl?: string | null;
    captions?: CaptionTrack[] | null;
  };
  // No `organization`: this view never reads it, and the public API sends
  // only four of its fields (Codex-567de).
  // No `CatalogueHiddenField`: the public and browse lists never send them.
  type ContentDetail = Omit<
    ContentWithRelations,
    'mediaItem' | 'organization' | CatalogueHiddenField
  > & {
    mediaItem?: ContentDetailMedia | null;
  };

  /**
   * Form action result shape. Codex-mmju5: `info` + `alreadyOwned` carry the
   * 409 happy-path ("you already own this") so it renders as an info banner
   * with a Play-now CTA rather than a red error. `retryCount` drives the
   * 3-attempt escalation copy (Codex-8aibi).
   */
  type FormResult = {
    sessionUrl?: string;
    checkoutError?: string;
    info?: string;
    alreadyOwned?: boolean;
    retryCount?: number;
  };

  interface Props {
    content: ContentDetail;
    contentBodyHtml: string | null;
    hasAccess: boolean;
    streamingUrl: string | null;
    waveformUrl?: string | null;
    /**
     * HLS quality variants that finished transcoding for this content's
     * media item (e.g. `['1080p', '720p', '480p', '360p']`). Null when the
     * stream has no variant manifest (written content, pre-transcode, legacy
     * items). Forwarded to `VideoPlayer` to populate its quality menu.
     */
    readyVariants?: string[] | null;
    /**
     * ISO 8601 expiry of the signed streaming URL. Forwarded through to the
     * player so it can pre-emptively refresh before the URL dies (Codex-1ywzr).
     * The component itself doesn't consume it — we just forward it to children
     * without mutation.
     */
    streamingExpiresAt?: string | null;
    progress: {
      positionSeconds: number;
      durationSeconds: number;
      completed: boolean;
    } | null;
    isAuthenticated: boolean;
    formResult: FormResult | null;
    creatorName: string;
    titleSuffix: string;
    /** Whether this content requires a subscription tier */
    requiresSubscription?: boolean;
    /** Whether the user has an active subscription to this org */
    hasSubscription?: boolean;
    /** Whether the user's tier is high enough for this content */
    subscriptionCoversContent?: boolean;
    /**
     * Plan access (Codex-2hxff.91): the org's active plans and the viewer's
     * own plan, so the paywall names every plan that includes this item, with
     * its price and when a move would start (owner decision U9). Omitted, no
     * plan is named.
     */
    plans?: {
      tiers: readonly PlanOption[];
      status: PlanListStatus;
      currentPlan: ViewerPlan | null;
      currentPeriodEnd: string | null;
      /**
       * Where the viewer's waiting move to a cheaper plan goes
       * (Codex-2hxff.16): the paywall says when an item in it opens.
       */
      pendingPlan?: PendingPlan | null;
    };
    /** True while the access check is still resolving (skeleton state) */
    accessLoading?: boolean;
    /**
     * Reason the user's previously-granted access was revoked — drives the
     * contextual `AccessRevokedOverlay` over the player (Codex-zdf2u).
     * Null on grant, generic 403, or any non-revocation denial.
     */
    revocationReason?: AccessRevocationReason | null;
    /**
     * The access check failed without a verdict (network, 5xx, timeout). The
     * lock and the gate say so and ask for a refresh rather than naming a
     * paywall nobody confirmed (Codex-h3ipg).
     */
    accessCheckFailed?: boolean;
    /**
     * Called after the user successfully reactivates their subscription from
     * the overlay. Wire this to an `invalidate()` so the server load reruns
     * and either grants access or surfaces the next gate.
     */
    onaccessrestored?: () => void;
    /**
     * Journey cross-link (Codex-2pryk.3.10). When this content is a practice in
     * a PUBLISHED course, the resolved course title + sales-page href. Drives
     * the breadcrumb signpost (F19), the "part of a journey" context, and the
     * free-content upsell (F20). Null / omitted → no journey chrome renders, so
     * the creator content page (which never passes it) is unaffected.
     */
    journeyLink?: { title: string; salesHref: string } | null;
    /**
     * The piece look: the course read has not landed, so whether the piece is
     * in a portal is not known yet. Its crumb (the portal, else the topic)
     * keeps its line and waits.
     */
    journeyPending?: boolean;
    /**
     * Set when this item is no longer on sale but the reader still has it
     * (Codex-ov2ii): how they hold it. Drives the note above the item, the
     * badge, and keeps every purchase offer off the page.
     */
    withdrawnHeld?: ContentHeld | null;
    /**
     * The piece has stored text that failed to render (logged server-side).
     * Shown as a note in the body's place, never as a page with no body
     * (Codex-uuz1g).
     */
    contentBodyUnavailable?: boolean;
    creatorAttribution?: Snippet;
    purchaseForm?: Snippet;
    /**
     * The studio's preview of the creator's own piece, perhaps a draft
     * (Codex-a6ofh.2.11). It saves no reading progress, and gives search
     * engines nothing: noindex, no share tags, no structured data, and no
     * canonical address (a draft has none).
     */
    preview?: boolean;
    /**
     * Played in the player's place: the preview's own player, on the
     * creator's preview token. VideoPlayer and AudioPlayer, which save
     * progress under the piece and renew through its stream, never mount.
     */
    player?: Snippet;
    /**
     * The org's piece page (Codex-4mxee.9.2; prototype H): `piece` draws it
     * as H's page. Left out, today's page (a creator's, a practice's, the
     * studio's preview).
     */
    look?: 'page' | 'piece';
    /** The piece look: who made it, under the title. */
    maker?: Snippet;
    /** The piece look: every portal it is part of, after About. */
    portals?: Snippet;
    /** The piece look: Up next and More, beside the piece on a wide page. */
    aside?: Snippet;
    /** The piece look: the maker's line about themselves, in About opened. */
    bio?: { name: string; text: string } | null;
    /** The piece look: what Save keeps; null without a Saved (signed out). */
    save?: SavedItem['content'] | null;
    /** The piece look: its topic, after its kind and length ("in Ritual"), linked to the topic's page. */
    topic?: { name: string; href: string } | null;
  }

  const {
    content,
    contentBodyHtml,
    hasAccess,
    streamingUrl,
    waveformUrl,
    readyVariants = null,
    streamingExpiresAt,
    progress,
    isAuthenticated,
    formResult,
    creatorName,
    titleSuffix,
    requiresSubscription,
    hasSubscription,
    subscriptionCoversContent,
    plans = {
      tiers: [],
      status: 'failed',
      currentPlan: null,
      currentPeriodEnd: null,
    },
    accessLoading = false,
    revocationReason = null,
    accessCheckFailed = false,
    onaccessrestored,
    journeyLink = null,
    journeyPending = false,
    withdrawnHeld = null,
    contentBodyUnavailable = false,
    creatorAttribution,
    purchaseForm,
    preview = false,
    player,
    look = 'page',
    maker,
    portals,
    aside,
    bio = null,
    save = null,
    topic = null,
  }: Props = $props();

  // Show the overlay only when the user lost access they previously had —
  // never for first-time paywall encounters (those render the purchase /
  // subscribe gates below). A non-null revocation reason is the signal.
  const showRevokedOverlay = $derived(!hasAccess && !!revocationReason);
  // An open payment dispute pauses access (Codex-2hxff.60). There is nothing
  // to buy or subscribe to until it is settled, so it takes the gate slot.
  const disputeReason = $derived(
    !hasAccess &&
      (revocationReason === 'purchase_dispute' ||
        revocationReason === 'subscription_dispute')
      ? revocationReason
      : null
  );

  // Checkout-error dismiss state (Codex-8aibi). Resets whenever a fresh
  // formResult identity lands, so a new error shows even if the previous
  // one was dismissed.
  let errorDismissed = $state(false);
  let lastResultSeen: FormResult | null = null;
  $effect(() => {
    if (formResult !== lastResultSeen) {
      errorDismissed = false;
      lastResultSeen = formResult;
    }
  });

  function displayPrice(cents: number | null): string {
    if (!cents) return m.content_price_free();
    return formatPrice(cents);
  }

  let cinemaMode = $state(false);

  const contentTypeBadge = $derived(
    content.contentType === 'video'
      ? m.content_type_video()
      : content.contentType === 'audio'
        ? m.content_type_audio()
        : m.content_type_article()
  );

  const description = $derived(extractPlainText(content.description));

  /**
   * Short description — first sentence or first ~160 chars, whichever is
   * shorter. Lifted above the gate CTAs so browsers see what the content is
   * about BEFORE the sales pitch. Codex-8i22f.
   */
  const shortDescription = $derived.by<string | null>(() => {
    if (!description) return null;
    if (description.length <= 160) return description;
    const firstSentenceEnd = description.search(/[.!?](\s|$)/);
    if (firstSentenceEnd > 0 && firstSentenceEnd < 200) {
      return description.slice(0, firstSentenceEnd + 1);
    }
    // Fallback: hard-cut at word boundary near 160 chars.
    const cut = description.slice(0, 160);
    const lastSpace = cut.lastIndexOf(' ');
    return (lastSpace > 100 ? cut.slice(0, lastSpace) : cut) + '…';
  });

  /** When description is short enough to fit entirely in the lede above, skip
   *  the full "About" section below to avoid duplicate copy. */
  const descriptionFullyShownAbove = $derived(
    !!description && description.length <= 160
  );

  const thumbnailUrl = $derived(getDisplayThumbnail(content) ?? undefined);

  const thumbnailSrcset = $derived(
    thumbnailUrl ? getThumbnailSrcset(thumbnailUrl) : ''
  );
  const thumbnailSize = $derived(getThumbnailDimensions(thumbnailUrl));
  /**
   * The thumbnail is this page's picture, drawn across the column: 960px less
   * its 1rem gutters (Codex-kk9nv.3). The audio card offers every stored file
   * so the browser fetches the one the column needs. The card is also at least
   * 12rem tall (`--player-height-audio`) and the picture covers it, so where
   * the column is narrower than the picture's shape (a phone, a wide picture)
   * it is drawn as wide as that height times its ratio. A picture whose size
   * is unknown is taken as 16:9, as FeatureCarousel's slides are. The wider
   * of the two is written as the viewport width where they meet, since
   * Safari before 26.4 ignores max() in `sizes`.
   */
  const previewSizes = $derived.by(() => {
    const ratio = thumbnailSize
      ? thumbnailSize.width / thumbnailSize.height
      : 16 / 9;
    const covered = Math.round(12 * ratio * 100) / 100;
    const meet = Math.round((covered + 2) * 100) / 100;
    return `(min-width: 60rem) ${Math.max(58, covered)}rem, (min-width: ${meet}rem) calc(100vw - 2rem), ${covered}rem`;
  });
  /**
   * The largest file there is: xl when the address records the picture's
   * size, else lg. A `<video poster>` takes ONE URL and the preview player
   * renders on the server, so a video page draws this one file everywhere
   * (poster, preview images, preload) and never fetches two.
   */
  const largestThumbnailUrl = $derived(
    thumbnailUrl ? getThumbnailUrl(thumbnailUrl, 'xl') : undefined
  );
  const isVideo = $derived(content.contentType === 'video');
  /** og:image: the largest file, with its size when the address records it. */
  const shareImage = $derived(thumbnailUrl ? getShareImage(thumbnailUrl) : null);
  /** The audio player draws its poster blurred, or at 48px: `sm` covers both. */
  const audioPosterUrl = $derived(
    thumbnailUrl ? getThumbnailUrl(thumbnailUrl, 'sm') : undefined
  );
  /**
   * The file the head preloads (LCP): the one this page will certainly draw,
   * or nothing. An article draws no thumbnail, and an audio page whose access
   * is still loading may become either the player (sm) or the card (srcset).
   */
  const heroPreload = $derived.by(():
    | { href: string | undefined; srcset?: string; sizes?: string }
    | null => {
    if (!thumbnailUrl) return null;
    if (isVideo) return { href: largestThumbnailUrl };
    if (content.contentType !== 'audio' || accessLoading) return null;
    if (hasAccess && streamingUrl) return { href: audioPosterUrl };
    return {
      href: thumbnailUrl,
      srcset: thumbnailSrcset || undefined,
      sizes: thumbnailSrcset ? previewSizes : undefined,
    };
  });
  const duration = $derived(content.mediaItem?.durationSeconds ?? 0);
  const priceCents = $derived(content.priceCents ?? null);
  const isPaid = $derived(!!priceCents && priceCents > 0);
  const isFree = $derived(!priceCents || priceCents === 0);
  // Buy is offered only when a purchase would open the content
  // (Codex-2hxff.14). A price alone is not enough: course-only, team-only and
  // followers-only content ignore a purchase, so the buyer paid and got nothing.
  // Nor is an item withdrawn from sale (Codex-ov2ii), even if a later access
  // refresh comes back denied.
  const isSellable = $derived(!withdrawnHeld && canBeSold(content));

  /** The second sentence of the withdrawn note: how the reader holds it. */
  function withdrawnNoteDetail(held: ContentHeld): string {
    switch (held.by) {
      case 'purchase':
        return m.content_detail_withdrawn_purchase();
      case 'course':
        return m.content_detail_withdrawn_course();
      case 'subscription':
        return m.content_detail_withdrawn_subscription({
          date: formatSentenceDate(held.until),
        });
      case 'entitlement':
        return m.content_detail_withdrawn_entitlement();
    }
  }
  /**
   * The paywall's plan case (Codex-2hxff.91): which plans include the item,
   * named and priced, or `closed` when no plan anyone can join includes it.
   * `includedInTierIds` absent (an older content-api) names no plan and is
   * never read as closed.
   */
  const planPaywall = $derived(
    describePlanPaywall({
      includedInTierIds: content.includedInTierIds ?? null,
      tiers: plans.tiers,
      tiersStatus: plans.status,
      currentPlan: hasSubscription ? plans.currentPlan : null,
      currentPeriodEnd: plans.currentPeriodEnd,
      pendingPlan: hasSubscription ? (plans.pendingPlan ?? null) : null,
    })
  );
  const planCopy = $derived(planPaywallCopy(planPaywall, formatSentenceDate));
  /**
   * A plan can still open it. A closed item (gated, no plan anyone can join)
   * WITH a price is sold like any paid item, with no subscribe option; one
   * WITHOUT a price is "Not available right now" (owner decision U11).
   */
  const subscriptionPathOpen = $derived(
    !!requiresSubscription && planPaywall.kind !== 'closed'
  );
  const needsPurchase = $derived(
    !hasAccess && isSellable && !subscriptionPathOpen
  );
  const isClosed = $derived(
    !hasAccess &&
      !!requiresSubscription &&
      planPaywall.kind === 'closed' &&
      !isSellable
  );
  /** Pricing, with the item marked on each plan card (owner decision U10). */
  const pricingHref = $derived(
    `/pricing?for=${encodeURIComponent(content.slug)}&returnTo=${encodeURIComponent(page.url.pathname)}`
  );
  // A priced practice that only opens inside its course gets a plain note in
  // place of Buy, like the team-only one.
  const isCourseOnly = $derived(
    !hasAccess && content.courseOnly === true && isPaid
  );
  const needsSubscription = $derived(
    !hasAccess && subscriptionPathOpen && !subscriptionCoversContent
  );
  const isFollowersOnly = $derived(
    !hasAccess && content.isFollowerGated === true
  );
  const isTeamOnly = $derived(
    !hasAccess && content.isTeamOnly === true
  );

  // Follow state — read from the localStorage-backed store hydrated by the
  // org layout on mount. `$derived` makes the button reactive to optimistic
  // updates without a page reload.
  const isAlreadyFollowing = $derived(
    content.organizationId
      ? followingStore.get(content.organizationId)
      : false
  );
  let followInFlight = $state(false);

  async function handleFollow() {
    const orgId = content.organizationId;
    if (!orgId || followInFlight) return;
    followInFlight = true;
    // Optimistic update — flips the button to "Following" immediately.
    // The server load then re-runs, re-awaits the access check, and the
    // body HTML lands in the payload this time — so the article unlocks
    // without a manual refresh. `'app:auth'` is the narrowest dep the
    // content-detail load declares (see onaccessrestored for the revoke
    // counterpart). Writing to `followingStore` only flips the button copy;
    // it's the invalidate() that triggers the body to render.
    followingStore.set(orgId, true);
    try {
      await followOrganization(orgId);
      await invalidate('app:auth');
    } catch (error) {
      followingStore.set(orgId, false);
      toast.error(
        m.org_follow(),
        couldNotReach(error)
          ? m.offline_could_not_reach()
          : error instanceof Error
            ? error.message
            : undefined
      );
    } finally {
      followInFlight = false;
    }
  }

  const previewUrl = $derived(content.mediaItem?.hlsPreviewUrl ?? undefined);
  const accessState = $derived(
    deriveAccessState({
      hasAccess,
      hasPreview: !!previewUrl,
      isAuthenticated,
      requiresSubscription: subscriptionPathOpen,
      hasSubscription,
      subscriptionCoversContent,
    })
  );

  /**
   * Live-region announcement for screen readers when the access state flips
   * (unlock, preview start, locked, loading). Short and polite — AT will
   * announce on every change without being disruptive. Codex-jo819 O3.
   */
  const accessAnnouncement = $derived.by<string>(() => {
    // A preview's access never changes: nothing to announce.
    if (accessLoading || preview) return '';
    if (disputeReason) return 'Access paused.';
    if (accessState.status === 'unlocked') return 'Content unlocked.';
    if (accessState.status === 'preview') return 'Preview playing.';
    if (accessState.status === 'locked') {
      if (accessCheckFailed) return 'Could not check access.';
      if (isFollowersOnly) return 'Follow to unlock this content.';
      if (isTeamOnly) return 'Team-only content.';
      if (isCourseOnly) return 'Part of a course.';
      if (isClosed) return m.unavailable_cta_title();
      if (needsSubscription) return 'Subscription required.';
      if (!isAuthenticated) return 'Sign in required.';
      return needsPurchase ? 'Purchase required.' : 'Access required.';
    }
    return '';
  });

  // Content-type-aware primary benefit
  const primaryBenefit = $derived(
    content.contentType === 'video'
      ? m.content_detail_benefit_hd_video()
      : content.contentType === 'audio'
        ? m.content_detail_benefit_hq_audio()
        : m.content_detail_benefit_full_article()
  );

  // Free content shown to an unauthenticated visitor: the body is already
  // readable (server-side policy) but the media stream still needs a signed
  // URL, which needs auth. Swap the "Purchase to watch" lock copy for a
  // sign-in prompt so we don't claim there's a paywall where there isn't.
  const isFreeSigninPrompt = $derived(isFree && !isAuthenticated);
  const isAudio = $derived(content.contentType === 'audio');

  /**
   * Media-lock copy, branched by the real reason in the gate chain's order
   * (team, course, followers, subscription, then purchase). "Purchase to
   * watch" only when there is something to buy; a lock with no named reason
   * says access is required. A failed check names no reason at all
   * (Codex-h3ipg).
   */
  const lockCtaText = $derived.by<string>(() => {
    if (accessCheckFailed) return m.content_detail_access_check_failed_cta();
    if (isTeamOnly) return m.team_only_cta_title();
    if (isCourseOnly) return m.course_only_cta_title();
    if (isFollowersOnly) return m.followers_only_cta_title();
    if (isClosed || needsSubscription) return planCopy.title;
    if (isFreeSigninPrompt) {
      return isAudio
        ? m.content_detail_signin_listen_cta()
        : m.content_detail_signin_watch_cta();
    }
    if (needsPurchase) return m.content_detail_purchase_cta();
    return m.content_detail_locked_cta();
  });

  /** Null while the plan names load: the lock shows a skeleton pill. */
  const lockCtaSubtext = $derived.by<string | null>(() => {
    if (accessCheckFailed) return m.content_detail_refresh_description();
    if (isTeamOnly) return m.team_only_cta_description();
    if (isCourseOnly) return m.course_only_cta_description();
    if (isFollowersOnly) {
      return isAudio
        ? m.content_detail_followers_listen_description()
        : m.content_detail_followers_watch_description();
    }
    if (isClosed || needsSubscription) return planCopy.short;
    if (isFreeSigninPrompt) {
      return isAudio
        ? m.content_detail_signin_listen_description()
        : m.content_detail_signin_watch_description();
    }
    if (needsPurchase) return m.content_detail_purchase_cta_description();
    return m.content_detail_locked_cta_description();
  });

  /**
   * The preview's end screen (Codex-2hxff.99): the lock's own line and the
   * paywall's first action, in this view's gate-chain order, so the two
   * can't drift. Plan links mark the item (U10).
   */
  const previewEnd = $derived(
    describePreviewEnd({
      line: lockCtaSubtext,
      isAuthenticated: !!isAuthenticated,
      organizationId: content.organizationId ?? null,
      hasSubscription: !!hasSubscription,
      upgradeOnly: planPaywall.kind === 'upgrade',
      accessCheckFailed,
      isTeamOnly,
      isCourseOnly,
      isFollowersOnly,
      isClosed,
      needsSubscription,
      needsPurchase,
      isFree,
      isAudio,
      pricingHref,
      signInHref: `/login?redirect=${encodeURIComponent(page.url.pathname)}`,
      purchaseLabel: m.checkout_purchase_button({ price: displayPrice(priceCents) }),
    })
  );

  /**
   * Access passed but there is nothing to play: the media is still
   * processing, a published item has no media, or (for public content) the
   * stream call failed. An anonymous visitor reaches it only when there is no
   * media at all; with media they get the sign-in lock, since a stream needs
   * a session (Codex-h3ipg).
   */
  const unplayableText = $derived(
    accessCheckFailed
      ? isAudio
        ? m.content_detail_load_failed_listen()
        : m.content_detail_load_failed_watch()
      : isAudio
        ? m.content_detail_unplayable_listen()
        : m.content_detail_unplayable_watch()
  );
  const unplayableSubtext = $derived(
    accessCheckFailed
      ? m.content_detail_refresh_description()
      : m.content_detail_unplayable_description()
  );
  const showUnplayable = $derived(
    hasAccess && (isAuthenticated || !content.mediaItem)
  );

  /**
   * Body-lock copy, branched by the real reason the body is gated.
   * Codex-jdmp6 — previously generic purchase copy for every gate.
   */
  const bodyLockText = $derived.by<string>(() => {
    if (disputeReason) return m.access_paused_dispute_title();
    if (accessCheckFailed) return m.content_detail_refresh_description();
    if (isFollowersOnly) return m.followers_only_cta_description();
    if (isTeamOnly) return m.team_only_cta_description();
    if (isCourseOnly) return m.course_only_cta_description();
    if (isClosed || needsSubscription) return planCopy.short ?? planCopy.title;
    if (!isAuthenticated) return m.checkout_signin_to_purchase();
    return m.content_detail_purchase_cta_description();
  });

  /**
   * Paywall teaser paragraphs for written content — first ~400 chars of body
   * as PLAIN TEXT, split into paragraph chunks for rendering. Using plain
   * text (not HTML) keeps us safe from truncated-tag XSS without needing
   * {@html}. Codex-79g3m.
   */
  const bodyTeaserParagraphs = $derived.by<string[] | null>(() => {
    if (!contentBodyHtml) return null;
    const plain = extractPlainText(contentBodyHtml);
    if (!plain) return null;
    const chunks = plain.split(/\n{2,}/).slice(0, 3);
    const teaser = chunks.join('\n\n').slice(0, 400).trim();
    if (!teaser) return null;
    return teaser.split(/\n{2,}/);
  });

  // ── Lazy-loaded player components ──────────────────────────────
  // VideoPlayer (+ media-chrome + HLS) and AudioPlayer are loaded only
  // when their content type is shown. Written-article content pages
  // ship neither. Saves significant JS on the critical path for
  // non-AV content.
  //
  // PreviewPlayer is NOT lazy-loaded — it imports from
  // $lib/remote/checkout.remote, and SvelteKit's experimental remote
  // functions plugin can't resolve *.remote.ts through a dynamic
  // import boundary. It stays statically imported above.
  type VideoPlayerModule = typeof import('$lib/components/VideoPlayer/VideoPlayer.svelte').default;
  type AudioPlayerModule = typeof import('$lib/components/AudioPlayer').AudioPlayer;

  let VideoPlayer = $state<VideoPlayerModule | null>(null);
  let AudioPlayer = $state<AudioPlayerModule | null>(null);

  // The org layout hosts the one player (Codex-4mxee.8.1): the page presents
  // a stage to it and draws no player of its own, so what plays here carries
  // on when you leave. Elsewhere (a creator's own page) the page plays its
  // own, as before.
  const hosted = hasPlayerHost();
  const stagePiece = $derived<PlayablePiece | null>(
    content.contentType === 'video' || content.contentType === 'audio'
      ? {
          id: content.id,
          kind: content.contentType,
          title: content.title,
          href: page.url.pathname,
          poster: thumbnailUrl ?? null,
          durationSeconds: duration || null,
          line: [contentTypeBadge, formatDurationHuman(duration)].filter(Boolean).join(', '),
        }
      : null
  );
  /** Where the piece look picks up, past 2% and short of 95% (H's rule); null starts over. */
  const resumeAt = $derived(resumeSeconds(progress));
  const stageStream = $derived<PieceStream | null>(
    streamingUrl
      ? {
          src: streamingUrl,
          waveformUrl: waveformUrl ?? null,
          readyVariants: readyVariants ?? null,
          expiresAt: streamingExpiresAt ?? null,
          captions: content.mediaItem?.captions ?? [],
          // The piece look picks up only where it says it will (Resume from,
          // H's rule); barely begun or nearly done starts over.
          initialProgress:
            look === 'piece' ? (resumeAt ?? 0) : (progress?.positionSeconds ?? 0),
          shaderPreset: content.shaderPreset ?? null,
          poster: (content.contentType === 'video' ? largestThumbnailUrl : audioPosterUrl) ?? null,
        }
      : null
  );

  // ── The piece look (Codex-4mxee.9.2; prototype H, kit/piece.js) ──
  /** The stage's start: its length, or Resume from (the piece look only). */
  const stageStart = $derived(
    look === 'piece'
      ? { length: formatDurationHuman(duration), resumeAt }
      : undefined
  );
  /** About, as paragraphs (the description keeps its line breaks). */
  const aboutParagraphs = $derived(
    description
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
  );
  /** Locked with a preview (a video's, on its picture): the row's Preview plays it again. */
  const canPreview = $derived(
    !!previewUrl && accessState.status === 'preview' && content.contentType === 'video'
  );
  let previewRun = $state(0);
  let heroEl = $state<HTMLElement | null>(null);
  function startPreview() {
    previewRun += 1;
    heroEl?.scrollIntoView({ block: 'nearest' });
  }

  $effect(() => {
    // A player was handed in, or the layout's plays: the content players
    // are never needed here.
    if (!browser || player || hosted) return;
    if (content.contentType === 'video' && !VideoPlayer) {
      void import('$lib/components/VideoPlayer/VideoPlayer.svelte').then(
        (mod) => { VideoPlayer = mod.default; }
      );
    }
    if (content.contentType === 'audio' && !AudioPlayer) {
      void import('$lib/components/AudioPlayer').then(
        (mod) => { AudioPlayer = mod.AudioPlayer; }
      );
    }
  });

  // ── Article reading progress ────────────────────────────────────
  // Written content has no media element, so we synthesise a progress
  // signal from scroll depth over the article body: positionSeconds =
  // scrollRatio * estimatedReadSeconds. The estimated read time comes
  // from the pre-computed `durationSeconds` on the media item when
  // set (editor-authored), falling back to a 250 wpm word-count pass
  // on the extracted plaintext body. Writes land in the shared
  // progressCollection via `updateLocalProgress`, matching the video
  // / audio path — so Continue Watching picks articles up the same
  // way the other content types do.
  //
  // Throttling: scroll fires at up to 60Hz, so we gate save() behind
  // a `requestAnimationFrame` latch (one save per animation frame at
  // most) AND a 1000ms minimum floor between saves. The `scrollend`
  // event would be nicer but Safari still lacks support (2026-04);
  // the rAF + floor pattern gives a similar calm signal on all
  // browsers. Reduced motion doesn't need special handling — we're
  // not animating anything, just listening to native scroll.
  let articleBodyEl = $state<HTMLDivElement | undefined>();
  const isArticleContent = $derived(content.contentType === 'written');

  /** Word-count-based read-time fallback — 250 wpm is the standard
   *  reading-ease value used across Codex (see `formatReadTime` in
   *  ContentCard). Matches the card's display so Continue Watching
   *  percent reads the same value the original card showed. */
  const estimatedReadSeconds = $derived.by<number>(() => {
    if (!isArticleContent) return 0;
    // Prefer editor-authored duration when present
    const authored = content.mediaItem?.durationSeconds ?? null;
    if (authored && authored > 0) return Math.round(authored);
    // Fallback: the shared reading rate over the body plaintext
    return readingSeconds(extractPlainText(contentBodyHtml));
  });

  $effect(() => {
    if (!browser) return;
    // A preview is the creator reading their own piece, not progress.
    if (!isArticleContent || !hasAccess || preview) return;
    if (!articleBodyEl) return;
    if (estimatedReadSeconds <= 0) return;

    const bodyEl = articleBodyEl;
    const contentId = content.id;
    const dur = estimatedReadSeconds;
    const MIN_SAVE_INTERVAL_MS = 1000;

    let rafId = 0;
    let lastSaveAt = 0;

    function computeScrollRatio(): number {
      // Ratio of the article body already scrolled past. Uses the
      // element's bounding rect relative to the viewport: when the
      // top is still below the viewport, ratio = 0; when the bottom
      // is above the viewport, ratio = 1; in between, linear.
      const rect = bodyEl.getBoundingClientRect();
      const viewport = window.innerHeight || document.documentElement.clientHeight;
      const bodyHeight = rect.height;
      // Distance already scrolled past the top of the article body,
      // clamped to [0, bodyHeight - viewport].
      const scrolledPast = Math.max(0, -rect.top);
      const scrollable = Math.max(1, bodyHeight - viewport);
      const ratio = scrolledPast / scrollable;
      return Math.min(1, Math.max(0, ratio));
    }

    function save(): void {
      const ratio = computeScrollRatio();
      const positionSeconds = Math.round(ratio * dur);
      updateLocalProgress(contentId, positionSeconds, dur);
      lastSaveAt = Date.now();
    }

    function handleScroll(): void {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const now = Date.now();
        if (now - lastSaveAt < MIN_SAVE_INTERVAL_MS) return;
        save();
      });
    }

    function handleVisibilityChange(): void {
      if (document.visibilityState === 'hidden') save();
    }

    // Initial save so the progress entry exists (starts at 0 unless
    // the user entered via an anchor that auto-scrolled mid-body).
    save();

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (rafId) cancelAnimationFrame(rafId);
      // Final save on teardown — matches VideoPlayer's tracker.detach()
      // final save pattern.
      save();
    };
  });

  // ── SEO ─────────────────────────────────────────────────────────
  // Canonical URL — stable across query params (streaming URLs,
  // session IDs etc should not affect the canonical identity).
  const canonicalUrl = $derived(`${page.url.origin}${page.url.pathname}`);

  // og:type varies by content type: Facebook's spec distinguishes
  // video.other, music.song, and article. Better signal for social
  // shares than the generic 'website' default.
  const ogType = $derived(
    content.contentType === 'video'
      ? 'video.other'
      : content.contentType === 'audio'
        ? 'music.song'
        : 'article'
  );

  // Duration in ISO 8601 format for VideoObject/AudioObject. Schema.org
  // expects e.g. "PT1H30M45S"; we format from raw seconds. Drop zero
  // components except when everything is zero (unlikely but safe).
  const iso8601Duration = $derived.by(() => {
    if (!duration || duration <= 0) return undefined;
    const total = Math.floor(duration);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const parts =
      (hours ? `${hours}H` : '') +
      (minutes ? `${minutes}M` : '') +
      (seconds || (!hours && !minutes) ? `${seconds}S` : '');
    return `PT${parts}`;
  });

  // Content publication date — prefer publishedAt, fall back to createdAt.
  // Values may arrive as ISO strings (post-JSON-serialization over the
  // network) or Date objects (in-process). Normalise to an ISO string.
  const publishedDate = $derived.by<string | undefined>(() => {
    const c = content as unknown as {
      publishedAt?: string | Date | null;
      createdAt?: string | Date | null;
    };
    const raw = c.publishedAt ?? c.createdAt;
    if (!raw) return undefined;
    if (typeof raw === 'string') return raw;
    if (raw instanceof Date) return raw.toISOString();
    return undefined;
  });

  // Schema.org JSON-LD — picks the right type per content kind for
  // richer SERP rendering (video thumbnails, article snippets, etc).
  const contentSchema = $derived.by<Record<string, unknown>>(() => {
    const base: Record<string, unknown> = {
      '@context': 'https://schema.org',
      name: content.title,
      url: canonicalUrl,
      ...(description && { description }),
      // The same file og:image names: the largest the still has.
      ...(shareImage && {
        thumbnailUrl: shareImage.url,
        image: shareImage.url,
      }),
      ...(publishedDate && { uploadDate: publishedDate, datePublished: publishedDate }),
      ...(creatorName && {
        author: { '@type': 'Person', name: creatorName },
      }),
      ...(iso8601Duration && { duration: iso8601Duration }),
    };

    if (content.contentType === 'video') {
      return { ...base, '@type': 'VideoObject' };
    }
    if (content.contentType === 'audio') {
      return { ...base, '@type': 'AudioObject' };
    }
    // 'written' → Article
    return { ...base, '@type': 'Article', headline: content.title };
  });
</script>

<svelte:head>
  <title>{content.title} | {titleSuffix}</title>
  {#if preview}
    <meta name="robots" content="noindex" />
  {:else}
    <link rel="canonical" href={canonicalUrl} />
    <meta property="og:title" content={content.title} />
    {#if description}
      <meta name="description" content={description} />
      <meta property="og:description" content={description} />
    {/if}
    <meta property="og:type" content={ogType} />
    <meta property="og:url" content={canonicalUrl} />
    {#if thumbnailUrl}
      <meta property="og:image" content={shareImage?.url} />
      {#if shareImage?.width && shareImage.height}
        <meta property="og:image:width" content={String(shareImage.width)} />
        <meta property="og:image:height" content={String(shareImage.height)} />
      {/if}
    {/if}
    {#if heroPreload}
      <!-- LCP: the video poster or the audio picture, preloaded so the
           above-fold paint is faster (heroPreload says which file). -->
      <link
        rel="preload"
        as="image"
        href={heroPreload.href}
        imagesrcset={heroPreload.srcset}
        imagesizes={heroPreload.sizes}
        fetchpriority="high"
      />
    {/if}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content={content.title} />
    {#if description}
      <meta name="twitter:description" content={description} />
    {/if}
  {/if}
</svelte:head>

{#if !preview}
  <StructuredData data={contentSchema} />
{/if}

<!--
  The thumbnail where it is the page's picture. Over a video it is the one
  file the poster also uses (largestThumbnailUrl); in the audio card it offers
  every stored file (previewSizes).
-->
{#snippet thumbnailImage(audio: boolean)}
  <img
    class:content-detail__preview-image={!audio}
    class:content-detail__audio-locked-image={audio}
    src={audio ? thumbnailUrl : largestThumbnailUrl}
    srcset={audio && thumbnailSrcset ? thumbnailSrcset : undefined}
    sizes={audio && thumbnailSrcset ? previewSizes : undefined}
    width={thumbnailSize?.width}
    height={thumbnailSize?.height}
    alt={m.content_thumbnail_alt({ title: content.title })}
  />
{/snippet}

<!-- The lock's second line; a skeleton pill while the plan names load. -->
{#snippet lockSubtext()}
  {#if lockCtaSubtext}
    <p class="content-detail__cta-subtext">{lockCtaSubtext}</p>
  {:else}
    <span class="skeleton skeleton--plan-line" aria-hidden="true"></span>
  {/if}
{/snippet}

<!-- The page's parts, drawn in place by either look (Codex-4mxee.9.2). -->
{#snippet withdrawnNote()}
  <!--
    Withdrawn from sale, still the reader's (Codex-ov2ii): a note, not a lock.
    Above the player, or above an article's title.
  -->
  {#if withdrawnHeld}
    <Alert variant="info" role="note" class="content-detail__access-note">
      <LibraryIcon size={16} class="content-detail__access-note-icon" />
      <p class="content-detail__access-note-text">
        <strong>{m.content_detail_withdrawn_lead()}</strong>
        {withdrawnNoteDetail(withdrawnHeld)}
      </p>
    </Alert>
  {/if}
{/snippet}

{#snippet videoHero()}
  <!-- Video Player / Preview — renders FIRST (hero position) -->
  {#if content.contentType === 'video'}
  <div class="content-detail__player" class:content-detail__player--cinema={cinemaMode} data-content-type="video" tabindex="-1" bind:this={heroEl}>
    {#if player}
      {@render player()}
    {:else if showRevokedOverlay}
      <!-- Revoked overlay sits over the poster / preview so the user sees
           "why" without losing the thumbnail context (Codex-zdf2u). -->
      {#if thumbnailUrl}
        {@render thumbnailImage(false)}
      {/if}
      <AccessRevokedOverlay
        reason={revocationReason}
        organizationId={content.organizationId ?? undefined}
        onreactivated={onaccessrestored}
      />
    {:else if hasAccess && streamingUrl}
      {#if hosted && stagePiece && stageStream}
        <PlayerStage
          piece={stagePiece}
          stream={stageStream}
          cinema={cinemaMode}
          oncinemachange={(v) => (cinemaMode = v)}
          start={stageStart}
          upNext={look !== 'piece' || !aside}
        />
      {:else if VideoPlayer}
        <VideoPlayer
          src={streamingUrl}
          contentId={content.id}
          initialProgress={progress?.positionSeconds ?? 0}
          poster={largestThumbnailUrl}
          captions={content.mediaItem?.captions ?? []}
          expiresAt={streamingExpiresAt ?? null}
          readyVariants={readyVariants ?? null}
          {cinemaMode}
          oncinemachange={(v) => (cinemaMode = v)}
        />
      {:else}
        <div class="content-detail__player-skeleton">
          <div class="skeleton skeleton--player"></div>
        </div>
      {/if}
    {:else if previewUrl && accessState.status === 'preview' && look === 'piece' && previewRun === 0}
      <!-- The piece look (H): the still picture and one glass pill; the
           press plays the 30-second preview, with sound. -->
      <div class="pc-preview-start">
        {#if thumbnailUrl}
          {@render thumbnailImage(false)}
        {/if}
        <span class="pc-preview-start__shade" aria-hidden="true"></span>
        <button type="button" class="pc-preview-start__pill" data-pc="preview-start" onclick={startPreview}>
          <PlayIcon size={20} fill="currentColor" /><span>{m.piece_preview_line()}</span>
        </button>
      </div>
    {:else if previewUrl && accessState.status === 'preview'}
      <!-- Keyed on the piece look's Preview, which plays it again. -->
      {#key previewRun}
      <svelte:boundary>
        <PreviewPlayer
          previewUrl={previewUrl}
          poster={largestThumbnailUrl}
          contentId={content.id}
          contentTitle={content.title}
          end={previewEnd}
          audio={isAudio}
          follow={{
            following: isAlreadyFollowing,
            busy: followInFlight,
            onfollow: handleFollow,
          }}
          autoplay={look !== 'piece'}
          pressed={look === 'piece'}
        />
        {#snippet failed(_error, _reset)}
          <div class="content-detail__preview">
            {#if thumbnailUrl}
              {@render thumbnailImage(false)}
            {/if}
            <div class="content-detail__preview-overlay">
              <div class="content-detail__preview-cta">
                <p class="content-detail__cta-text">{lockCtaText}</p>
                {@render lockSubtext()}
              </div>
            </div>
          </div>
        {/snippet}
      </svelte:boundary>
      {/key}
    {:else if accessLoading && look === 'piece' && thumbnailUrl}
      <!-- The piece look keeps its picture while access is read (H draws
           the still at once; a peek rises with the card's picture). -->
      <div class="pc-preview-start" data-pc="hero-waiting" aria-busy="true">
        {@render thumbnailImage(false)}
        <span class="pc-preview-start__shade" aria-hidden="true"></span>
      </div>
    {:else if accessLoading}
      <div class="content-detail__player-skeleton">
        <div class="skeleton skeleton--player"></div>
      </div>
    {:else if showUnplayable}
      <!-- Access passed, nothing to play: a poster and a plain note, no lock
           and no paywall copy (Codex-h3ipg). -->
      <div class="content-detail__preview content-detail__preview--unplayable">
        {#if thumbnailUrl}
          {@render thumbnailImage(false)}
        {/if}
        <div class="content-detail__preview-overlay">
          <div class="content-detail__preview-cta">
            <p class="content-detail__cta-text">{unplayableText}</p>
            <p class="content-detail__cta-subtext">{unplayableSubtext}</p>
          </div>
        </div>
      </div>
    {:else}
      <div class="content-detail__preview">
        {#if thumbnailUrl}
          {@render thumbnailImage(false)}
        {/if}
        <div class="content-detail__preview-overlay">
          <div class="content-detail__preview-cta">
            <LockIcon size={40} class="content-detail__lock-icon" stroke-width="1.5" />
            <p class="content-detail__cta-text">{lockCtaText}</p>
            {@render lockSubtext()}
          </div>
        </div>
      </div>
    {/if}
  </div>
  {/if}
{/snippet}

{#snippet audioHero()}
    <!--
      Audio Player — positioned below title/meta, above purchase/about.
      Codex-066ye: for LOCKED audio content we render a symmetric locked-state
      card mirroring the video preview overlay (thumbnail + lock overlay + CTA
      copy), instead of leaving the audio slot empty above the fold.
    -->
    {#if content.contentType === 'audio'}
      <div class="content-detail__player content-detail__player--audio" data-content-type="audio" tabindex="-1" bind:this={heroEl}>
        {#if player}
          {@render player()}
        {:else if showRevokedOverlay}
          <div class="content-detail__audio-locked">
            {#if thumbnailUrl}
              {@render thumbnailImage(true)}
            {/if}
            <AccessRevokedOverlay
              reason={revocationReason}
              organizationId={content.organizationId ?? undefined}
              onreactivated={onaccessrestored}
            />
          </div>
        {:else if hasAccess && streamingUrl}
          {#if hosted && stagePiece && stageStream}
            <PlayerStage piece={stagePiece} stream={stageStream} start={stageStart} upNext={look !== 'piece' || !aside} />
          {:else if AudioPlayer}
            <AudioPlayer
              src={streamingUrl}
              contentId={content.id}
              initialProgress={progress?.positionSeconds ?? 0}
              waveformUrl={waveformUrl}
              poster={audioPosterUrl}
              title={content.title}
              shaderPreset={content.shaderPreset ?? null}
              expiresAt={streamingExpiresAt ?? null}
            />
          {:else}
            <div class="audio-player-skeleton">
              <div class="skeleton skeleton--audio"></div>
            </div>
          {/if}
        {:else if accessLoading}
          <div class="audio-player-skeleton">
            <div class="skeleton skeleton--audio"></div>
          </div>
        {:else if showUnplayable}
          <!-- Access passed, nothing to play (Codex-h3ipg): the locked card's
               frame without the lock or the paywall copy. -->
          <div class="content-detail__audio-locked content-detail__audio-locked--unplayable">
            {#if thumbnailUrl}
              {@render thumbnailImage(true)}
            {/if}
            <div class="content-detail__audio-locked-overlay">
              <p class="content-detail__cta-text">{unplayableText}</p>
              <p class="content-detail__cta-subtext">{unplayableSubtext}</p>
            </div>
          </div>
        {:else}
          <!-- Locked audio preview card (Codex-066ye) -->
          <div class="content-detail__audio-locked">
            {#if thumbnailUrl}
              {@render thumbnailImage(true)}
            {/if}
            <div class="content-detail__audio-locked-overlay">
              <LockIcon size={32} class="content-detail__lock-icon" stroke-width="1.5" />
              <p class="content-detail__cta-text">{lockCtaText}</p>
              {@render lockSubtext()}
            </div>
          </div>
        {/if}
      </div>
    {/if}
{/snippet}

{#snippet gates()}
    <!--
      Unified gate-CTA chain (Codex-ledjq). Previously FIVE parallel {#if}
      blocks — overlapping conditions (e.g. follower-gated + paid content)
      would render two CTAs stacked. The {:else if} chain now guarantees
      exactly ONE gate renders. Each gate is a <section> labelled by its
      price amount span (Codex-jo819 O2).
    -->
    {#if !accessLoading}
      {#if disputeReason}
        <!-- Paused by a payment dispute: no Buy, Subscribe or Upgrade. Video
             and audio say why in the player's overlay; a written item has
             no player, so the notice sits here (Codex-2hxff.60). -->
        {#if content.contentType !== 'video' && content.contentType !== 'audio'}
          <section class="content-detail__purchase" aria-labelledby="purchase-label-dispute">
            <div class="content-detail__price">
              <span id="purchase-label-dispute" class="content-detail__price-amount">{m.access_paused_dispute_title()}</span>
              <span class="content-detail__price-label">
                {disputeReason === 'purchase_dispute'
                  ? m.access_paused_dispute_purchase()
                  : m.access_paused_dispute_subscription()}
              </span>
            </div>
            <a href={supportMailto('Access issue')} class="content-detail__purchase-btn content-detail__purchase-btn--link">
              {m.access_contact_support()}
            </a>
          </section>
        {/if}
      {:else if accessCheckFailed && !hasAccess}
        <!-- No verdict, so no gate: a purchase CTA here would ask an
             entitled viewer to pay again (Codex-h3ipg). -->
        <section class="content-detail__purchase" aria-labelledby="purchase-label-check">
          <div class="content-detail__price">
            <span id="purchase-label-check" class="content-detail__price-amount">{m.content_detail_access_check_failed_cta()}</span>
            <span class="content-detail__price-label">{m.content_detail_refresh_description()}</span>
          </div>
        </section>
      {:else if isTeamOnly}
        <section class="content-detail__purchase" aria-labelledby="purchase-label-team">
          <div class="content-detail__price">
            <span id="purchase-label-team" class="content-detail__price-amount">{m.team_only_cta_title()}</span>
            <span class="content-detail__price-label">{m.team_only_cta_description()}</span>
          </div>
        </section>
      {:else if isCourseOnly}
        <section class="content-detail__purchase" aria-labelledby="purchase-label-course">
          <div class="content-detail__price">
            <span id="purchase-label-course" class="content-detail__price-amount">{m.course_only_cta_title()}</span>
            <span class="content-detail__price-label">{m.course_only_cta_description()}</span>
          </div>
        </section>
      {:else if isFollowersOnly}
        <section class="content-detail__purchase" aria-labelledby="purchase-label-followers">
          <div class="content-detail__price">
            <span id="purchase-label-followers" class="content-detail__price-amount">{m.followers_only_cta_title()}</span>
            <span class="content-detail__price-label">{m.followers_only_cta_description()}</span>
          </div>

          {#if isAuthenticated}
            <button
              class="content-detail__purchase-btn"
              onclick={handleFollow}
              disabled={isAlreadyFollowing || followInFlight}
            >
              {isAlreadyFollowing ? m.org_following() : m.org_follow()}
            </button>
          {:else}
            <a href="/login" class="content-detail__purchase-btn content-detail__purchase-btn--link">
              {m.checkout_signin_to_purchase()}
            </a>
          {/if}
        </section>
      {:else if isClosed}
        <!-- Closed (owner decision U11): gated, and no plan anyone can join
             includes it, with no price either. Only those who already hold it
             and the team get in, so there is nothing to offer. -->
        <section class="content-detail__purchase" aria-labelledby="purchase-label-closed">
          <div class="content-detail__price">
            <span id="purchase-label-closed" class="content-detail__price-amount">{planCopy.title}</span>
            <span class="content-detail__price-label">{planCopy.full}</span>
          </div>
        </section>
      {:else if needsSubscription}
        <section class="content-detail__purchase" aria-labelledby="purchase-label-sub">
          <div class="content-detail__price">
            <span id="purchase-label-sub" class="content-detail__price-amount">
              {planCopy.title}
            </span>
            {#if planCopy.full}
              <span class="content-detail__price-label" data-testid="plan-paywall-line">{planCopy.full}</span>
              {#if planCopy.timing}
                <span class="content-detail__price-label" data-testid="plan-paywall-timing">{planCopy.timing}</span>
              {/if}
            {:else}
              <span class="skeleton skeleton--plan-line" aria-hidden="true"></span>
            {/if}
          </div>

          {#if isAuthenticated && content.organizationId}
            <!--
              State-aware CTA (Codex-g5vbp). Renders:
                no sub          → Subscribe → pricing
                active + upgrade→ "Upgrade to Watch" + Manage plan
                active + change → "Change Plan" + Manage plan (a cheaper plan
                                  includes it, Codex-2hxff.91)
                cancelling      → "Ends {date}" badge + Reactivate + Manage
                past_due        → "Payment failed" badge + Update payment + Manage
                paused          → "Paused" badge + Resume (interactive — Codex-7h4vo) + Manage
              The component reads live state from subscriptionCollection and
              handles its own optimistic reactivate + Stripe portal redirect.
            -->
            <SubscribeButton
              organizationId={content.organizationId}
              {isAuthenticated}
              subscribeHref={pricingHref}
              upgradeRequired={hasSubscription ?? false}
              changePlan={planPaywall.kind !== 'upgrade'}
              class="content-detail__subscribe-button"
            />
          {:else if !isAuthenticated}
            <!-- Nothing to buy here yet: the plans come first, then sign in
                 (pricing sends a signed-out visitor to sign in on a pick). -->
            <a href={pricingHref} class="content-detail__purchase-btn content-detail__purchase-btn--link">
              {m.subscribe_cta_see_plans()}
            </a>
            <a
              href={`/login?redirect=${encodeURIComponent(page.url.pathname)}`}
              class="content-detail__signin-link"
            >
              {m.auth_signin_link()}
            </a>
          {/if}

          {#if isSellable}
            <span class="content-detail__or-divider">or purchase for {displayPrice(priceCents)}</span>
            {#if isAuthenticated && purchaseForm}
              {@render purchaseForm()}
            {/if}
          {/if}
        </section>
      {:else if needsPurchase}
        <section class="content-detail__purchase" aria-labelledby="purchase-label-buy">
          <div class="content-detail__price">
            <span id="purchase-label-buy" class="content-detail__price-amount">{displayPrice(priceCents)}</span>
            <span class="content-detail__price-label">{m.content_detail_purchase_cta_description()}</span>
          </div>

          <!-- MediaLiveRegion widened beyond media surfaces: checkout errors announce
               to AT via the region's nested role="alert" (escalated aria-live=
               "assertive") while the visible banner keeps the existing styling for
               sighted users. The visible banner intentionally has NO role so AT
               doesn't hear the error twice. Codex-wuye8. -->
          <MediaLiveRegion
            error={formResult?.checkoutError ?? null}
            class="content-detail__purchase-error-region"
          >
            {#if formResult?.info || formResult?.alreadyOwned}
              <!-- 409 "already own" → info banner with Play-now CTA (Codex-mmju5) -->
              <div class="content-detail__purchase-info" aria-hidden="true">
                <CheckIcon size={18} class="content-detail__purchase-info-icon" />
                <p class="content-detail__purchase-info-text">
                  {formResult?.info ?? 'You already have access to this content.'}
                </p>
                <a
                  href={page.url.pathname}
                  class="content-detail__purchase-info-action"
                >
                  <PlayIcon size={14} />
                  Play now
                </a>
              </div>
            {:else if formResult?.checkoutError && !errorDismissed}
              <!-- Error banner with dismiss + 3-retry escalation (Codex-8aibi) -->
              <div class="content-detail__purchase-error" aria-hidden="true">
                <div class="content-detail__purchase-error-body">
                  <p class="content-detail__purchase-error-text">{formResult.checkoutError}</p>
                  {#if (formResult?.retryCount ?? 0) >= 3}
                    <p class="content-detail__purchase-error-escalation">
                      Still stuck? <a href={supportMailto('Checkout help')}>Contact support</a>.
                    </p>
                  {/if}
                </div>
                <button
                  type="button"
                  class="content-detail__purchase-error-dismiss"
                  onclick={() => (errorDismissed = true)}
                  aria-label="Dismiss error"
                >
                  <XIcon size={14} />
                </button>
              </div>
            {/if}
          </MediaLiveRegion>

          {#if isAuthenticated && purchaseForm}
            {@render purchaseForm()}
          {:else if !isAuthenticated}
            <a href="/login" class="content-detail__purchase-btn content-detail__purchase-btn--link">
              {m.checkout_signin_to_purchase()}
            </a>
          {/if}

          <!-- What you'll get -->
          <div class="content-detail__benefits">
            <h2 class="content-detail__benefits-heading">{m.content_detail_benefits_heading()}</h2>
            <ul class="content-detail__benefits-list">
              <li class="content-detail__benefits-item">
                <CheckIcon size={16} class="content-detail__benefits-icon" />
                <span>{primaryBenefit}</span>
              </li>
              <li class="content-detail__benefits-item">
                <CheckIcon size={16} class="content-detail__benefits-icon" />
                <span>{m.content_detail_benefit_lifetime_access()}</span>
              </li>
              <li class="content-detail__benefits-item">
                <CheckIcon size={16} class="content-detail__benefits-icon" />
                <span>{m.content_detail_benefit_progress_tracking()}</span>
              </li>
              <li class="content-detail__benefits-item">
                <CheckIcon size={16} class="content-detail__benefits-icon" />
                <span>{m.content_detail_benefit_any_device()}</span>
              </li>
            </ul>
          </div>
        </section>
      {:else if isFree && !isAuthenticated}
        <!--
          Free content + unauthenticated visitor. Body is already readable via
          the public-access policy; the CTA here lets them sign in to play
          the media stream (which still requires auth). Authenticated free
          visitors see no gate — they already have full access.
        -->
        <section class="content-detail__purchase" aria-labelledby="purchase-label-free">
          <div class="content-detail__price">
            <span id="purchase-label-free" class="content-detail__price-amount content-detail__price-amount--free">{m.content_price_free()}</span>
          </div>
          <a href="/login" class="content-detail__purchase-btn content-detail__purchase-btn--link">
            {content.contentType === 'audio'
              ? m.content_detail_signin_listen_cta()
              : m.content_detail_signin_watch_cta()}
          </a>

          <!-- What you'll get (free content) -->
          <div class="content-detail__benefits">
            <h2 class="content-detail__benefits-heading">{m.content_detail_benefits_heading()}</h2>
            <ul class="content-detail__benefits-list">
              <li class="content-detail__benefits-item">
                <CheckIcon size={16} class="content-detail__benefits-icon" />
                <span>{primaryBenefit}</span>
              </li>
              <li class="content-detail__benefits-item">
                <CheckIcon size={16} class="content-detail__benefits-icon" />
                <span>{m.content_detail_benefit_lifetime_access()}</span>
              </li>
              <li class="content-detail__benefits-item">
                <CheckIcon size={16} class="content-detail__benefits-icon" />
                <span>{m.content_detail_benefit_progress_tracking()}</span>
              </li>
              <li class="content-detail__benefits-item">
                <CheckIcon size={16} class="content-detail__benefits-icon" />
                <span>{m.content_detail_benefit_any_device()}</span>
              </li>
            </ul>
          </div>
        </section>
      {/if}
    {/if}
{/snippet}

{#snippet bodyBlock()}
    {#if contentBodyHtml}
      {#if hasAccess}
        <div class="content-detail__body" bind:this={articleBodyEl}>
          <ProseContent html={contentBodyHtml} />
        </div>
      {:else if accessLoading}
        <div class="content-detail__body content-detail__body--locked">
          <div class="content-detail__body-skeleton">
            <div class="skeleton skeleton--body-line"></div>
            <div class="skeleton skeleton--body-line skeleton--body-line--short"></div>
          </div>
        </div>
      {:else}
        <!--
          Paywall-masked teaser (Codex-79g3m). Renders the first ~400 chars of
          body with a bottom fade hand-off to the lock CTA — users see real
          value before the purchase ask, instead of a tiny lock box alone.
        -->
        <div class="content-detail__body content-detail__body--locked">
          {#if bodyTeaserParagraphs}
            <div class="content-detail__body-teaser" aria-hidden="true">
              {#each bodyTeaserParagraphs as paragraph, i (i)}
                <p>{paragraph}</p>
              {/each}
            </div>
          {/if}
          <div class="content-detail__body-lock">
            <LockIcon size={24} class="content-detail__body-lock-icon" />
            <p class="content-detail__body-lock-text">{bodyLockText}</p>
          </div>
        </div>
      {/if}
    {:else if contentBodyUnavailable}
      <!-- Stored text that failed to render (Codex-uuz1g): said, not blank. -->
      <Alert variant="warning" class="content-detail__body-unavailable">
        <p>{m.content_detail_body_unavailable()}</p>
      </Alert>
    {/if}
{/snippet}

<!--
  The piece's own page, the org's look (Codex-4mxee.9.2; prototype H,
  kit/piece.js `pageHtml`). One hero: the film's picture, or the recording's
  cover over its own blur, with the play on it (the player's stage, so play
  happens in place). Then the portal it sits in, the title and its kind, who
  made it, one row of actions, the gate (the same chain, in its order),
  About, every portal it is part of, and an article's body. Up next and More
  sit beside it on a wide page (`aside`), under it on a narrow one. The page
  lays itself out by its own width (container `pc`), so the same markup is a
  phone's peek or a desktop's page.
-->
{#snippet pieceLook()}
  <div class="pc-grid" data-kind={content.contentType}>
    <div class="pc-col">
      {@render withdrawnNote()}
      {#if content.contentType === 'video'}
        {@render videoHero()}
      {:else if content.contentType === 'audio'}
        {@render audioHero()}
      {:else if thumbnailUrl}
        <div class="pc-picture">{@render thumbnailImage(false)}</div>
      {/if}
      <div class="pc-words">
        <!-- H's crumb (kit/piece.js `crumb`): the portal it is in, then its
             kind; else its topic, a way in. A piece in a portal names its
             topic in the meta line instead. Until the course read lands, a
             piece with a topic keeps the crumb's line, empty, so nothing
             jumps or swaps. -->
        {#if journeyLink}
          <nav class="content-detail__breadcrumb pc-crumb" aria-label="Breadcrumb">
            <a class="content-detail__breadcrumb-link" href={journeyLink.salesHref}>
              {journeyLink.title}
            </a>
            <span class="content-detail__breadcrumb-sep" aria-hidden="true">›</span>
            <span class="content-detail__breadcrumb-current">{contentTypeBadge}</span>
          </nav>
        {:else if topic && journeyPending}
          <p class="content-detail__breadcrumb pc-crumb" data-pc="crumb-waiting" aria-hidden="true">&nbsp;</p>
        {:else if topic}
          <nav class="content-detail__breadcrumb pc-crumb" aria-label="Breadcrumb">
            <a class="content-detail__breadcrumb-link" data-pc="topic" href={topic.href}>{topic.name}</a>
          </nav>
        {/if}
        <h1 class="content-detail__title pc-title" id="pcTitle" tabindex="-1">{content.title}</h1>
        <!-- No price or Bought badge here (H): access shows in the hero, Play
             against the gate, and "Bought" was wrong for a piece a
             membership opens. The default look keeps its badge. -->
        <p class="pc-meta">
          <span
            >{kindLine(content.contentType, isArticleContent ? estimatedReadSeconds : duration)}{#if topic && journeyLink},
              {m.piece_meta_in()}
              <a class="pc-meta__topic" data-pc="topic" href={topic.href}>{topic.name}</a>{/if}</span
          >
          {#if progress?.completed}
            <span class="pc-badge" data-done><CheckIcon size={16} />{m.content_progress_completed()}</span>
          {/if}
        </p>
        {@render maker?.()}
        <PieceActions
          {save}
          playable={hasAccess && stagePiece && stageStream ? { piece: stagePiece, stream: stageStream } : null}
          onpreview={canPreview ? startPreview : undefined}
          shareUrl={canonicalUrl}
        />
        {@render gates()}
        {#if aboutParagraphs.length > 0}
          <PieceAbout paragraphs={aboutParagraphs} kind={contentTypeBadge.toLowerCase()} {bio} />
        {/if}
        {@render portals?.()}
        {@render bodyBlock()}
      </div>
    </div>
    {#if aside}
      <aside class="pc-aside" aria-label={m.piece_aside_label()}>{@render aside()}</aside>
    {/if}
  </div>
{/snippet}

<!--
  Root is an <article> (Codex-jo819 O1) — this is the semantic owner of the
  content page. The nested live region announces access-state transitions to
  AT without visual noise (O3).
-->
<article class="content-detail" data-look={look} data-access={hasAccess ? 'full' : 'preview'}>
  <div
    class="content-detail__player-status sr-only"
    role="status"
    aria-live="polite"
    aria-atomic="true"
  >
    {accessAnnouncement}
  </div>


  {#if look === 'piece'}
    {@render pieceLook()}
  {:else}
  <!--
    Breadcrumb signpost (Codex-2pryk.3.10 · F19) — when this piece belongs to a
    published course, name that journey in the trail and link to its sales page.
    Omitted entirely for standalone (non-course) content.
  -->
  {#if journeyLink}
    <nav class="content-detail__breadcrumb" aria-label="Breadcrumb">
      <a class="content-detail__breadcrumb-link" href={journeyLink.salesHref}>
        {journeyLink.title}
      </a>
      <span class="content-detail__breadcrumb-sep" aria-hidden="true">›</span>
      <span class="content-detail__breadcrumb-current">{contentTypeBadge}</span>
    </nav>
  {/if}

  {@render withdrawnNote()}

  {@render videoHero()}

  <!-- Content Info Section (title, meta, creator) -->
  <div class="content-detail__info">
    <div class="content-detail__header">
      <h1 class="content-detail__title">{content.title}</h1>
      <div class="content-detail__meta">
        <span class="content-detail__badge">{contentTypeBadge}</span>
        {#if duration > 0}
          <span class="content-detail__duration">
            {m.content_duration()}: {formatDurationHuman(duration)}
          </span>
        {/if}
        {#if withdrawnHeld}
          <!-- Bought: Purchased. Any other hold (subscription, course, a
               grant): Included, never "Purchased". -->
          <PriceBadge
            amount={priceCents}
            purchased={withdrawnHeld.by === 'purchase'}
            included={withdrawnHeld.by !== 'purchase'}
          />
        {:else if hasAccess && isPaid && !preview}
          <!-- The creator previewing their own piece bought nothing. -->
          <PriceBadge amount={priceCents} purchased={true} />
        {/if}
      </div>
    </div>

    {#if creatorAttribution}
      {@render creatorAttribution()}
    {:else if creatorName}
      <p class="content-detail__creator">
        {m.content_detail_by_creator({ creator: creatorName })}
      </p>
    {/if}

    <!--
      Short description (lede) — lifted above the gate CTAs so browsers see
      what the content IS before the sales pitch. Codex-8i22f.
    -->
    {#if shortDescription}
      <p class="content-detail__short-description">{shortDescription}</p>
    {/if}

    {#if progress?.completed}
      <span class="content-detail__completed-badge">{m.content_progress_completed()}</span>
    {/if}

    {@render audioHero()}

    {@render gates()}

    <!--
      Journey cross-link (Codex-2pryk.3.10). When this piece is a practice in a
      published course, sit its journey context in the "ways in" area:
        - FREE content → the F20 upsell ("keep going with {course}").
        - everything else → the "part of a journey" context (owns-it-or-not).
      Both link to the journey's sales page; omitted when journeyLink is null.
    -->
    {#if journeyLink}
      <aside
        class="content-detail__journey"
        class:content-detail__journey--free={isFree}
      >
        <div class="content-detail__journey-text">
          <p class="content-detail__journey-kicker">
            {isFree
              ? m.content_detail_journey_free_kicker()
              : m.content_detail_journey_part_of_kicker()}
          </p>
          <h2 class="content-detail__journey-title">
            {isFree
              ? m.content_detail_journey_free_title({ course: journeyLink.title })
              : journeyLink.title}
          </h2>
          <p class="content-detail__journey-body">
            {isFree
              ? m.content_detail_journey_free_body({ course: journeyLink.title })
              : m.content_detail_journey_part_of_body({ course: journeyLink.title })}
          </p>
        </div>
        <a class="content-detail__journey-cta" href={journeyLink.salesHref}>
          {m.content_detail_journey_see_journey({ course: journeyLink.title })}
          <span class="content-detail__journey-arrow" aria-hidden="true">→</span>
        </a>
      </aside>
    {/if}

    <!--
      Full "About" section — skipped when the short lede above already
      showed the entire description (avoids duplicate copy). Codex-8i22f.
    -->
    {#if description && !descriptionFullyShownAbove}
      <div class="content-detail__description">
        <h2 class="content-detail__description-heading">{m.content_detail_about()}</h2>
        <p>{description}</p>
      </div>
    {/if}

    {@render bodyBlock()}
  </div>
  {/if}
</article>

<style>
  .content-detail {
    width: 100%;
    max-width: var(--container-content);
    margin: 0 auto;
    padding: var(--space-4) var(--space-4) var(--space-8);
  }

  /*
    Mobile: reserve bottom padding to clear the fixed MobileBottomNav
    (a --space-14 row --space-5 off the bottom; see its FOOTPRINT note in
    apps/web/src/lib/components/layout/MobileNav/MobileBottomNav.svelte). Without this the final CTA or lock card is
    occluded by the nav bar. Codex-ki3m5.
  */
  @media (--below-md) {
    .content-detail {
      padding-bottom: calc(
        var(--space-14) + var(--space-5) + env(safe-area-inset-bottom, 0px)
      );
    }
  }

  /* Breadcrumb signpost (F19) — journey trail above the player */
  .content-detail__breadcrumb {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex-wrap: wrap;
    margin-bottom: var(--space-4);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .content-detail__breadcrumb-link {
    color: var(--color-link);
    text-decoration: none;
    font-weight: var(--font-medium);
    transition: var(--transition-colors);
  }

  .content-detail__breadcrumb-link:hover {
    color: var(--color-link-hover);
  }

  .content-detail__breadcrumb-link:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }

  .content-detail__breadcrumb-sep {
    color: var(--color-text-muted);
  }

  /* Player / Preview */
  .content-detail__player {
    position: relative;
    width: 100%;
    border-radius: var(--radius-lg);
    overflow: hidden;
    background: var(--color-surface-tertiary);
    aspect-ratio: 16 / 9;
    margin-bottom: var(--space-6);
  }

  /* The one player's stage (Codex-4mxee.8.3): its tools and Up next sit
     under the picture, so this box sizes to them; the stage frames and clips
     its own picture (PlayerStage). */
  .content-detail__player:has(> :global(.player-stage)) {
    aspect-ratio: auto;
    overflow: visible;
    border-radius: 0;
    background: none;
  }

  /* tabindex="-1" lets the page load programmatically move focus here after
     access is granted (e.g. subscribe/follow flow completes). A visible focus
     ring for keyboard users satisfies WCAG 2.4.7 — R14 of the design system. */
  .content-detail__player:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* Cinema mode — break out to fill the main content area (viewport minus
     sidebar). Uses --app-sidebar-width (Codex-4g697) so the calc stays
     correct if the rail resizes. The token collapses to 0 below md via
     a media query in layout.css, so no mobile override is needed here. */
  .content-detail__player--cinema {
    --cinema-width: calc(100vw - var(--app-sidebar-width));
    width: var(--cinema-width);
    max-width: none;
    margin-inline: calc(var(--cinema-width) / -2 + 50%);
    border-radius: 0;
    transition:
      border-radius var(--duration-fast) var(--ease-default);
  }

  /* Audio player — sits inline within the info section, not as a hero.
     `min-height` is pinned to `--player-height-audio` so the skeleton →
     live-player swap doesn't shift layout (Codex-qlvth). */
  .content-detail__player--audio {
    aspect-ratio: unset;
    background: transparent;
    margin-bottom: var(--space-4);
    margin-top: var(--space-2);
    min-height: var(--player-height-audio);
  }

  .audio-player-skeleton {
    border-radius: var(--radius-lg);
    overflow: hidden;
  }

  /* Skeleton height matches the live AudioPlayer so the skeleton → player
     swap doesn't CLS (Codex-qlvth). The player body composes to ~12rem:
     body padding (2 × --space-5) + waveform (--space-24) + controls row. */
  .skeleton--audio {
    width: 100%;
    height: var(--player-height-audio);
    background: linear-gradient(
      90deg,
      var(--color-surface-secondary) 25%,
      var(--color-surface-tertiary) 50%,
      var(--color-surface-secondary) 75%
    );
    background-size: 200% 100%;
    animation: shimmer calc(var(--duration-slower) * 3) infinite;
    border-radius: var(--radius-lg);
  }

  /* Locked audio preview card (Codex-066ye) — mirrors the video preview
     overlay at the height of the live audio player so the layout doesn't
     collapse above the fold when no stream is available yet. */
  .content-detail__audio-locked {
    position: relative;
    width: 100%;
    min-height: var(--player-height-audio);
    border-radius: var(--radius-lg);
    overflow: hidden;
    background: var(--color-surface-tertiary);
  }

  .content-detail__audio-locked-image {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .content-detail__audio-locked-overlay {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-1);
    padding: var(--space-6) var(--space-4);
    /* The scrim is always dark, so the ink is the player's, not
       --color-text-inverse (which flips with the PAGE surface and went
       near-black-on-black on dark brands — Codex-1g5lh.18). */
    color: var(--color-player-text);
    text-align: center;
    /* The ladder's floor is --color-player-overlay everywhere. It used to rise
       to --color-player-surface-hover (WHITE at 20%) at the top, so on a light
       surface or bright thumbnail the upper half of the text block sat on a
       near-white scrim, and where that half fell depended on the card's aspect
       ratio. A black-60% floor keeps the player ink >= 4.5:1 even over pure
       white (Codex-1g5lh.18). */
    background: linear-gradient(
      to top,
      var(--color-player-overlay-heavy) 0%,
      var(--color-player-overlay) 100%
    );
  }

  .content-detail__preview {
    position: relative;
    width: 100%;
    height: 100%;
  }

  .content-detail__preview-image {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .content-detail__preview-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    /* Same floor as the audio lock overlay above. */
    background: linear-gradient(
      to top,
      var(--color-player-overlay-heavy) 0%,
      var(--color-player-overlay) 100%
    );
  }

  .content-detail__preview-cta {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    color: var(--color-player-text);
    text-align: center;
    padding: var(--space-6);
  }

  :global(.content-detail__lock-icon) {
    opacity: var(--opacity-90);
    margin-bottom: var(--space-1);
    animation: lock-pulse calc(var(--duration-slower) * 4) ease-in-out infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    :global(.content-detail__lock-icon) {
      animation: none;
    }
  }

  @keyframes lock-pulse {
    0%, 100% { opacity: var(--opacity-90); }
    50% { opacity: var(--opacity-60); }
  }

  .content-detail__cta-text {
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
    margin: 0;
  }

  .content-detail__cta-subtext {
    font-size: var(--text-sm);
    color: var(--color-player-text-secondary);
    margin: 0;
    max-width: 280px;
  }

  /* Info Section */
  .content-detail__info {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  /* Two-state layout: preview state has tighter spacing above purchase card */
  .content-detail[data-access="preview"] .content-detail__purchase {
    margin-top: var(--space-2);
  }

  /* Full-access state: more relaxed spacing */
  .content-detail[data-access="full"] .content-detail__info {
    gap: var(--space-5);
  }

  .content-detail__header {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  /* Fluid title typography (Codex-27w37) — replaces the breakpoint-md jump
     from text-2xl → text-3xl with a continuous clamp so the title scales
     smoothly across viewports instead of snapping at 768px. The token
     endpoints themselves are already clamps, so we pin the floor and
     ceiling and let the middle term interpolate. At ~720px viewport the
     clamp sits near text-2xl's ceiling; at ~1280px it lands at
     text-3xl's ceiling (40px). */
  .content-detail__title {
    font-size: clamp(var(--text-2xl), 2vw + 1rem, var(--text-3xl));
    font-weight: var(--font-bold);
    color: var(--color-text);
    margin: 0;
    line-height: var(--leading-snug);
  }

  .content-detail__meta {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    flex-wrap: wrap;
  }

  .content-detail__badge {
    display: inline-flex;
    align-items: center;
    padding: var(--space-1) var(--space-2);
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    border-radius: var(--radius-sm);
    background: var(--color-brand-primary-subtle);
    color: var(--color-link-active);
    text-transform: var(--text-transform-label, uppercase);
    letter-spacing: var(--tracking-wider);
  }

  .content-detail__duration {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .content-detail__creator {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    margin: 0;
  }

  /* Short description lede (Codex-8i22f) — sits above the gate CTAs */
  .content-detail__short-description {
    font-size: var(--text-base);
    color: var(--color-text-secondary);
    line-height: var(--leading-relaxed);
    margin: 0;
  }

  /* Creator link styles (used by creator page snippet) */
  :global(.content-detail__creator-link) {
    color: var(--color-text-secondary);
    text-decoration: none;
    transition: var(--transition-colors);
  }

  :global(.content-detail__creator-link:hover) {
    color: var(--color-link);
  }

  .content-detail__completed-badge {
    display: inline-flex;
    align-items: center;
    padding: var(--space-1) var(--space-2);
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    border-radius: var(--radius-sm);
    background: var(--color-success-100);
    color: var(--color-success-700);
    width: fit-content;
  }

  /* Purchase Section (now a <section> — Codex-jo819 O2) */
  .content-detail__purchase {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-5);
    background: var(--color-surface);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
  }

  .content-detail__price {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .content-detail__price-amount {
    font-size: var(--text-2xl);
    font-weight: var(--font-bold);
    color: var(--color-text);
  }

  .content-detail__price-amount--free {
    color: var(--color-success-600);
  }

  .content-detail__price-label {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  /* Checkout error banner (Codex-8aibi) — dismiss button + optional escalation
     helper after 3 consecutive failures. */
  .content-detail__purchase-error {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-3);
    background: var(--color-error-50);
    border: var(--border-width) var(--border-style)
      var(--color-error-200, var(--color-border));
    border-radius: var(--radius-md);
  }

  .content-detail__purchase-error-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .content-detail__purchase-error-text {
    font-size: var(--text-sm);
    color: var(--color-error-600);
    margin: 0;
  }

  .content-detail__purchase-error-escalation {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    margin: 0;
  }

  .content-detail__purchase-error-escalation a {
    color: var(--color-interactive);
    text-decoration: underline;
  }

  .content-detail__purchase-error-escalation a:hover {
    color: var(--color-interactive-hover);
  }

  .content-detail__purchase-error-escalation a:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }

  .content-detail__purchase-error-dismiss {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--space-6);
    height: var(--space-6);
    padding: 0;
    background: transparent;
    border: none;
    border-radius: var(--radius-sm);
    color: var(--color-text-secondary);
    cursor: pointer;
    transition: var(--transition-colors);
  }

  .content-detail__purchase-error-dismiss:hover {
    color: var(--color-text);
    background: var(--color-surface-secondary);
  }

  .content-detail__purchase-error-dismiss:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* Withdrawn from sale, still the reader's (Codex-ov2ii). The Alert supplies
     the info surface; this lays the icon and text out on one line. */
  :global(.content-detail__access-note) {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    margin-bottom: var(--space-4);
    line-height: var(--leading-normal);
  }

  :global(.content-detail__access-note-icon) {
    flex-shrink: 0;
    margin-top: var(--space-0-5);
  }

  .content-detail__access-note-text {
    flex: 1 1 auto;
    margin: 0;
  }

  .content-detail__access-note-text strong {
    font-weight: var(--font-semibold);
  }

  /* Info banner (409 "already owned" happy-path — Codex-mmju5) */
  .content-detail__purchase-info {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3);
    background: var(--color-info-50, var(--color-surface-secondary));
    border: var(--border-width) var(--border-style)
      var(--color-info-200, var(--color-border));
    border-radius: var(--radius-md);
    flex-wrap: wrap;
  }

  :global(.content-detail__purchase-info-icon) {
    color: var(--color-info-600, var(--color-success-600));
    flex-shrink: 0;
  }

  .content-detail__purchase-info-text {
    flex: 1;
    font-size: var(--text-sm);
    color: var(--color-text);
    margin: 0;
  }

  .content-detail__purchase-info-action {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1) var(--space-3);
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    color: var(--color-interactive);
    text-decoration: none;
    border-radius: var(--radius-sm);
    transition: var(--transition-colors);
  }

  .content-detail__purchase-info-action:hover {
    color: var(--color-interactive-hover);
    background: var(--color-surface-secondary);
  }

  .content-detail__purchase-info-action:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .content-detail__or-divider {
    display: block;
    text-align: center;
    font-size: var(--text-sm);
    color: var(--color-text-muted);
    padding: var(--space-2) 0;
  }

  :global(.content-detail__purchase-btn) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-3) var(--space-6);
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    border-radius: var(--radius-md);
    border: none;
    cursor: pointer;
    transition: var(--transition-colors);
    font-family: inherit;
    background: var(--color-brand-accent);
    color: var(--color-text-on-accent);
    text-decoration: none;
    width: 100%;
  }

  :global(.content-detail__purchase-btn:hover:not(:disabled)) {
    background: var(--color-brand-accent-hover);
    color: var(--color-text-on-accent-hover);
  }

  :global(.content-detail__purchase-btn:disabled) {
    opacity: var(--opacity-70);
    cursor: not-allowed;
  }

  :global(.content-detail__purchase-btn:focus-visible) {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .content-detail__purchase-btn--link {
    text-align: center;
  }

  /* Benefits section — heading promoted to <h2> so page heading order
     stays unbroken (h1 title → h2 benefits/about/description). Codex-jo819 O6. */
  .content-detail__benefits {
    margin-top: var(--space-4);
    padding-top: var(--space-4);
    border-top: var(--border-width) var(--border-style) var(--color-border);
  }

  .content-detail__benefits-heading {
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    color: var(--color-text);
    margin: 0 0 var(--space-3);
  }

  .content-detail__benefits-list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .content-detail__benefits-item {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  :global(.content-detail__benefits-icon) {
    color: var(--color-success-600);
    flex-shrink: 0;
  }

  /* Journey cross-link card (F19/F20) — "part of a journey" + free upsell */
  .content-detail__journey {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5);
    background: var(--color-surface);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
  }

  /* Free-content upsell earns a touch more chrome — the brand-tinted card
     signals the invitation to continue without shouting. */
  .content-detail__journey--free {
    background: var(--color-brand-primary-subtle);
    border-color: var(--color-brand-accent);
  }

  .content-detail__journey-text {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .content-detail__journey-kicker {
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    text-transform: var(--text-transform-label, uppercase);
    letter-spacing: var(--tracking-wider);
    color: var(--color-link-active);
    margin: 0;
  }

  .content-detail__journey-title {
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
    color: var(--color-text);
    margin: 0;
  }

  .content-detail__journey-body {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    line-height: var(--leading-relaxed);
    margin: 0;
  }

  .content-detail__journey-cta {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    align-self: flex-start;
    padding: var(--space-2) var(--space-4);
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    color: var(--color-link);
    text-decoration: none;
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    transition: var(--transition-colors);
  }

  .content-detail__journey-cta:hover {
    color: var(--color-link-hover);
    background: var(--color-surface-secondary);
  }

  .content-detail__journey-cta:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* Free variant: the CTA is the filled invitation, matching the purchase CTA. */
  .content-detail__journey--free .content-detail__journey-cta {
    background: var(--color-brand-accent);
    color: var(--color-text-on-accent);
    border-color: transparent;
  }

  .content-detail__journey--free .content-detail__journey-cta:hover {
    background: var(--color-brand-accent-hover);
    color: var(--color-text-on-accent-hover);
  }

  .content-detail__journey-arrow {
    transition: transform var(--duration-fast) var(--ease-default);
  }

  .content-detail__journey-cta:hover .content-detail__journey-arrow {
    transform: translateX(var(--space-1));
  }

  @media (prefers-reduced-motion: reduce) {
    .content-detail__journey-arrow {
      transition: none;
    }
  }

  /* Description ("About") */
  .content-detail__description {
    margin-top: var(--space-2);
  }

  .content-detail__description-heading {
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
    color: var(--color-text);
    margin: 0 0 var(--space-2);
  }

  .content-detail__description p {
    font-size: var(--text-base);
    color: var(--color-text-secondary);
    line-height: var(--leading-relaxed);
    margin: 0;
    white-space: pre-line;
  }

  /* Article body (written content) */
  .content-detail__body {
    margin-top: var(--space-4);
    padding-top: var(--space-4);
    border-top: var(--border-width) var(--border-style) var(--color-border);
  }

  .content-detail__body--locked {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  /*
    Paywall teaser mask (Codex-79g3m). Shows the first ~400 chars of the
    body fading into the lock CTA below. mask-image is Baseline-widely
    available; -webkit- prefix kept for older Safari cohorts (Ref 02).
  */
  .content-detail__body-teaser {
    font-size: var(--text-base);
    color: var(--color-text-secondary);
    line-height: var(--leading-relaxed);
    max-height: calc(var(--space-24) + var(--space-16));
    overflow: hidden;
    -webkit-mask-image: linear-gradient(
      to bottom,
      rgba(0, 0, 0, 1) 40%,
      rgba(0, 0, 0, 0) 100%
    );
    mask-image: linear-gradient(
      to bottom,
      rgba(0, 0, 0, 1) 40%,
      rgba(0, 0, 0, 0) 100%
    );
  }

  .content-detail__body-teaser p {
    margin: 0 0 var(--space-3);
  }

  .content-detail__body-teaser p:last-child {
    margin-bottom: 0;
  }

  .content-detail__body-lock {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    padding: var(--space-8) var(--space-4);
    background: var(--color-surface-secondary);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    text-align: center;
  }

  :global(.content-detail__body-lock-icon) {
    color: var(--color-text-muted);
    opacity: var(--opacity-70);
  }

  .content-detail__body-lock-text {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    margin: 0;
    max-width: 320px;
    line-height: var(--leading-relaxed);
  }

  /* Skeleton loading states (access check pending) */
  .content-detail__player-skeleton {
    width: 100%;
    height: 100%;
  }

  .skeleton--player {
    width: 100%;
    height: 100%;
    background: linear-gradient(
      90deg,
      var(--color-surface-secondary) 25%,
      var(--color-surface-tertiary) 50%,
      var(--color-surface-secondary) 75%
    );
    background-size: 200% 100%;
    animation: shimmer calc(var(--duration-slower) * 3) infinite;
  }

  .content-detail__body-skeleton {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-6) var(--space-4);
  }

  .skeleton--body-line {
    height: var(--text-base);
    border-radius: var(--radius-sm);
    background: linear-gradient(
      90deg,
      var(--color-surface-secondary) 25%,
      var(--color-surface-tertiary) 50%,
      var(--color-surface-secondary) 75%
    );
    background-size: 200% 100%;
    animation: shimmer calc(var(--duration-slower) * 3) infinite;
    width: 100%;
  }

  .skeleton--body-line--short {
    width: 60%;
  }

  /* The paywall's plan line while the plan names load (Codex-2hxff.91). */
  .skeleton--plan-line {
    display: block;
    width: var(--space-32);
    max-width: 100%;
    height: var(--text-sm);
    border-radius: var(--radius-full);
    background: linear-gradient(
      90deg,
      var(--color-surface-secondary) 25%,
      var(--color-surface-tertiary) 50%,
      var(--color-surface-secondary) 75%
    );
    background-size: 200% 100%;
    animation: shimmer calc(var(--duration-slower) * 3) infinite;
  }

  .content-detail__signin-link {
    align-self: center;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text-secondary);
    text-decoration: underline;
    text-underline-offset: var(--space-0-5);
  }

  .content-detail__signin-link:hover {
    color: var(--color-text);
  }

  @keyframes shimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }

  /* Keyframe animations run at full amplitude under reduced-motion because
     motion.css only collapses --duration-* tokens, not @keyframes bodies
     (Ref 05 §Media §5). Silencing only the three shimmers here — not a
     blanket `*` rule — keeps the lock-pulse signal for users who still need
     to see that content is loading. Codex-9xh1k. */
  @media (prefers-reduced-motion: reduce) {
    .skeleton--audio,
    .skeleton--player,
    .skeleton--body-line,
    .skeleton--plan-line {
      animation: none;
    }
  }

  /* Responsive — title size is fluid via clamp() above, so no breakpoint
     override is needed here (Codex-27w37). */
  @media (--breakpoint-md) {
    .content-detail {
      padding: var(--space-6) var(--space-6) var(--space-10);
    }

    :global(.content-detail__purchase-btn) {
      width: auto;
    }
  }

  /* ── The piece look (Codex-4mxee.9.2; prototype H, kit/piece.css): it lays
     itself out by its own width (container pc), so the same markup is a
     phone's peek or a desktop's page. ── */
  .content-detail[data-look='piece'] {
    container: pc / inline-size;
    max-width: none;
    margin: 0;
    padding: 0;
  }

  .pc-grid {
    display: grid;
    gap: var(--space-8);
    max-inline-size: 60rem;
    margin-inline: auto;
    padding: var(--space-4) var(--space-4) calc(var(--space-16) + env(safe-area-inset-bottom, 0px));
  }

  .pc-col,
  .pc-words,
  .pc-aside {
    display: grid;
    align-content: start;
    min-inline-size: 0;
  }

  .pc-col {
    gap: var(--space-5);
  }

  .pc-words {
    gap: var(--space-4);
  }

  .pc-aside {
    gap: var(--space-8);
  }

  /* The hero: the stage frames its own picture; the box adds nothing. */
  .pc-col > .content-detail__player {
    margin: 0;
    min-height: 0;
  }

  .pc-picture {
    overflow: clip;
    aspect-ratio: 21 / 9;
    border-radius: var(--radius-lg);
    background: var(--color-surface-secondary);
  }

  .pc-picture :global(img) {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  /* A locked film's hero (H, kit/piece.css .pc-glass--pill): its still
     picture and one glass pill. Light ink over a picture in either theme. */
  .pc-preview-start {
    position: relative;
    isolation: isolate;
    display: grid;
    place-items: center;
    aspect-ratio: 16 / 9;
    overflow: clip;
    border-radius: var(--radius-lg);
    background: var(--color-surface-secondary);
    color: white;
  }

  .pc-preview-start .content-detail__preview-image {
    position: absolute;
    inset: 0;
    z-index: -2;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .pc-preview-start__shade {
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(
      to top,
      color-mix(in oklab, black 55%, transparent),
      transparent 45%,
      color-mix(in oklab, black 25%, transparent)
    );
  }

  .pc-preview-start__pill {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    block-size: var(--space-12);
    padding-inline: var(--space-5);
    border: var(--border-width) var(--border-style) color-mix(in oklab, white 24%, transparent);
    border-radius: var(--radius-full);
    background: color-mix(in oklab, black 36%, transparent);
    backdrop-filter: blur(var(--blur-lg)) saturate(1.6);
    -webkit-backdrop-filter: blur(var(--blur-lg)) saturate(1.6);
    box-shadow:
      inset 0 1px 0 color-mix(in oklab, white 42%, transparent),
      0 var(--space-1) var(--space-4) color-mix(in oklab, black 25%, transparent);
    color: inherit;
    font: inherit;
    font-weight: var(--font-semibold);
    cursor: pointer;
  }

  .pc-preview-start__pill:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .pc-crumb {
    margin: 0;
  }

  /* H's crumb link (kit/piece.css `.pc-link`): underlined and semibold, so
     it reads as a way in. The default look's breadcrumb keeps its own. */
  .pc-crumb .content-detail__breadcrumb-link {
    font-weight: var(--font-semibold);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .pc-title {
    font-family: var(--font-heading, inherit);
    font-size: var(--text-3xl);
    font-weight: var(--font-bold);
    line-height: var(--leading-tight);
    color: var(--color-heading, var(--color-text));
  }

  .pc-title:focus {
    outline: none;
  }

  .pc-title:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-1);
    border-radius: var(--radius-sm);
  }

  .pc-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin: calc(-1 * var(--space-2)) 0 0;
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
  }

  .pc-meta__topic {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .pc-meta__topic:hover {
    color: var(--color-text);
  }

  .pc-meta__topic:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }

  .pc-badge {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding: 0 var(--space-2);
    border-radius: var(--radius-full);
    background: var(--color-surface-secondary);
    color: var(--color-text);
    font-weight: var(--font-semibold);
    line-height: var(--space-6);
  }

  .pc-badge[data-done] {
    background: var(--color-interactive-subtle);
    color: var(--color-link);
  }

  @container pc (min-width: 40rem) {
    .pc-title {
      font-size: var(--text-4xl);
    }
  }

  @container pc (min-width: 48rem) {
    .pc-grid {
      padding-inline: var(--space-6);
    }
  }

  /* A wide page: the piece, with Up next and More beside it (H's plook=side). */
  @container pc (min-width: 64rem) {
    .pc-grid:has(> .pc-aside) {
      max-inline-size: 84rem;
      grid-template-columns: minmax(0, 1fr) 22rem;
      column-gap: var(--space-10);
    }

    /* align-self: start, or the stretched item fills its row and sticky has nowhere to move. */
    .pc-aside {
      position: sticky;
      inset-block-start: var(--space-4);
      align-self: start;
    }

    .pc-grid[data-kind='written'] .pc-words {
      max-inline-size: 42rem;
    }
  }

  /* Narrow: the hero runs edge to edge. */
  @container pc (max-width: 47.9375rem) {
    .pc-col {
      display: contents;
    }

    .pc-grid {
      row-gap: var(--space-5);
      padding-block-start: 0;
    }

    .pc-col > .content-detail__player,
    .pc-picture {
      inline-size: auto;
      margin-inline: calc(-1 * var(--space-4));
    }

    .pc-picture,
    .pc-col > .content-detail__player :global(:is(.player-stage__box, .player-stage__start, .content-detail__preview)) {
      border-radius: 0;
    }
  }
</style>
