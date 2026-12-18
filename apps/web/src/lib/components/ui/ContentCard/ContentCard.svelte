<!--
  @component ContentCard

  Unified content card for all contexts: browse grids, featured sections,
  compact sidebars, and continue-watching carousels.

  @prop {'grid' | 'featured' | 'compact' | 'resume'} variant - Layout variant
  @prop {'default' | 'row'} layout - Layout mode override. 'row' is an
        additive horizontal-row treatment currently used by `contentType='audio'`
        cards to read as a music-app playlist row (album art left, title +
        waveform strip + meta stacked right). Leaves other variants/content
        types untouched so existing callers keep their vertical-tile look.
  @prop {string} id - Unique content identifier
  @prop {string} title - Content title
  @prop {string} thumbnail - Thumbnail image URL
  @prop {string} description - Content description (shown in 'featured' variant only)
  @prop {'video' | 'audio' | 'article'} contentType - Type of content
  @prop {number} duration - Duration in seconds
  @prop {{ username?; displayName?; avatar? }} creator - Creator info (shown in grid/featured)
  @prop {Snippet} actions - Custom action buttons
  @prop {string} href - Link URL
  @prop {boolean} loading - Show skeleton loading state
  @prop {object | null} progress - Playback progress data
  @prop {{ amount; currency } | null} price - Price info (null = hidden, 0 = Free)
  @prop {boolean} purchased - Whether user has purchased this content
  @prop {boolean} included - Whether user's subscription/membership covers this content
  @prop {'16:9' | '1:1' | '3:4' | '3:2'} shape - Explicit media aspect ratio
        (drives `data-shape`); overrides the per-content-type default
  @prop {'auto' | 'transparent' | 'solid'} chrome - Card chrome mode;
        'transparent' = no background/border until hover
  @prop {boolean} titleInCover - Render article eyebrow+title inside the media
        tile over a scrim; defaults to AUTO (article + shape 1:1/3:4)
  @prop {boolean} normalizeRatio - @deprecated alias for shape="16:9"
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import * as m from '$paraglide/messages';
  import {
    coverCropSizes,
    DEFAULT_SIZES,
    getThumbnailSrcset,
  } from '$lib/utils/image';
  import { formatDuration, formatDurationHuman } from '$lib/utils/format';
  import { calculateProgressPercent } from '$lib/utils/progress';
  import { Avatar, AvatarImage, AvatarFallback } from '../Avatar';
  import { Skeleton } from '../Skeleton';
  import { PriceBadge } from '../PriceBadge';
  import { PlayIcon, MusicIcon, FileTextIcon, ArrowRightIcon, SparkleIcon } from '$lib/components/ui/Icon';
  import { extractPlainText } from '@codex/validation/pure';
  import { contentAccessAction, contentToCard } from '$lib/card-styles/adapters';
  import type { CardAccess } from '$lib/card-styles/card-model';
  import { getCardStyleContext } from '$lib/card-styles/context';
  import { StyledCard } from '../StyledCard';
  import AudioWaveform from './AudioWaveform.svelte';
  import {
    hasPlayerHost,
    player,
    type PlayablePiece,
  } from '$lib/components/player/global-player.svelte';
  import { offerPlayable, queueFrom } from '$lib/components/player/queue';

  /**
   * Format a duration (in seconds) as a human-readable reading-time label
   * — `"5 min read"`, `"1 hr 10 min read"`, `"1 hr read"`. Returns an empty
   * string for falsy input so callers can `{#if readTime}` guard.
   *
   * Local to ContentCard rather than shared from `$lib/utils/format`
   * because `formatDurationHuman` returns terse `5m` / `1h 5m` forms that
   * read as playback duration, not reading time. Article cards benefit
   * from the verbose `min read` suffix — it signals intent.
   */
  function formatReadTime(seconds: number | null | undefined): string {
    if (!seconds || seconds <= 0) return '';
    const totalMinutes = Math.max(1, Math.round(seconds / 60));
    if (totalMinutes < 60) return `${totalMinutes} min read`;
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (mins === 0) return `${hours} hr read`;
    return `${hours} hr ${mins} min read`;
  }

  interface Props extends HTMLAttributes<HTMLDivElement> {
    variant?: 'grid' | 'featured' | 'compact' | 'resume';
    /**
     * Additive horizontal "music playlist row" mode (album art left,
     * title + waveform + meta right). Audio-only; opt-in so existing
     * grid/list/compact usages keep the vertical-tile shape.
     */
    layout?: 'default' | 'row';
    /**
     * Catalog/discovery surfaces (Discover, Explore, org-landing All-content,
     * mixed-type carousels) opt in so audio renders as a horizontal row
     * instead of a square video-lookalike. Curated list surfaces (Library,
     * RelatedContent, CommandPalette, creator pages, ContentDetailView)
     * leave it off. AudioWall passes `layout='row'` directly and bypasses
     * this gate.
     */
    autoPromoteAudio?: boolean;
    id: string;
    title: string;
    thumbnail?: string | null;
    description?: string | null;
    contentType?: 'video' | 'audio' | 'article';
    duration?: number | null;
    creator?: {
      username?: string;
      displayName?: string;
      avatar?: string | null;
    };
    actions?: Snippet;
    /**
     * Drawn over the whole card, inside its own box and corners, above its
     * link: a card that becomes its own menu (For you's Continue,
     * Codex-4mxee.5.2). Optional; it positions itself.
     */
    overlay?: Snippet;
    /**
     * The whole card plays it here, small, rather than opening its page
     * (For you's Continue, Codex-4mxee.10.6; prototype H, kit/app.js
     * `ct-item`: "a tap on a Continue card RESUMES"). Only where it would
     * play here at all (an open film or recording, the org hosting the
     * player); an article, or one it cannot play, still opens its page. The
     * page stays one tap away in the card's own menu (Details).
     */
    bodyPlays?: boolean;
    /**
     * What it takes, in words, when the caller has decided it (For you,
     * Codex-4mxee.5.4): "Members", a price, "Bought". Given, it stands in for
     * the price badge, on every variant, under the title; `null` is open to
     * you and says nothing. Left out, the badge reads the access props.
     */
    takes?: string | null;
    /**
     * Still to buy, decided by the caller with `takes` (For you's and the
     * kind views' `cardTakes`): a styled card's verb is Buy, as prototype H.
     */
    buy?: boolean;
    /**
     * What an open piece is, in the foot of a styled card where it takes
     * nothing ("Free", "Free for followers", "Included with membership";
     * prototype H's card). The Today card does not draw it.
     */
    accessLine?: string | null;
    /** With `accessLine`: what opens it (H's `d.access`), for a styled card. */
    openAccess?: CardAccess | null;
    href?: string;
    loading?: boolean;
    progress?: {
      positionSeconds?: number;
      durationSeconds?: number;
      completed?: boolean;
      percentComplete?: number;
    } | null;
    price?: {
      amount: number;
      currency: string;
    } | null;
    purchased?: boolean;
    included?: boolean;
    /** Content-level access strategy from DB (forwarded to PriceBadge) */
    contentAccessType?: 'free' | 'paid' | 'followers' | 'subscribers' | 'team' | null;
    /** Whether the user follows this org (contextualizes followers badge) */
    isFollower?: boolean;
    /**
     * The plans that include subscriber-gated content, as the badge says
     * them ("Basic and above", "Pro only": `planBadgeLabel`, Codex-2hxff.91).
     */
    tierName?: string | null;
    /** Content category (shown as overlay tag on thumbnail) */
    category?: string | null;
    /**
     * Creator-flagged feature flag (DB `content.featured`). When true on a
     * browse-surface grid/list card, the thumbnail gains a soft brand-accent
     * glow, the card keeps a PERSISTENT brand-tinted surface (even under
     * transparent chrome, so it pops instead of fading), and a small
     * "Featured" pill (sparkle + label) sits bottom-left. Suppressed on
     * `featured`/`compact`/`resume` variants and audio-row layout — those
     * have their own promotional/structural treatment.
     */
    featured?: boolean;
    /**
     * Subscription-backed access state for library surfaces (Codex-k7ppt).
     *
     * Only library/continue-watching consumers set this. Browse grids leave
     * it undefined and get the existing visual treatment.
     *
     *   'active'     — no change
     *   'cancelling' — corner 'Ends {date}' badge, card still fully accessible
     *   'past_due'   — corner 'Payment failed — update payment' badge, card still
     *                  fully accessible while Stripe retries (owner decision P-3)
     *   'revoked'    — dimmed card + hover CTA 'Subscription ended — reactivate'
     *   'disputed'   — dimmed card + label 'Paused: payment dispute', always
     *                  shown; it links to the card's own `href`, where the
     *                  content page explains (Codex-2hxff.60)
     */
    accessState?: 'active' | 'cancelling' | 'past_due' | 'revoked' | 'disputed';
    /** ISO period-end date, paired with accessState='cancelling' for the badge copy. */
    accessStatePeriodEnd?: string | null;
    /**
     * Destination for the reactivate/update-payment affordance. Defaults to
     * /account/subscriptions. Not used for 'disputed'.
     */
    accessStateActionHref?: string;
    /**
     * Explicit media aspect-ratio, driving a `data-shape` attribute + CSS
     * `aspect-ratio` on the thumbnail. Overrides the per-content-type
     * defaults (audio 1:1, article 3:2, video 16:9). Set per-section so a
     * row of cards reads as one rhythm:
     *   '16:9' — video / normalized mixed rows
     *   '1:1'  — audio square, square editorial
     *   '3:4'  — portrait (creators, new-this-week rail)
     *   '3:2'  — wide editorial crop
     * Leave undefined to keep the natural per-type ratio.
     */
    shape?: '16:9' | '1:1' | '3:4' | '3:2';
    /**
     * Card chrome mode:
     *   'auto'        — default; base cards are filled, article/audio-row
     *                   carry their own transparent-until-hover treatment.
     *   'transparent' — no background/border until hover (catalogue grids +
     *                   carousel tracks that sit on a section background).
     *   'solid'       — force the filled surface even for types that would
     *                   otherwise render transparent.
     */
    chrome?: 'auto' | 'transparent' | 'solid';
    /**
     * Article "title-in-cover" overlay — renders the eyebrow + title INSIDE
     * the media tile, bottom-aligned over a scrim gradient, with the image
     * as an optional underlay (brand-tinted gradient cover when no image).
     * Leave undefined for AUTO: on when `contentType==='article'` and the
     * resolved shape is `1:1` or `3:4`. Pass an explicit boolean to force it
     * on/off regardless of shape.
     */
    titleInCover?: boolean;
    /**
     * @deprecated Use `shape="16:9"` instead. Kept as a backward-compatible
     * alias — `normalizeRatio={true}` resolves to `shape='16:9'`. Live
     * consumers still pass this; WP-11 migrates them to `shape`.
     */
    normalizeRatio?: boolean;
    /**
     * How wide the card is drawn, as a `sizes` for the cover <img>. Defaults
     * to `DEFAULT_SIZES`, a card in the 1→2→3-column `.content-grid`
     * (Codex-kk9nv.1). `sizes` drives resource SELECTION, not layout, so a
     * wrong one shows as a soft or heavy image rather than a broken one.
     *
     * A caller of another shape (a rail, a 4-column grid) passes its own, the
     * way CataloguePreviewTile does. Give the CARD's width: the cover's crop is
     * added here (`coverSizes`).
     */
    sizes?: string;
  }

  const {
    variant = 'grid',
    sizes = DEFAULT_SIZES,
    layout = 'default',
    autoPromoteAudio = false,
    id,
    title,
    thumbnail,
    description,
    contentType = 'video',
    duration,
    creator,
    actions,
    overlay,
    bodyPlays = false,
    takes,
    buy = false,
    accessLine = null,
    openAccess = null,
    href = '#',
    loading = false,
    progress = null,
    price = null,
    purchased = false,
    included = false,
    contentAccessType = null,
    isFollower = false,
    tierName = null,
    category = null,
    featured = false,
    accessState = 'active',
    accessStatePeriodEnd = null,
    accessStateActionHref = '/account/subscriptions',
    shape,
    chrome = 'auto',
    titleInCover,
    normalizeRatio = false,
    class: className,
    ...rest
  }: Props = $props();

  // The org's card style (Codex-7104r, plan D4). Today is this component's
  // own markup, below, untouched; any other style draws the same props as
  // the card styles' one card. A loading card keeps its own skeleton (D12).
  const cardStyle = getCardStyleContext();
  const styledCard = $derived(
    cardStyle.style !== 'today' && !loading
      ? contentToCard({
          variant,
          layout,
          autoPromoteAudio,
          title,
          href,
          thumbnail,
          sizes,
          description,
          contentType,
          duration,
          creator,
          progress,
          price,
          purchased,
          included,
          contentAccessType,
          isFollower,
          tierName,
          category,
          featured,
          accessState,
          accessStatePeriodEnd,
          accessStateActionHref,
          takes,
          buy,
          accessLine,
          openAccess,
        })
      : null
  );
  const styledAccessAction = $derived(
    styledCard
      ? contentAccessAction({ accessState, accessStateActionHref, href })
      : undefined
  );

  /* WATCH OR LISTEN PLAYS IT HERE (Codex-4mxee.8.2; prototype H, pgo=here):
     where the org layout hosts the one player, an open video or recording's
     action starts it small, where you are; the rest of the card still opens
     its page. Read still opens the article. Not for a piece still to buy or
     one that takes something (the caller's `takes`), nor a paused one. */
  const hosted = hasPlayerHost();
  const playable = $derived<PlayablePiece | null>(
    hosted &&
      styledCard &&
      (contentType === 'video' || contentType === 'audio') &&
      !buy &&
      !takes &&
      accessState !== 'revoked' &&
      accessState !== 'disputed' &&
      href !== '#'
      ? {
          id,
          kind: contentType,
          title,
          href,
          poster: thumbnail ?? null,
          durationSeconds: duration ?? null,
          line: [
            contentType === 'audio' ? m.content_type_audio() : m.content_type_video(),
            formatDurationHuman(duration),
          ]
            .filter(Boolean)
            .join(', '),
          takes:
            contentAccessType === 'paid'
              ? 'buy'
              : contentAccessType === 'followers'
                ? 'follow'
                : contentAccessType === 'subscribers' || contentAccessType === 'team'
                  ? 'members'
                  : null,
        }
      : null
  );

  // On the page, for Up next: the cards after the pressed one in its row.
  $effect(() => {
    if (playable) return offerPlayable(playable);
  });

  const styledPlay = $derived(
    playable
      ? {
          id: playable.id,
          onclick: (from: HTMLElement) => {
            const piece = playable;
            if (!piece) return;
            const q = queueFrom(from, piece.id);
            player.start(piece, { queue: q.pieces, from: q.from });
          },
        }
      : undefined
  );

  /**
   * The card as StyledCard draws it: with `bodyPlays`, its one action (the
   * title, stretched over the card) is a button that plays it here, named
   * as H's play is ("Continue <title>"). A button, not a link that does not
   * go where it says.
   */
  const styledShown = $derived(
    styledCard && bodyPlays && styledPlay
      ? {
          ...styledCard,
          action: {
            onclick: (event: MouseEvent) =>
              styledPlay.onclick(event.currentTarget as HTMLElement),
            ariaLabel: m.card_play_here({ title }),
          },
        }
      : styledCard
  );

  const titleId = $derived(`cc-title-${id}`);
  const profileHref = $derived(creator?.username ? `/@${creator.username}` : '#');
  const progressPercent = $derived(calculateProgressPercent(progress));
  const hasProgress = $derived(progress != null && (progress.completed || progressPercent > 0));
  const isCompleted = $derived(progress?.completed ?? false);

  const resumeTime = $derived(formatDuration(progress?.positionSeconds ?? 0));

  // Resume-variant per-type copy. Video keeps the classic "Resume from X:XX"
  // timecode. Audio reads as "Listen from X:XX" — same timecode shape but
  // the verb carries audio context. Articles are scroll-based, not
  // time-based, so the label shows the percent complete instead.
  const resumeFromText = $derived.by(() => {
    if (contentType === 'article') {
      return m.library_resume_read_from({
        percent: String(progressPercent),
      });
    }
    if (contentType === 'audio') {
      return m.library_resume_listen_from({ time: resumeTime });
    }
    return m.library_resume_from({ time: resumeTime });
  });
  const resumePillText = $derived.by(() => {
    if (contentType === 'article') return m.library_resume_reading();
    if (contentType === 'audio') return m.library_resume_listening();
    return m.library_resume();
  });

  // Audio-row resolves when caller opts in two ways: explicit `layout='row'`
  // (AudioWall) OR `autoPromoteAudio` on a grid-variant audio card (catalog
  // surfaces). Other callers keep the square vertical tile.
  const isAutoPromoted = $derived(
    autoPromoteAudio &&
      layout === 'default' &&
      variant === 'grid' &&
      contentType === 'audio',
  );
  const resolvedLayout = $derived<'default' | 'row'>(
    layout === 'row' || isAutoPromoted ? 'row' : 'default',
  );
  const isAudioRow = $derived(resolvedLayout === 'row' && contentType === 'audio');

  const isArticle = $derived(contentType === 'article');

  // Resolved media shape. `normalizeRatio` is a deprecated alias for
  // `shape='16:9'`; an explicit `shape` always wins, otherwise no `data-shape`
  // is emitted and the CSS default cascade applies. The homogenised browse grid
  // (Codex-p7wc8) opts in PER CALL-SITE via shape="3:4" + titleInCover
  // (explore/library/discover) rather than changing this default — so curated
  // surfaces (RelatedContent, creator pages, org landing, BrowseModule) keep
  // their own treatment and nothing flips unasked.
  const resolvedShape = $derived<'16:9' | '1:1' | '3:4' | '3:2' | undefined>(
    shape ?? (normalizeRatio ? '16:9' : undefined),
  );

  // How wide the cover's picture is drawn (Codex-kk9nv.1). The thumbnail
  // covers its frame, so a picture wider than the frame (a 16:9 photo in a
  // 3:4 browse tile) is drawn wider than the card, and `sizes` is scaled for
  // it. Only the grid and resume frames have a fixed shape to scale by: the
  // resolved shape, else the type's own (video 16:9, audio 1:1, article 3:2).
  // A picture that does not record its size is taken as 16:9 whatever the
  // type: a video poster is the video's frame, and an upload is made in the
  // thumbnail field's 16:9 preview. A square one is then over-declared, which
  // costs bytes, never sharpness.
  const SHAPE_RATIO = { '16:9': 16 / 9, '1:1': 1, '3:4': 3 / 4, '3:2': 3 / 2 };
  const TYPE_RATIO = { video: 16 / 9, audio: 1, article: 3 / 2 };
  const UPLOAD_RATIO = 16 / 9;
  const coverSizes = $derived.by(() => {
    if (variant !== 'grid' && variant !== 'resume') return sizes;
    const frameRatio = resolvedShape
      ? SHAPE_RATIO[resolvedShape]
      : TYPE_RATIO[contentType];
    return coverCropSizes(sizes, frameRatio, thumbnail, UPLOAD_RATIO);
  });

  // Title-in-cover: eyebrow + title over the cover on a scrim, each type
  // carrying its own flair (audio waveform, video play-ring, article dropcap).
  // AUTO for shaped articles (the long-standing editorial default); every other
  // type opts in EXPLICITLY via `titleInCover`. The homogenised browse grids
  // (explore/library/discover) pass it so audio/video tiles join the treatment;
  // curated surfaces don't, so it never leaks into a caller that didn't ask.
  // (Codex-p7wc8)
  const showTitleInCover = $derived(
    titleInCover ??
      (isArticle && (resolvedShape === '1:1' || resolvedShape === '3:4')),
  );

  // First letter of the title — the imageless cover renders it as a ghosted
  // serif dropcap flair for articles (the type's signature). (Codex-p7wc8)
  const coverInitial = $derived((title ?? '').trim().charAt(0).toUpperCase());

  // Audio grid/featured tiles ALWAYS read as audio: the cover image (or a
  // brand-gradient fallback) sits BEHIND a decorative waveform + a centred
  // play glyph, so a real thumbnail can't masquerade as a video tile. The
  // compact `cc--audio-row` playlist layout keeps its own treatment, so
  // this is gated to the vertical grid/featured tiles only. Decorative /
  // navigational only — the whole card is already a link.
  // Audio's old grid overlay (waveform + play glyph with metadata BELOW) is
  // now superseded by the title-in-cover flair on grid tiles — so it only
  // remains for the `featured` hero variant, which isn't title-in-cover yet.
  // (Codex-p7wc8)
  const showAudioMedia = $derived(
    contentType === 'audio' &&
      !isAudioRow &&
      !showTitleInCover &&
      (variant === 'grid' || variant === 'featured'),
  );

  // 'auto' chrome emits no attribute, so legacy callers keep the default
  // cascade. `resolvedShape` is already undefined when unset, so it binds to
  // `data-shape` directly (no separate derived needed).
  const chromeAttr = $derived(chrome !== 'auto' ? chrome : undefined);

  // Audio-row renders a compact creator · duration meta inline, so the
  // stacked creator row/avatar is suppressed to avoid duplication. Articles
  // render a compact text byline in the meta row, so we suppress the avatar
  // row there too.
  // In-body creator row (avatar + name under the title). Suppressed for
  // title-in-cover tiles — those carry the byline in the below-cover caption
  // instead, so it isn't duplicated. (Codex-p7wc8)
  const showCreator = $derived(
    (variant === 'grid' || variant === 'featured') &&
      !isAudioRow &&
      !isArticle &&
      !showTitleInCover
  );
  // Description lives under the title in vertical tiles. For audio-row the
  // waveform + meta already fill that slot. Articles are text-led and
  // always carry an excerpt regardless of variant so readers can judge
  // each card before clicking.
  const showDescription = $derived(
    !!description && !isAudioRow && !showTitleInCover &&
    (variant === 'featured' || variant === 'grid' || isArticle)
  );

  // Cover excerpt — a short preview under the title INSIDE the scrim, for any
  // title-in-cover tile (generalises the old article-only cover excerpt so
  // audio/video tiles read as content too). (Codex-p7wc8)
  const coverExcerpt = $derived.by(() => {
    if (!showTitleInCover || !description) return '';
    const plain = extractPlainText(description);
    return plain.length > 120 ? plain.slice(0, 117).trimEnd() + '…' : plain;
  });

  // Below-cover caption (avatar + creator name) for every title-in-cover
  // tile, giving audio/video the same media-plus-byline baseline articles
  // already had. (Codex-p7wc8)
  const captionName = $derived(creator?.displayName ?? creator?.username ?? '');
  const showCaption = $derived(showTitleInCover && !!captionName);
  const showPriceBadge = $derived(
    takes === undefined &&
    variant !== 'compact' && variant !== 'resume' &&
    (price != null || purchased || included || contentAccessType != null)
  );

  // Hybrid = purchasable AND tier-included, viewer has neither. PriceBadge
  // does the two-line render; ContentCard just opts in via `stacked`.
  const isHybrid = $derived(
    contentAccessType === 'paid' &&
      !!tierName &&
      !purchased &&
      !included &&
      price != null &&
      price.amount > 0
  );

  // Featured decoration is reserved for standard browse tiles. The
  // `featured` variant is already a hero promotion (double-up = noise);
  // compact/resume strip non-essentials; audio-row is a playlist item.
  const showFeaturedTreatment = $derived(
    featured &&
      variant !== 'featured' &&
      variant !== 'compact' &&
      variant !== 'resume' &&
      resolvedLayout === 'default'
  );
  const showResumeInfo = $derived(variant === 'resume');

  // ── Article editorial treatment ──────────────────────────────────────
  // Every article card — in every surface — carries the same triad:
  //   • ARTICLE · Category head-line above the title
  //   • plain-text excerpt (160-char cap, matches ArticleEditorial)
  //   • byline (creator name) + read-time meta line
  // Keeps parity with ArticleEditorial secondary rows while letting the
  // shared card primitive express the same editorial intent.
  const articleExcerpt = $derived.by(() => {
    if (!isArticle || !description) return '';
    const plain = extractPlainText(description);
    return plain.length > 160 ? plain.slice(0, 157).trimEnd() + '…' : plain;
  });
  const articleReadTime = $derived(isArticle ? formatReadTime(duration) : '');
  const articleByline = $derived(
    isArticle ? (creator?.displayName ?? creator?.username ?? '') : ''
  );
  // Two homes for the article byline/read-time line:
  //   • showArticleMeta   — inline in the body, for text-led (non
  //                         title-in-cover) article cards.
  //   • showArticleCaption — a below-media caption row for title-in-cover
  //                         articles (title lives INSIDE the cover), so the
  //                         card gains the same "media + caption" baseline
  //                         as video/audio tiles and aligns in mixed rows.
  const showArticleMeta = $derived(
    isArticle && !showTitleInCover && (!!articleByline || !!articleReadTime)
  );

  // ── Media-type kind-line ─────────────────────────────────────────────
  // `TYPE · Category` small-caps head-line shown above the title on every
  // non-compact, non-resume, non-audio-row, non-featured card. Generalises
  // the article-only treatment so audio and video cards carry the same
  // typographic signal (parity). Palette stays neutral — no coloured pill,
  // no per-type accent colour (R12 neutrality; see
  // feedback_neutral_card_palette.md).
  const kindTypeLabel = $derived(
    contentType ? contentType.toUpperCase() : ''
  );
  const kindLabel = $derived(
    kindTypeLabel && category
      ? `${kindTypeLabel} \u00B7 ${category}`
      : kindTypeLabel
  );
  // Featured variant already carries full metadata in its overlay body
  // (description + creator), so suppressing the kind-line avoids visual
  // duplication against the eyebrow-style hierarchy already in play.
  // Audio-row has its own `.cc__audio-meta` treatment. Compact + resume
  // deliberately strip non-essential copy.
  const showKindLine = $derived(
    !!kindTypeLabel &&
      variant !== 'compact' &&
      variant !== 'resume' &&
      variant !== 'featured' &&
      !isAudioRow
  );

  // ── Access-state decoration (Codex-k7ppt) ─────────────────────────────
  // Cancelling and past_due: card stays fully interactive; small corner badge
  // (a failed renewal keeps access while Stripe retries the card).
  // Revoked: card is dimmed + hover CTA overlay.
  // Disputed: dimmed the same way; its label is always shown, because on
  // desktop it is the only explanation the library gives (Codex-2hxff.60).
  const isDimmed = $derived(accessState === 'revoked' || accessState === 'disputed');
  const accessCtaLabel = $derived(
    accessState === 'revoked'
      ? m.library_access_subscription_ended()
      : accessState === 'disputed'
        ? m.access_paused_dispute_label()
        : ''
  );
  const accessCtaHref = $derived(
    accessState === 'disputed' ? href : accessStateActionHref
  );
  // Format the period-end date for the 'Ends {date}' badge using the
  // user's locale. Short form keeps the badge compact.
  const accessBadgeText = $derived.by(() => {
    if (accessState === 'past_due') return m.library_access_payment_failed();
    if (accessState !== 'cancelling' || !accessStatePeriodEnd) return '';
    const d = new Date(accessStatePeriodEnd);
    if (Number.isNaN(d.getTime())) return '';
    const formatted = d.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
    });
    return m.library_access_ends_on({ date: formatted });
  });
</script>

{#if styledShown}
<StyledCard
  card={styledShown}
  style={cardStyle.style}
  vars={cardStyle.vars}
  {actions}
  accessAction={styledAccessAction}
  {overlay}
  play={styledPlay}
/>
{:else}
<article
  class="cc {className ?? ''}"
  class:cc--loading={loading}
  class:cc--access-dimmed={isDimmed}
  class:cc--audio-row={isAudioRow}
  class:cc--title-in-cover={showTitleInCover}
  class:cc--article-captioned={showCaption}
  class:cc--featured-item={showFeaturedTreatment}
  data-variant={variant}
  data-layout={resolvedLayout !== 'default' ? resolvedLayout : undefined}
  data-content-type={contentType || undefined}
  data-shape={resolvedShape}
  data-chrome={chromeAttr}
  data-access-state={accessState !== 'active' ? accessState : undefined}
  aria-labelledby={!loading ? titleId : undefined}
  {...rest}
>
  {#if loading}
    <div class="cc__thumb cc__thumb--skeleton">
      <Skeleton width="100%" height="100%" />
    </div>
    <div class="cc__body">
      <Skeleton width="75%" height="1.25rem" />
      <Skeleton width="50%" height="1rem" />
      <Skeleton width="60%" height="1rem" />
    </div>
  {:else}
    <!-- Thumbnail -->
    <div
      class="cc__thumb"
      class:cc__thumb--featured={showFeaturedTreatment}
      class:cc__thumb--audio-media={showAudioMedia}
    >
      {#if showTitleInCover}
        <!-- Title-in-cover (all types): the cover is the uploaded image or a
             shared brand-gradient fallback, with a per-type FLAIR layer
             (audio → waveform + play disc, video → play-ring, article →
             ghosted serif dropcap) sitting behind the scrimmed title. The
             flair is decorative/navigational — the whole card is the link.
             (Codex-p7wc8) -->
        <!-- Brand cover is ALWAYS painted behind — a 404, or a no-JS /
             pre-hydration load error (before the onerror listener attaches),
             reveals the gradient with no handler required. The image is
             promoted above it (`.cc--title-in-cover .cc__image`); onerror is a
             progressive enhancement that hides the broken <img>. (Codex-p7wc8) -->
        <div class="cc__cover cc__cover--brand"></div>
        {#if thumbnail}
          <img
            src={thumbnail}
            srcset={getThumbnailSrcset(thumbnail)}
            sizes={coverSizes}
            alt={m.content_thumbnail_alt({ title })}
            loading="lazy"
            decoding="async"
            class="cc__image"
            onerror={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
        {/if}
        <div class="cc__flair" aria-hidden="true">
          {#if contentType === 'audio'}
            <!-- The card sizes its OWN box and the waveform fills it at its
                 own 100% (Codex-gxe2p), as CataloguePreviewTile does: a
                 class passed into AudioWaveform loses to its scoped
                 `.waveform` size rule. -->
            <span class="cc__flair-wave"><AudioWaveform {id} bars={40} /></span>
            <span class="cc__flair-disc"><PlayIcon size={26} /></span>
          {:else if contentType === 'video'}
            <span class="cc__flair-ring"><PlayIcon size={26} /></span>
          {:else if contentType === 'article' && !thumbnail && coverInitial}
            <span class="cc__flair-dropcap">{coverInitial}</span>
          {/if}
        </div>
      {:else if showAudioMedia}
        <!-- Audio grid/featured tile: cover image (or brand-gradient
             fallback) BEHIND a decorative waveform + centred play glyph, so
             audio never masquerades as a silent video tile. The waveform
             reads over any cover thanks to the scrim on `.cc__audio-overlay`.
             Purely navigational — the card itself is the link. -->
        <div class="cc__cover cc__cover--audio"></div>
        {#if thumbnail}
          <img
            src={thumbnail}
            srcset={getThumbnailSrcset(thumbnail)}
            sizes={coverSizes}
            alt={m.content_thumbnail_alt({ title })}
            loading="lazy"
            decoding="async"
            class="cc__image"
            onerror={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
        {/if}
        <div class="cc__audio-overlay" aria-hidden="true">
          <AudioWaveform {id} bars={32} class="cc__audio-overlay-waveform" />
          <span class="cc__audio-play">
            <PlayIcon size={32} />
          </span>
        </div>
      {:else if thumbnail}
        <img
          src={thumbnail}
          srcset={getThumbnailSrcset(thumbnail)}
          sizes={coverSizes}
          alt={m.content_thumbnail_alt({ title })}
          loading="lazy"
          decoding="async"
          class="cc__image"
          onerror={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; (e.currentTarget as HTMLImageElement).nextElementSibling?.classList.remove('hidden'); }}
        />
        <div class="cc__placeholder hidden">
          {#if contentType === 'video'}
            <PlayIcon size={32} />
          {:else if contentType === 'audio'}
            <!-- Audio fallback when the real thumbnail fails to load, for
                 the non-overlay audio variants (compact/list/resume — grid
                 and featured use `.cc__audio-overlay` above). On audio-row
                 cards the inline waveform strip under the title already
                 carries the audio signature, so a second waveform in the
                 album-art tile is redundant — fall back to the neutral
                 music-note icon instead. The remaining variants keep the
                 waveform tile as their identity signal. -->
            {#if isAudioRow}
              <MusicIcon size={32} />
            {:else}
              <AudioWaveform {id} variant="thumb" class="cc__thumb-waveform" />
            {/if}
          {:else}
            <FileTextIcon size={32} />
          {/if}
        </div>
      {:else}
        <div class="cc__placeholder">
          {#if contentType === 'video'}
            <PlayIcon size={32} />
          {:else if contentType === 'audio'}
            <!-- Audio with no thumbnail — see the fallback comment above. -->
            {#if isAudioRow}
              <MusicIcon size={32} />
            {:else}
              <AudioWaveform {id} variant="thumb" class="cc__thumb-waveform" />
            {/if}
          {:else}
            <FileTextIcon size={32} />
          {/if}
        </div>
      {/if}

      <!-- Duration — small editorial caption in bottom-right of the image -->
      {#if duration && variant !== 'resume'}
        <span class="cc__duration" aria-label="{m.content_duration()}: {formatDurationHuman(duration)}">
          {formatDurationHuman(duration)}
        </span>
      {/if}

      <!-- Price badge (top-right) -->
      {#if showPriceBadge}
        <PriceBadge
          amount={price?.amount ?? null}
          currency={price?.currency ?? 'GBP'}
          {purchased}
          {included}
          accessType={contentAccessType}
          {isFollower}
          {tierName}
          stacked={isHybrid}
          class="cc__price-badge"
        />
      {/if}

      {#if showFeaturedTreatment}
        <span class="cc__featured-pill">
          <SparkleIcon size={14} class="cc__featured-pill-icon" />
          <span>{m.content_featured_label()}</span>
        </span>
      {/if}

      <!-- Progress bar (bottom of thumbnail) -->
      {#if hasProgress}
        <div
          class="cc__progress-track"
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Watch progress"
        >
          <div
            class="cc__progress-fill"
            class:cc__progress-fill--completed={isCompleted}
            style="width: {progressPercent}%"
          ></div>
        </div>
      {/if}

      <!-- Access state: cancelling / past_due badge (top-left corner of thumbnail) -->
      {#if accessBadgeText}
        <span class="cc__access-badge" aria-label={accessBadgeText}>
          {accessBadgeText}
        </span>
      {/if}
    </div>

    <!-- Access state: hover/tap CTA for revoked, label for disputed -->
    {#if isDimmed}
      <a
        class="cc__access-cta"
        href={accessCtaHref}
        data-access-cta={accessState}
      >
        {accessCtaLabel}
      </a>
    {/if}

    <!-- Body -->
    <div class="cc__body">
      {#if showKindLine}
        <!-- Media-type head-line — `AUDIO · Category` / `VIDEO · Category`
             / `ARTICLE · Category`. Small-caps text with a small leading
             icon inheriting currentColor; no coloured pill (R12 neutrality).
             Replaces the generic eyebrow so every catalogue card carries
             a consistent type signal — structural aspect ratio + this
             typographic label — regardless of whether a category is set. -->
        <p class="cc__kind">
          {#if contentType === 'audio'}
            <MusicIcon size={12} class="cc__kind-icon" />
          {:else if contentType === 'video'}
            <PlayIcon size={12} class="cc__kind-icon" />
          {:else if contentType === 'article'}
            <FileTextIcon size={12} class="cc__kind-icon" />
          {/if}
          <span>{kindLabel}</span>
        </p>
      {:else if category && variant !== 'compact' && variant !== 'resume'}
        <p class="cc__eyebrow">{category}</p>
      {/if}
      <h3 class="cc__title" id={titleId}>
        <a href={href}>{title}</a>
      </h3>
      {#if takes}
        <p class="cc__takes">{takes}</p>
      {/if}

      {#if coverExcerpt}
        <!-- Cover excerpt — a short preview inside the scrim, under the title,
             for any title-in-cover tile. The regular excerpt (below) is
             suppressed when the title lives in the cover. (Codex-p7wc8) -->
        <p class="cc__cover-excerpt">{coverExcerpt}</p>
      {/if}

      {#if isAudioRow}
        <!-- Decorative waveform strip — signals "this is audio" at a glance.
             Seeded by content id so each row looks distinct but is stable
             across SSR/client hydration (AudioWaveform uses FNV-1a). -->
        <AudioWaveform {id} class="cc__waveform" />

        {#if creator?.displayName || creator?.username || duration}
          <p class="cc__audio-meta">
            {#if creator?.displayName || creator?.username}
              <span class="cc__audio-meta-creator">
                {creator.displayName ?? creator.username}
              </span>
            {/if}
            {#if (creator?.displayName || creator?.username) && duration}
              <span class="cc__audio-meta-sep" aria-hidden="true">·</span>
            {/if}
            {#if duration}
              <span class="cc__audio-meta-duration">{formatDurationHuman(duration)}</span>
            {/if}
          </p>
        {/if}
      {/if}

      {#if showDescription}
        <p class="cc__description">
          {isArticle ? articleExcerpt : extractPlainText(description)}
        </p>
      {/if}

      {#if showArticleMeta}
        <p class="cc__article-meta">
          {#if articleByline}
            <span class="cc__article-byline">{articleByline}</span>
          {/if}
          {#if articleByline && articleReadTime}
            <span class="cc__article-sep" aria-hidden="true">·</span>
          {/if}
          {#if articleReadTime}
            <span class="cc__article-read-time">{articleReadTime}</span>
          {/if}
        </p>
      {/if}

      <!-- Body-level meta line was removed — duration already appears on
           the thumbnail, and the content type is self-evident from the
           title + thumbnail context. Kept the `showMetadata` derivation
           in case future variants want it back. -->

      {#if showResumeInfo}
        <p class="cc__resume-text">{resumeFromText}</p>
        <span class="cc__resume-pill">
          {#if contentType === 'article'}
            <ArrowRightIcon size={14} />
          {:else if contentType === 'audio'}
            <MusicIcon size={14} />
          {:else}
            <PlayIcon size={14} />
          {/if}
          {resumePillText}
        </span>
      {/if}

      {#if showCreator && creator}
        <div class="cc__creator">
          <a href={profileHref} class="cc__creator-link">
            <Avatar src={creator.avatar} class="cc__creator-avatar">
              <AvatarImage src={creator.avatar} alt={creator.displayName ?? 'Creator'} />
              <AvatarFallback>{creator.displayName?.charAt(0).toUpperCase() ?? '?'}</AvatarFallback>
            </Avatar>
            <span class="cc__creator-name">
              {creator.displayName ?? creator.username ?? '?'}
            </span>
          </a>
        </div>
      {/if}
    </div>

    {#if showCaption}
      <!-- Below-cover caption for every title-in-cover tile: author avatar +
           name (+ read-time for articles) UNDER the media, so audio/video get
           the same media-plus-byline baseline articles already had. The title
           lives INSIDE the cover and is NOT repeated here. (Codex-p7wc8) -->
      <div class="cc__article-caption">
        <a href={profileHref} class="cc__creator-link">
          <Avatar src={creator?.avatar} class="cc__creator-avatar">
            <AvatarImage src={creator?.avatar} alt={captionName} />
            <AvatarFallback>{captionName.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <span class="cc__creator-name">{captionName}</span>
        </a>
        {#if isArticle && articleReadTime}
          <span class="cc__article-sep" aria-hidden="true">·</span>
          <span class="cc__article-read-time">{articleReadTime}</span>
        {/if}
      </div>
    {/if}

    {#if actions}
      <div class="cc__actions">{@render actions()}</div>
    {/if}
  {/if}
  {#if overlay && !loading}{@render overlay()}{/if}
</article>
{/if}

<style>
  /* ═══════════════════════════════════════════
     BASE CARD
     ═══════════════════════════════════════════ */

  .cc {
    position: relative;
    display: flex;
    flex-direction: column;
    /* Card surface — slightly translucent for depth against blurred backgrounds.
       backdrop-filter removed: parent .content-area already blurs the shader,
       so per-card blur was redundant GPU work (6+ blur layers on landing page). */
    background: color-mix(in srgb, var(--color-surface-card) 96%, transparent);
    border: var(--border-width) var(--border-style) color-mix(in srgb, var(--color-border) 50%, transparent);
    border-radius: var(--radius-xl);
    /* Padding around the thumbnail — creates soft inset image */
    padding: var(--space-2);
    overflow: hidden;
    transition:
      transform var(--duration-slow) var(--ease-smooth),
      box-shadow var(--duration-slow) var(--ease-smooth),
      border-color var(--duration-fast) var(--ease-default);
  }

  .cc:hover,
  .cc:focus-within:has(:focus-visible) {
    border-color: color-mix(in srgb, var(--color-border) 70%, transparent);
    box-shadow: var(--shadow-lg);
    transform: translateY(calc(-1 * var(--space-0-5))) scale(var(--card-hover-scale, 1.02));
    z-index: 2;
  }

  .cc:focus-within:has(:focus-visible) {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .cc--loading {
    pointer-events: none;
  }

  /* Full-card click target — title link expands via ::after to cover the
     whole card. Single anchor, single focus target, no aria-hidden hack.
     Sibling links (.cc__creator-link, .cc__access-cta) escape via their
     own position: relative + higher z-index. */
  .cc__title a::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
  }

  /* ═══════════════════════════════════════════
     THUMBNAIL
     ═══════════════════════════════════════════ */

  .cc__thumb {
    position: relative;
    aspect-ratio: 16 / 9;
    background: var(--color-surface-secondary);
    overflow: hidden;
    flex-shrink: 0;
    /* Rounded corners on the image — soft inset look */
    border-radius: var(--radius-lg);
  }

  .cc__thumb--skeleton {
    background: var(--color-surface);
    border-radius: var(--radius-lg);
  }

  .cc__image {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform var(--duration-slower) var(--ease-smooth);
  }

  /* Inner image zoom on card hover */
  .cc:hover .cc__image {
    transform: scale(var(--card-image-hover-scale, 1.05));
  }

  /* `.hidden` on a placeholder must win over the default `display: flex`
     below. Original codebase relied on source-order specificity which
     broke once we started rendering full-size content in the placeholder
     — the `.cc__placeholder { display: flex }` below took precedence and
     the hidden placeholder leaked into the layout. Using an attribute
     fallback keeps the specificity match explicit. */
  .cc__placeholder.hidden {
    display: none;
  }

  .cc__placeholder {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    color: var(--color-text-muted);
    background: var(--color-surface-secondary);
  }

  /*
    Duration — small editorial caption in the bottom-right of the image.
    Translucent dark scrim + backdrop blur keeps it legible over any
    thumbnail without feeling like a loud SaaS pill.
  */
  .cc__duration {
    position: absolute;
    bottom: var(--space-2);
    right: var(--space-2);
    padding: var(--space-0-5) var(--space-2);
    background: color-mix(in srgb, var(--color-neutral-900) 70%, transparent);
    backdrop-filter: blur(var(--blur-sm));
    -webkit-backdrop-filter: blur(var(--blur-sm));
    color: var(--color-neutral-50);
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--tracking-normal);
    border-radius: var(--radius-xs);
    line-height: var(--leading-tight);
  }

  /*
    Category eyebrow — small-caps editorial label above the title.
    Replaces the previous glass-scrim overlay on the thumbnail, which
    fought the image. An eyebrow reads as editorial hierarchy (think
    magazine department label) and leaves the photograph clean.
  */
  .cc__eyebrow {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    text-transform: uppercase;
    letter-spacing: var(--tracking-wider);
    color: var(--color-text-tertiary);
    line-height: var(--leading-tight);
  }

  /*
    Media-type kind-line — `AUDIO · Category` / `VIDEO · Category` /
    `ARTICLE · Category` small-caps head-line shown above the title on
    catalogue cards. Matches `.cc__eyebrow` typography but prefixes the
    fixed media-type token so the kind is legible even when no category
    is set (design neutrality — no coloured pill per R12). The leading
    icon inherits `currentColor` so it shares the tertiary text tone.
  */
  .cc__kind {
    margin: 0;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    text-transform: uppercase;
    letter-spacing: var(--tracking-wider);
    color: var(--color-text-tertiary);
    line-height: var(--leading-tight);
  }

  :global(.cc__kind-icon) {
    flex-shrink: 0;
  }

  /* PriceBadge position. Capped to the cover's width less both gutters, so
     a long plan label ("Foundations and above", Codex-2hxff.91) ends in an
     ellipsis inside the card instead of running past its edge. */
  :global(.cc__price-badge) {
    position: absolute;
    top: var(--space-2);
    right: var(--space-2);
    z-index: 1;
    max-width: calc(100% - 2 * var(--space-2));
  }

  /* ═══════════════════════════════════════════
     FEATURED DECORATION
     Soft brand-accent glow on the thumbnail + small star bottom-left.
     Top-left stays reserved for the access-state cancelling badge.
     ═══════════════════════════════════════════ */

  .cc__thumb--featured {
    /* Inner ring + soft outer halo, both colour-mixed against transparent
       so the brand-accent never bleeds onto adjacent cards. */
    box-shadow:
      0 0 0 var(--border-width)
        color-mix(in srgb, var(--color-brand-accent) 60%, transparent),
      0 0 var(--space-3) var(--space-0-5)
        color-mix(in srgb, var(--color-brand-accent) 35%, transparent);
  }

  /* Featured callout — a compact branded pill (sparkle + "Featured") in the
     bottom-left corner. Replaces the bare sparkle so the flag reads as a
     deliberate label, not a stray glyph. The darkened-brand fill is a mix no
     token names, so the label takes the luminance step from that fill itself,
     as every `--color-on-*` / `--color-text-on-*` ink does (`--_on-fill-step`,
     light.css): AA for every brand. The near-white glyph it had failed on a
     pale brand, 1.57:1 with the default accent (Codex-mik4h). */
  .cc__featured-pill {
    --_pill-fill: color-mix(in oklab, var(--color-brand-primary) 78%, var(--color-neutral-900));
    position: absolute;
    bottom: var(--space-2);
    left: var(--space-2);
    z-index: 2;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-0-5) var(--space-2);
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    line-height: var(--leading-tight);
    letter-spacing: var(--tracking-wide);
    color: oklch(from var(--_pill-fill) clamp(0, (0.62 - l) * 1000, 1) 0 0);
    background: var(--_pill-fill);
    border-radius: var(--radius-full);
    box-shadow: var(--shadow-sm);
    backdrop-filter: blur(var(--blur-sm));
    -webkit-backdrop-filter: blur(var(--blur-sm));
  }
  @supports (color: rgb(from red calc(255 * pow(r / 255, 2)) 0 0)) {
    .cc__featured-pill {
      color: rgb(from var(--_pill-fill) calc(255 * var(--_on-fill-step)) calc(255 * var(--_on-fill-step)) calc(255 * var(--_on-fill-step)));
    }
  }

  :global(.cc__featured-pill-icon) {
    flex-shrink: 0;
    fill: currentColor;
  }

  /* ═══════════════════════════════════════════
     ACCESS STATE (Codex-k7ppt)
     ═══════════════════════════════════════════ */

  /* Cancelling badge — top-left so it doesn't collide with the top-right PriceBadge. */
  .cc__access-badge {
    position: absolute;
    top: var(--space-2);
    left: var(--space-2);
    z-index: 2;
    display: inline-flex;
    align-items: center;
    padding: var(--space-0-5) var(--space-2);
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    line-height: var(--leading-tight);
    letter-spacing: var(--tracking-normal);
    color: var(--color-warning-700);
    background: color-mix(in srgb, var(--color-warning-100) 92%, transparent);
    border: var(--border-width) var(--border-style) var(--color-warning-200);
    border-radius: var(--radius-xs);
    backdrop-filter: blur(var(--blur-sm));
    -webkit-backdrop-filter: blur(var(--blur-sm));
  }

  /* Dim the card when the underlying subscription has lapsed, or a payment
     dispute pauses a purchase.
     Per design: use opacity, NOT colour — keeps the brand palette intact. */
  .cc--access-dimmed .cc__thumb,
  .cc--access-dimmed .cc__body {
    opacity: var(--opacity-60);
  }

  /* Hover/tap CTA — sits above the title-link card overlay (z-index: 3 vs
     1) so the CTA route wins when the card is dimmed. Visible on
     hover/focus-within (or tap — the CTA has pointer-events even when
     visually hidden, so taps work on touch). */
  .cc__access-cta {
    position: absolute;
    inset: auto 0 0 0;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-2) var(--space-3);
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    letter-spacing: var(--tracking-normal);
    /* The near-white media ink, not --color-text-inverse: the band is a fixed
       near-black in both themes, and the inverse ink turns near-black in dark
       (Codex-2hxff.60). */
    color: var(--media-glyph);
    background: color-mix(in srgb, var(--color-neutral-900) 82%, transparent);
    backdrop-filter: blur(var(--blur-sm));
    -webkit-backdrop-filter: blur(var(--blur-sm));
    text-decoration: none;
    text-align: center;
    opacity: 0;
    transform: translateY(var(--space-1));
    transition:
      opacity var(--duration-fast) var(--ease-default),
      transform var(--duration-fast) var(--ease-default);
    pointer-events: none;
  }

  .cc--access-dimmed:hover .cc__access-cta,
  .cc--access-dimmed:focus-within .cc__access-cta,
  .cc__access-cta:focus-visible,
  .cc__access-cta[data-access-cta='disputed'] {
    opacity: 1;
    transform: translateY(0);
    pointer-events: auto;
  }

  /* A resume card's body sits BELOW its cover, so the band, pinned to the
     card's bottom edge, covered the resume button. The disputed label is
     always shown, so on a resume card it joins the flow instead, directly
     under the cover (its place in the markup) (Codex-2hxff.60). */
  .cc[data-variant='resume'] .cc__access-cta[data-access-cta='disputed'] {
    position: static;
    margin-top: var(--space-2);
    border-radius: var(--radius-md);
  }

  .cc__access-cta:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--border-width-thick));
  }

  /* On touch devices (no hover), keep the CTA permanently visible so taps
     work — otherwise the user would have to tap through the card link. */
  @media (hover: none) {
    .cc--access-dimmed .cc__access-cta {
      opacity: 1;
      transform: translateY(0);
      pointer-events: auto;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .cc__access-cta {
      transition: opacity var(--duration-fast) var(--ease-default);
      transform: none;
    }
  }

  /* ═══════════════════════════════════════════
     PROGRESS BAR
     ═══════════════════════════════════════════ */

  .cc__progress-track {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: var(--space-1);
    background: var(--color-overlay-light);
  }

  .cc__progress-fill {
    height: 100%;
    background: var(--color-interactive);
    transition: width var(--duration-slow) var(--ease-default);
  }

  .cc__progress-fill--completed {
    background: var(--color-success);
  }

  /* ═══════════════════════════════════════════
     BODY
     ═══════════════════════════════════════════ */

  .cc__body {
    padding: var(--space-3);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    flex: 1;
  }

  /* What it takes (For you): quiet, on one line, under the title. */
  .cc__takes {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    color: var(--color-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .cc__title {
    margin: 0;
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    line-height: var(--leading-tight);
    /* Org-brand heading colour (brand editor "Heading Color"); falls back to
       body text when unset or outside a branded org. The title-in-cover rules
       further down intentionally win at higher specificity so titles overlaid
       on cover art keep the near-white --media-glyph. */
    color: var(--color-heading, var(--color-text));
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .cc__title a {
    color: inherit;
    text-decoration: none;
  }

  .cc__title a:hover {
    color: var(--color-link);
  }

  .cc__title a:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-xs);
  }

  .cc__title a:focus:not(:focus-visible) {
    outline: none;
  }

  .cc__description {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    line-height: var(--leading-normal);
    /* Hidden by default in grid cards — container query reveals when card is wide enough */
    display: none;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  /* Resume info (resume variant) */
  .cc__resume-text {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .cc__resume-pill {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: var(--space-1);
    margin-top: var(--space-0-5);
    padding: var(--space-1) var(--space-3);
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    color: var(--color-link);
    background: transparent;
    border: var(--border-width) var(--border-style) var(--color-interactive);
    border-radius: var(--radius-full);
    transition: background-color var(--duration-fast) var(--ease-default),
                color var(--duration-fast) var(--ease-default);
  }

  .cc:hover .cc__resume-pill {
    background: var(--color-interactive);
    color: var(--color-on-interactive);
  }

  /* Creator row */
  .cc__creator {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: auto;
  }

  .cc__creator-link {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    text-decoration: none;
    position: relative;
    z-index: 2;
  }

  .cc__creator-link:hover .cc__creator-name {
    color: var(--color-link);
  }

  .cc__creator-name {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    transition: color var(--duration-fast) var(--ease-default);
  }

  :global(.cc__creator-avatar) {
    height: var(--space-6);
    width: var(--space-6);
    font-size: var(--text-xs);
  }

  .cc__actions {
    padding: 0 var(--space-3) var(--space-3);
  }

  /* ═══════════════════════════════════════════
     VARIANT: FEATURED
     Image-dominant card with glass overlay body.
     The image fills the full card height; body
     overlays the bottom with frosted glass.
     ═══════════════════════════════════════════ */

  .cc[data-variant='featured'] {
    /* Image fills card — body overlays at bottom.
       Floor height composed from space tokens (96 × 3 + 48 + 24 = 360px)
       so the featured card never collapses below a hero-worthy size. */
    display: grid;
    grid-template-rows: 1fr;
    min-height: calc(var(--space-24) * 3 + var(--space-12) + var(--space-6));
  }

  .cc[data-variant='featured'] .cc__title a::after {
    z-index: 3;
  }

  .cc[data-variant='featured'] .cc__thumb {
    grid-row: 1 / -1;
    grid-column: 1;
    aspect-ratio: auto;
    height: 100%;
  }

  .cc[data-variant='featured'] .cc__body {
    grid-row: 1 / -1;
    grid-column: 1;
    align-self: end;
    padding: var(--space-5);
    gap: var(--space-2);
    margin: var(--space-2);
    /* Frosted glass overlay */
    background: color-mix(in srgb, var(--color-surface-card) 75%, transparent);
    backdrop-filter: blur(var(--blur-xl));
    -webkit-backdrop-filter: blur(var(--blur-xl));
    border-radius: var(--radius-lg);
  }

  .cc[data-variant='featured'] .cc__title {
    font-size: var(--text-xl);
    -webkit-line-clamp: 2;
  }

  .cc[data-variant='featured'] .cc__description {
    display: -webkit-box;
  }

  /* ═══════════════════════════════════════════
     VARIANT: COMPACT
     ═══════════════════════════════════════════ */

  .cc[data-variant='compact'] {
    flex-direction: row;
    padding: 0;
    border: none;
    background: transparent;
    backdrop-filter: none;
    box-shadow: none;
    gap: var(--space-3);
  }

  .cc[data-variant='compact']:hover,
  .cc[data-variant='compact']:focus-within:has(:focus-visible) {
    transform: none;
    box-shadow: none;
    border-color: transparent;
  }

  .cc[data-variant='compact'] .cc__thumb {
    /* 160px — 96 + 64, cleanly composed from space tokens */
    width: calc(var(--space-24) + var(--space-16));
    min-width: calc(var(--space-24) + var(--space-16));
    border-radius: var(--radius-md);
  }

  .cc[data-variant='compact'] .cc__body {
    padding: 0;
    gap: var(--space-1);
  }

  .cc[data-variant='compact'] .cc__title {
    font-size: var(--text-sm);
    -webkit-line-clamp: 1;
  }

  /* ═══════════════════════════════════════════
     VARIANT: RESUME (replaces ContinueWatchingCard)
     ═══════════════════════════════════════════ */

  .cc[data-variant='resume'] {
    /* 240–340px — composed from space tokens:
       min: 96×2 + 48 = 240, max: 96×3 + 48 + 4 = 340 */
    min-width: calc(var(--space-24) * 2 + var(--space-12));
    max-width: calc(var(--space-24) * 3 + var(--space-12) + var(--space-1));
    flex-shrink: 0;
    scroll-snap-align: start;
  }

  .cc[data-variant='resume'] .cc__title {
    -webkit-line-clamp: 1;
  }

  .cc[data-variant='resume'] .cc__body {
    gap: var(--space-1);
  }

  /* ═══════════════════════════════════════════
     CONTAINER QUERY RESPONSIVE
     Card adapts to its grid cell size, not viewport.
     Featured 2x2 cards automatically get larger
     text and show description.
     ═══════════════════════════════════════════ */

  @container (min-width: 400px) {
    .cc__title {
      font-size: var(--text-lg);
    }

    .cc__description {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    /* Articles get a slightly longer excerpt when the card is wide enough
       — three lines fits without crowding the byline row underneath. */
    .cc[data-content-type='article'] .cc__description {
      -webkit-line-clamp: 3;
    }
  }

  @container (min-width: 500px) {
    .cc__body {
      padding: var(--space-4);
      gap: var(--space-2);
    }
  }

  /* ═══════════════════════════════════════════
     CONTENT TYPE DIFFERENTIATION
     Type is signalled STRUCTURALLY — aspect ratio, not colour.
     Section-level layouts (AudioWall mosaic, ArticleEditorial list)
     carry the rest of the type identity. Kept neutral palette across
     all cards so the grid reads as one coherent surface.
     ═══════════════════════════════════════════ */

  /* ── AUDIO: square album-art ratio ────────────────────────── */

  .cc[data-content-type='audio'] .cc__thumb {
    aspect-ratio: 1 / 1;
  }

  /*
    Audio placeholder — when no real thumbnail exists, we render an
    `AudioWaveform variant="thumb"` that fills the 1:1 tile. The waveform
    component handles its own sizing + opacity via its scoped styles, so
    we only need to ensure it stretches to the placeholder bounds.
  */
  .cc[data-content-type='audio'] .cc__placeholder :global(.cc__thumb-waveform) {
    width: 100%;
    height: 100%;
  }

  /* ── AUDIO grid/featured media overlay ─────────────────────────
     The cover image (or the brand-gradient `.cc__cover--audio` fallback)
     sits BEHIND a decorative waveform + a centred play glyph, so an audio
     tile always reads as audio — even with a real thumbnail. All layers are
     absolutely stacked; the image is promoted to positioned so it paints
     ON TOP of the cover fallback (and reveals it again on load error). The
     overlay carries no z-index, so the corner chrome (price, duration,
     progress, featured pill) — declared later in the DOM — still paints
     above it. */
  /* `position: relative` (NOT absolute) is deliberate. The cover image must
     stay IN FLOW so its natural width contributes to the card's max-content
     width — otherwise a content-sized carousel track (`.carousel__item`,
     flex: 0 0 auto) measures only the title text and the audio tile shrinks
     narrower than its video/article rail-mates (uneven row, "blank space").
     Being positioned (z auto, later in DOM than `.cc__cover--audio`) still
     paints it ABOVE the gradient fallback; the overlay + corner chrome are
     later still, so they keep stacking on top. */
  .cc__thumb--audio-media .cc__image {
    position: relative;
  }

  .cc__audio-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    /* Scrim so the near-white waveform + play glyph read over any cover on
       either theme. `--media-scrim` re-themes with the org brand (WP-7). */
    background: color-mix(in srgb, var(--media-scrim) 42%, transparent);
    /* Decorative only — clicks fall through to the full-card title link. */
    pointer-events: none;
  }

  .cc__audio-overlay :global(.cc__audio-overlay-waveform) {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    /* A contained scrubber band — echoes the AudioPlayer slider proportions
       instead of filling the whole tile (R6: "waveform too big"). */
    width: 82%;
    height: 34%;
    /* Brand-PRIMARY tint (the org's core colour), lifted toward the near-white
       --media-glyph for legibility over any cover behind the scrim. Replaces
       the old near-white-only fill so the tile reads as branded audio, not a
       plain white wave (R6: "it's all white … stylise towards the branding"). */
    color: color-mix(in srgb, var(--color-brand-primary) 70%, var(--media-glyph));
    opacity: var(--opacity-80, 0.8);
  }

  /* Centred play affordance — the same navigational glyph the video tiles
     use, wrapped in a soft scrim disc so it stays legible over the
     waveform + cover. `position: relative` lifts it above the absolutely
     placed waveform within the overlay. */
  .cc__audio-play {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--space-12);
    height: var(--space-12);
    border-radius: var(--radius-full);
    color: var(--media-glyph);
    background: color-mix(in srgb, var(--media-scrim) 55%, transparent);
    backdrop-filter: blur(var(--blur-sm));
    -webkit-backdrop-filter: blur(var(--blur-sm));
  }

  .cc__audio-play :global(svg) {
    fill: currentColor;
  }

  /* Brand-tinted gradient cover — stands in for the album art on an audio
     tile with no image (and shows through if the image fails to load). */
  .cc__cover--audio {
    background: linear-gradient(
      155deg,
      color-mix(in oklab, var(--color-brand-primary) 28%, var(--color-surface-card)),
      var(--color-surface-card)
    );
  }

  /* ── ARTICLE: 3:2 editorial crop ──────────────────────────── */

  .cc[data-content-type='article'] .cc__thumb {
    aspect-ratio: 3 / 2;
  }

  /* When no real image — hide the thumb and let text take over. */
  .cc[data-content-type='article'] .cc__thumb:has(.cc__placeholder:not(.hidden)) {
    display: none;
  }

  /* Resume variant keeps the thumb frame even without an image so the
     Continue-reading card has visual rhythm matching the audio/video
     neighbours in the row. Overrides the article "hide the thumb when
     text-led" rule only for the resume surface. */
  .cc[data-variant='resume'][data-content-type='article']
    .cc__thumb:has(.cc__placeholder:not(.hidden)) {
    display: block;
  }

  /* Scale up the article icon — symmetry with audio */
  .cc[data-content-type='article'] .cc__placeholder :global(svg) {
    width: var(--space-12);
    height: var(--space-12);
    opacity: var(--opacity-30);
  }

  /*
    Articles are text-led. The excerpt is always visible — even at sizes
    where the default grid card hides it — so readers can judge each
    card before clicking. Two lines keeps the block from dominating the
    card height; grid cards at ≥400px get three via the cascade below.
  */
  .cc[data-content-type='article'] .cc__description {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: var(--text-sm);
    line-height: var(--leading-relaxed);
    color: var(--color-text-secondary);
  }

  /* Allow the headline to breathe — articles lead with their title */
  .cc[data-content-type='article'] .cc__title {
    -webkit-line-clamp: 3;
  }

  /* Articles are type-centric — the title carries the card, so lift it above
     the neutral `--text-base` on the tiles that lead with it (grid + list,
     including the title-in-cover overlay). Compact/resume strip type down,
     and the featured variant already renders an `--text-xl` hero title, so
     those are left untouched. */
  .cc[data-content-type='article']:not([data-variant='compact']):not([data-variant='resume']):not([data-variant='featured']) .cc__title {
    font-size: var(--text-lg);
  }

  @container (min-width: 400px) {
    .cc[data-content-type='article']:not([data-variant='compact']):not([data-variant='resume']):not([data-variant='featured']) .cc__title {
      font-size: var(--text-xl);
    }
  }

  /* featured already overrides aspect-ratio; no article 3:2 bleed needed there */
  .cc[data-variant='featured'][data-content-type='article'] .cc__thumb {
    aspect-ratio: auto;
    display: block;
  }

  /* ── SHAPE SYSTEM: explicit per-card aspect ratio ──────────
     The `shape` prop drives `data-shape`; these rules win over the
     per-content-type defaults above by source order (equal specificity,
     declared later). NOTE: this selector is UNSCOPED — by source order it
     also overrides the featured / compact aspect-ratio rules declared
     earlier (only audio-row, declared later, still wins). This comment used
     to call that harmless "because `shape` has no consumers yet" — no longer
     true as of 2026-07-30: callers exist in discover/+page.svelte,
     explore/+page.svelte, LibraryPageView.svelte and the org landing page. So
     the unscoped override is LIVE wherever a caller sets `shape` on a
     featured / compact card, and WP-11's scoping work is now load-bearing
     rather than pre-emptive. `normalizeRatio` (deprecated) resolves to
     shape='16:9' upstream, so the old mixed-row normalisation lands here
     too. */
  .cc[data-shape='16:9'] .cc__thumb {
    aspect-ratio: 16 / 9;
  }
  .cc[data-shape='1:1'] .cc__thumb {
    aspect-ratio: 1 / 1;
  }
  .cc[data-shape='3:4'] .cc__thumb {
    aspect-ratio: 3 / 4;
  }
  .cc[data-shape='3:2'] .cc__thumb {
    aspect-ratio: 3 / 2;
  }

  /* A shaped article keeps its thumb frame even without an image (mixed
     normalized rows), matching the previous normalizeRatio behaviour. */
  .cc[data-shape][data-content-type='article'] .cc__thumb:has(.cc__placeholder:not(.hidden)) {
    display: block;
  }

  /*
    Article byline + read-time meta — compact text row with a tertiary
    tone so it sits quietly under the excerpt without competing with the
    title. Mirrors ArticleEditorial's sidebar rows so every article card
    in the app carries the same editorial signals.
  */
  .cc__article-meta {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-xs);
    line-height: var(--leading-tight);
    color: var(--color-text-tertiary);
  }

  .cc__article-byline {
    font-weight: var(--font-medium);
    color: var(--color-text-secondary);
  }

  .cc__article-sep {
    opacity: var(--opacity-50);
  }

  .cc__article-read-time {
    font-variant-numeric: tabular-nums;
  }

  /*
    Non-featured article cards read as editorial tiles, not filled
    rectangles — keeps a page of 20+ article cards from feeling like a
    wall of SaaS panels. Background lifts on hover / focus-visible as a
    soft touch of `--color-text` at 4% (matching the non-featured card
    transparency rule set by the broader design-system feedback).
    Featured variants are promotional surfaces and keep their filled
    glass treatment.
  */
  .cc[data-content-type='article']:not([data-variant='featured']) {
    background: transparent;
    border-color: color-mix(in srgb, var(--color-border) 30%, transparent);
  }

  .cc[data-content-type='article']:not([data-variant='featured']):hover,
  .cc[data-content-type='article']:not([data-variant='featured']):focus-within:has(:focus-visible) {
    background: color-mix(in srgb, var(--color-text) 4%, transparent);
    border-color: color-mix(in srgb, var(--color-border) 60%, transparent);
  }

  /* ═══════════════════════════════════════════
     LAYOUT: AUDIO-ROW (opt-in via `layout='row'` + contentType='audio')
     Horizontal "music playlist row" — album art on the left, title +
     waveform + meta stacked on the right. Transparent by default so the
     row sits lightly on section backgrounds; subtle fill appears on hover.
     ═══════════════════════════════════════════ */

  .cc--audio-row {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-3);
    background: transparent;
    border-color: transparent;
    border-radius: var(--radius-lg);
    /* Pinned to the shared card-row token so MasonryGrid row-span math
       and AudioWall sparse mode stay in lockstep. */
    min-height: var(--card-row-height);
  }

  .cc--audio-row:hover,
  .cc--audio-row:focus-within:has(:focus-visible) {
    background: color-mix(in srgb, var(--color-surface-card) 70%, transparent);
    border-color: color-mix(in srgb, var(--color-border) 50%, transparent);
    /* Lighter lift than the default card — this is a list item, not a tile.
       No scale(): a playlist row should not bulge like a featured tile. */
    transform: translateY(calc(-1 * var(--space-0-5)));
    box-shadow: var(--shadow-sm);
  }

  /* Album art — 112px square (--space-24 + --space-4). Composed from
     tokens so it scales with org density. Stays in lockstep with
     AudioWall's "View all" tile and the --card-row-height token. */
  .cc--audio-row .cc__thumb {
    width: calc(var(--space-24) + var(--space-4));
    min-width: calc(var(--space-24) + var(--space-4));
    height: calc(var(--space-24) + var(--space-4));
    aspect-ratio: 1 / 1;
    border-radius: var(--radius-md);
    flex-shrink: 0;
  }

  .cc--audio-row .cc__body {
    padding: 0;
    gap: var(--space-2);
    min-width: 0;
  }

  /* Two-line clamp keeps long track titles readable without blowing up
     the row height. text-lg sets the title above the meta line in
     hierarchy, not peer to it. */
  .cc--audio-row .cc__title {
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
    -webkit-line-clamp: 2;
  }

  /* Hide the in-thumbnail duration in the row layout — we re-surface
     it inside the waveform/meta cluster where it sits better typed. */
  .cc--audio-row .cc__duration {
    display: none;
  }

  /* Hide the kind-line and eyebrow in the row layout — the album-art +
     waveform thumbnail already signal "this is audio" structurally, and
     an extra `AUDIO · Category` head-line above the title fights the
     playlist-row rhythm. Category is still available via the meta line. */
  .cc--audio-row .cc__kind,
  .cc--audio-row .cc__eyebrow {
    display: none;
  }

  /* Waveform strip — brand-tinted via `color:` (AudioWaveform uses
     currentColor). Sized to read alongside the 112px album art. */
  :global(.cc--audio-row .cc__waveform) {
    width: 100%;
    /* Fixed height keeps layout stable during SSR/client hydration and
       sidesteps any aspect-ratio maths in the SVG itself. */
    height: var(--space-6);
    color: color-mix(
      in srgb,
      var(--color-interactive) 60%,
      var(--color-player-text-secondary, var(--color-text-secondary))
    );
  }

  /* Thumbnail-fallback waveform — stands in for missing album art. Uses
     a subtle brand tint over the secondary surface so the tile still
     reads as part of the row palette without being identical to the
     inline strip below the title. */
  :global(.cc__thumb-waveform) {
    color: color-mix(
      in srgb,
      var(--color-interactive) 45%,
      var(--color-text-secondary)
    );
  }

  /* Audio thumbnail placeholder — when the fallback waveform renders, we
     want a subtle tinted backdrop (not the flat surface-secondary that
     articles use) so the tile feels like a deliberate audio tile, not a
     missing image. Slightly deeper on hover to echo the row lift. */
  .cc[data-content-type='audio'] .cc__placeholder {
    background: color-mix(in srgb, var(--color-interactive) 6%, var(--color-surface-secondary));
    transition: background-color var(--duration-slow) var(--ease-smooth);
  }

  .cc--audio-row:hover .cc__placeholder,
  .cc--audio-row:focus-within:has(:focus-visible) .cc__placeholder {
    background: color-mix(in srgb, var(--color-interactive) 10%, var(--color-surface-secondary));
  }

  /* Creator · duration meta line. Small, tertiary text; matches the
     visual weight of other meta rows in the card family. */
  .cc--audio-row .cc__audio-meta {
    margin: 0;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    line-height: var(--leading-tight);
    /* Avoid wrapping mid-separator — meta reads as one unit. */
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .cc--audio-row .cc__audio-meta-creator {
    font-weight: var(--font-medium);
    color: var(--color-text);
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }

  .cc--audio-row .cc__audio-meta-sep {
    color: var(--color-text-muted);
  }

  .cc--audio-row .cc__audio-meta-duration {
    font-variant-numeric: tabular-nums;
  }

  /* Don't let audio-row be zoomed/scaled like a featured tile — it's a
     list item, not a hero. */
  .cc--audio-row:hover .cc__image {
    transform: none;
  }

  /* ── Hover animation: inline waveform bars shimmer ───────────────
     On hover / focus-within of the audio row, the inline waveform strip
     animates: each bar scales up slightly on the Y-axis with a staggered
     transition-delay so the wave reads as a single left-to-right pulse
     rather than a hard flash. Gated by `no-preference` — the default bar
     state is scaleY(1) so reduced-motion users see a static waveform.
     Motion tokens inherited from `.waveform__bar` (--duration-slow +
     --ease-smooth) keep this collapse to 0.01ms automatically under
     prefers-reduced-motion: reduce. */
  @media (prefers-reduced-motion: no-preference) {
    .cc--audio-row:hover :global(.cc__waveform .waveform__bar),
    .cc--audio-row:focus-within:has(:focus-visible) :global(.cc__waveform .waveform__bar) {
      --_bar-hover-scale: 1.35;
    }
  }

  /* ── Hover animation: thumbnail-fallback waveform bars pulse ────────
     The waveform thumbnail (standalone audio cards with no album art)
     is static at rest. On card hover / focus-within the bars pick up
     the same staggered scaleY pulse as the inline strip, so the identity
     signal gains a small interactive signature. Smaller peak scale than
     the inline strip (1.18 vs 1.35) — the thumbnail is larger and more
     visible, so less amplitude is needed to read as motion. Gated by
     `no-preference` so reduced-motion users see no hover animation. */
  @media (prefers-reduced-motion: no-preference) {
    .cc[data-content-type='audio']:hover :global(.cc__thumb-waveform .waveform__bar),
    .cc[data-content-type='audio']:focus-within:has(:focus-visible) :global(.cc__thumb-waveform .waveform__bar) {
      --_bar-hover-scale: 1.18;
    }
  }

  /* Reduced motion: keep the hover affordance but drop the translate. */
  @media (prefers-reduced-motion: reduce) {
    .cc--audio-row:hover,
    .cc--audio-row:focus-within:has(:focus-visible) {
      transform: none;
    }
  }

  /* ═══════════════════════════════════════════
     CHROME MODE (transparent-until-hover / solid)
     `chrome` prop → data-chrome. Lifts the landing page's per-page
     `:global(.cc)` flatten-then-lift override into the component so any
     catalogue grid / carousel track can opt in. `auto` (default) emits no
     attribute and keeps the base treatment.
     ═══════════════════════════════════════════ */

  .cc[data-chrome='transparent'] {
    background: transparent;
    border-color: transparent;
  }

  .cc[data-chrome='transparent']:hover,
  .cc[data-chrome='transparent']:focus-within:has(:focus-visible) {
    background: color-mix(in srgb, var(--color-surface-card) 70%, transparent);
    border-color: color-mix(in srgb, var(--color-border) 50%, transparent);
  }

  /* Force the filled surface even for types that render transparent by
     default (articles, audio-row). The extra [data-content-type] attribute
     brings this to specificity PARITY (0,3,0) with the article transparency
     rule above, so it wins on source order (declared later). */
  .cc[data-content-type][data-chrome='solid'] {
    background: color-mix(in srgb, var(--color-surface-card) 96%, transparent);
    border-color: color-mix(in srgb, var(--color-border) 50%, transparent);
  }

  /* A BRAND'S OWN CARD SURFACE (Codex-kx0no). A `surface-card` token
     override is written inline on `.org-layout`, and the filled card painted
     it while keeping the PAGE's inks: prod OBB's near-black #180001 card
     under its #3F1F1D heading read 1.3:1 on a light page. Where the brand
     sets the surface by hand, the filled card takes its words from that
     surface, by the same derivation an org's own ground gets
     (tokens/org-brand.css `[data-org-bg]`): its pole for the text and the
     heading, the secondary mixed back towards it. Only the cards that paint
     the surface: not the title-in-cover tile, the compact or audio row, a
     transparent chrome, or an article that has no fill of its own. */
  :global(.org-layout[style*='--color-surface-card:'])
    .cc:not(.cc--title-in-cover):not(.cc--audio-row):not([data-variant='compact']):not([data-chrome='transparent']):not([data-content-type='article']),
  :global(.org-layout[style*='--color-surface-card:']) .cc[data-chrome='solid']:not(.cc--title-in-cover),
  :global(.org-layout[style*='--color-surface-card:'])
    .cc[data-content-type='article'][data-variant='featured']:not(.cc--title-in-cover):not([data-chrome='transparent']) {
    --color-text: oklch(from var(--color-surface-card) clamp(0.05, (0.6 - l) * 1000, 0.9) 0 0);
    --color-text-primary: var(--color-text);
    --color-heading: var(--color-text);
    --color-text-secondary: color-mix(in oklab, var(--color-text) 62%, var(--color-surface-card));
    --color-text-tertiary: oklch(from var(--color-surface-card) clamp(0.35, abs(0.5 - l) + 0.35, 0.6) 0 0);
    --color-text-muted: oklch(from var(--color-surface-card) clamp(0.3, abs(0.5 - l) + 0.3, 0.55) 0 0);
  }

  /* ═══════════════════════════════════════════
     FEATURED ITEM SURFACE (creator-flagged `featured` prop)
     Featured tiles must POP, not fade — so they keep a PERSISTENT
     brand-tinted surface even under transparent chrome (the path callers
     use), where the rest of the grid flattens out. Every featured-item card
     carries `data-content-type`, so these selectors reach specificity parity
     with the article-transparent + solid-chrome rules and win on source
     order (declared last). Works on dark AND light orgs — the brand tint is
     `color-mix(... oklab ...)` against the theme surface tokens.
     ═══════════════════════════════════════════ */
  .cc[data-content-type].cc--featured-item,
  .cc[data-content-type][data-chrome='transparent'].cc--featured-item {
    background: linear-gradient(
      155deg,
      color-mix(in oklab, var(--color-brand-primary) 14%, var(--color-surface-card)) 0%,
      var(--color-surface) 72%
    );
    border-color: color-mix(in oklab, var(--color-brand-primary) 30%, var(--color-border));
  }

  .cc[data-content-type].cc--featured-item:hover,
  .cc[data-content-type].cc--featured-item:focus-within:has(:focus-visible),
  .cc[data-content-type][data-chrome='transparent'].cc--featured-item:hover,
  .cc[data-content-type][data-chrome='transparent'].cc--featured-item:focus-within:has(:focus-visible) {
    background: linear-gradient(
      155deg,
      color-mix(in oklab, var(--color-brand-primary) 14%, var(--color-surface-card)) 0%,
      var(--color-surface) 72%
    );
    border-color: color-mix(in oklab, var(--color-brand-primary) 45%, var(--color-border));
  }

  /* ═══════════════════════════════════════════
     TITLE-IN-COVER (article editorial overlay)
     Eyebrow + title render INSIDE the media tile, bottom-aligned over a
     scrim gradient. Reuses the featured variant's grid-overlay technique:
     thumb + body share one grid cell (body `align-self: end`), and the body
     stays statically positioned so the single full-card title anchor
     (`.cc__title a::after`) resolves against `.cc` and keeps covering the
     whole card.
     ═══════════════════════════════════════════ */

  .cc--title-in-cover {
    display: grid;
    /* Media row (fills) + caption row (auto). The media row is `1fr`: its floor
       is the thumb's aspect-ratio min-content, but it GROWS to fill when a
       taller sibling stretches the card — so the scrimmed title always sits on
       the image edge instead of floating over blank card in a mixed row that
       is taller than the media's natural aspect. */
    grid-template-rows: 1fr auto;
    /* Single column clamped to the card box: `minmax(0, 1fr)` (not the implicit
       `auto` track) keeps the overlaid body's min-content title from growing the
       column past the card and — with `overflow: visible` below — spilling the
       tile out to the right inside a fixed-width carousel/grid cell. (Codex-p7wc8) */
    grid-template-columns: minmax(0, 1fr);
    padding: 0;
    /* Floating-media card: the cover fills edge-to-edge, so the card surface
       itself is always transparent (no frame) regardless of the `chrome`
       prop, and overflow is visible so the media tile's own shadow escapes
       the card bounds. The media + its shadow ARE the card. (Codex-p7wc8) */
    background: transparent;
    border-color: transparent;
    overflow: visible;
    row-gap: var(--space-2);
    /* Queryable by its OWN width, so the title can follow it (round C1):
       `--text-3xl` follows the viewport, and split a word on a 150px tile.
       Safe for the reason JourneyEntryCard gives: every caller sizes this
       tile from outside (a grid cell, a rail or Carousel track). */
    container-type: inline-size;
  }

  /* Media tile carries its own shadow (the card is transparent). */
  .cc--title-in-cover .cc__thumb {
    box-shadow: var(--shadow-md);
  }
  .cc--title-in-cover:hover .cc__thumb,
  .cc--title-in-cover:focus-within:has(:focus-visible) .cc__thumb {
    box-shadow: var(--shadow-lg);
  }
  /* Card-level hover surface/shadow is redundant with the tile shadow here. */
  .cc--title-in-cover:hover,
  .cc--title-in-cover:focus-within:has(:focus-visible) {
    background: transparent;
    border-color: transparent;
    box-shadow: none;
  }

  .cc--title-in-cover .cc__thumb {
    grid-row: 1;
    grid-column: 1;
    /* Shrink to the clamped column rather than the image's intrinsic width. */
    min-width: 0;
    /* Fill the media row even when the card is stretched past the media's
       natural aspect (mixed rows). `stretch` grows the tile beyond its aspect
       floor so the cover image + scrimmed title reach down to the caption. */
    align-self: stretch;
    /* MUST be explicit, and it pairs with the `align-self: stretch` above.
       `justify-self` defaults to `normal`, which stretches only while the box
       is FREE to stretch: once `align-self: stretch` pins the block axis to a
       row SHORTER than the 3/4 ratio wants, the ratio takes over the inline
       axis and derives width from that height instead. Measured on an iPhone
       at 430px in a mixed carousel row: row 166px tall -> thumb 124.6px wide
       (166 x 3/4) inside a 350.6px column, leaving ~2/3 of the card empty and
       the cover reduced to a sliver. Isolated repro: uncapped the thumb
       correctly takes the full column (352.6 x 470.1); cap the row at 222px
       and it collapses to 129.8 x 173 — adding this line restores 352.6.
       The comment above reasoned about a card stretched PAST the media's
       natural aspect; this is the opposite case, a row SHORTER than it, where
       the same stretch squeezes the width. (Codex-hsjoc) */
    justify-self: stretch;
    /* Match the card radius so the media fills to the rounded card edge. */
    border-radius: var(--radius-xl);
  }

  .cc--title-in-cover .cc__body {
    grid-row: 1;
    grid-column: 1;
    /* Shrink to the clamped column so a long title can't widen the grid. */
    min-width: 0;
    align-self: end;
    z-index: 2;
    padding: var(--space-4);
    /* Scrim gradient — darkens the media bottom so overlaid text is legible
       over any photograph, on either theme. The mid-stops stay deep through
       the text block (≈70% at 45%, ≈35% at 75%) so the near-white
       --media-glyph title/kind line keeps AA contrast even over a light
       photo; only the very top edge fades out so the image still breathes. */
    background: linear-gradient(
      to top,
      var(--media-scrim),
      color-mix(in srgb, var(--media-scrim) 70%, transparent) 45%,
      color-mix(in srgb, var(--media-scrim) 35%, transparent) 75%,
      transparent 100%
    );
    border-radius: 0 0 var(--radius-xl) var(--radius-xl);
  }

  .cc--title-in-cover .cc__title a::after {
    z-index: 3;
  }

  /* Overlaid text uses --media-glyph (near-white) rather than the theme's
     --color-text so it never renders dark-on-dark over the scrim on a
     light org. Title also picks up the heading face for editorial weight. */
  .cc--title-in-cover .cc__title,
  .cc--title-in-cover .cc__title a {
    color: var(--media-glyph);
    font-family: var(--font-heading);
  }

  .cc--title-in-cover .cc__title a:hover {
    color: color-mix(in srgb, var(--media-glyph) 80%, var(--color-brand-accent));
  }

  /* Article title-in-cover is the card's hero — the headline carries the tile
     (articles are type-centric). Render it markedly larger than the neutral
     card title (R7: "article title could be bigger, ~1.5–1.8×"). --text-3xl
     is fluid (clamp scales with the viewport): ≈31px on a phone (≈1.7× the old
     --text-lg) up to ≈40px on desktop (≈1.7× the old --text-xl), so it stays
     inside the requested range at every width without a container step. The
     selector mirrors the article-title rule's specificity (0,6,0) and is
     declared later so it wins; scoped to article so a non-article caller that
     opts into title-in-cover keeps the neutral size.
     Bounded by the TILE too (round C1, and B3's finding at the sliders' ends,
     "Wha/t" at 320): 3xl on a 150px tile broke words in the middle, so the
     title follows the tile's width (11cqi), between text-lg and text-3xl. */
  .cc--title-in-cover[data-content-type]:not([data-variant='compact']):not([data-variant='resume']):not([data-variant='featured']) .cc__title {
    font-size: clamp(var(--text-lg), 11cqi, var(--text-3xl));
    line-height: var(--leading-tight);
  }

  /* Two-line clamp for the overlaid headline — the excerpt below needs room,
     and a 3xl title rarely needs three lines. Mirrors the article-title rule's
     (0,3,0) specificity and is declared later so it wins over the 3-line clamp. */
  .cc--title-in-cover[data-content-type] .cc__title {
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  /* Short excerpt inside the cover — gives article tiles "a little preview of
     what's actually in the article" so a card stretched to match a taller
     video/audio neighbour reads as content, not just a larger crop. Muted
     glyph tone sits under the title without competing with it. */
  .cc--title-in-cover .cc__cover-excerpt {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-sm);
    line-height: var(--leading-normal);
    color: color-mix(in srgb, var(--media-glyph) 78%, transparent);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  /* Featured pill on a title-in-cover article: the scrimmed body is a z-index
     stacking context anchored at the card bottom, and the pill lives inside the
     thumb (a lower context), so bottom-left it painted BEHIND the title. Move
     it to the TOP-left — clear of the bottom title block — and lift it. */
  .cc--title-in-cover .cc__featured-pill {
    top: var(--space-2);
    bottom: auto;
    z-index: 4;
  }

  /* Eyebrow kind-line — accent-tinted, lightened toward the glyph so it
     stays readable on the scrim while carrying the brand accent. */
  .cc--title-in-cover .cc__kind {
    color: color-mix(in srgb, var(--color-brand-accent) 55%, var(--media-glyph));
  }

  .cc--title-in-cover .cc__article-meta,
  .cc--title-in-cover .cc__article-byline,
  .cc--title-in-cover .cc__article-read-time {
    color: color-mix(in srgb, var(--media-glyph) 78%, transparent);
  }

  /* Brand-tinted gradient cover — stands in for the photograph on a
     title-in-cover card with no image. */
  .cc__cover {
    position: absolute;
    inset: 0;
  }

  /* Title-in-cover promotes the image above the always-present brand cover
     (mirrors the audio-media pattern) so the photo paints on top and a load
     error — even pre-hydration / no-JS — falls back to the gradient with no
     handler. (Codex-p7wc8) */
  .cc--title-in-cover .cc__image {
    position: relative;
  }

  /* Shared imageless cover — a brand plate standing in for a photograph on
     ANY title-in-cover tile (audio/video/article); the flair layer draws the
     type signature on top. (Codex-p7wc8)
     A LIGHTNESS-PINNED brand tone, the journey card's measured fix
     (JourneyEntryCard `.jec__cover-brand`, Codex-tnwnu), byte for byte so a
     journey and a content cover on one page read as one system
     (Codex-ixe2c). It was a mix into `--color-surface-card`, near-white on a
     light org, which left four faults from one pale base: a 1.015:1 dropcap,
     a grey-mud composite under the scrim, a hard dark edge on a light page,
     and the ramp's safe zone 0.3% under the title. Pinned, the plate is the
     same depth in both themes, as a photograph is, which `--media-glyph`
     (near-white in both themes) already assumes. The scrim is untouched:
     the plate was too pale, never the ramp. It shows only with no photo,
     which is drawn over it. */
  .cc__cover--brand {
    background: linear-gradient(
      158deg,
      oklch(from var(--color-brand-primary) 0.32 calc(c * 0.64) h) 0%,
      oklch(from var(--color-brand-primary) 0.26 calc(c * 0.55) h) 48%,
      oklch(from var(--color-brand-primary) 0.17 calc(c * 0.4) h) 100%
    );
  }
  /* Soft off-centre accent glow so the plate reads as LIT, not a flat ramp;
     pinned for the same reason (the journey card's glow). */
  .cc__cover--brand::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(
      92% 62% at 78% 6%,
      oklch(from var(--color-brand-accent) 0.58 calc(c * 0.95) h / 0.45),
      transparent 62%
    );
  }

  /* ═══════════════════════════════════════════
     FLAIR LAYER (Codex-p7wc8)
     The type's own signature, drawn over the cover but BEHIND the scrimmed
     title (z-index 1 vs the body's 2). Decorative — aria-hidden + no pointer
     events, so the whole-card title link still wins every click.
     ═══════════════════════════════════════════ */
  .cc__flair {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    overflow: hidden;
    border-radius: inherit;
  }

  /* AUDIO — a waveform field with a centred play disc over it. The box is
     the card's own span; AudioWaveform fills it (Codex-gxe2p). */
  .cc__flair-wave {
    display: block;
    position: absolute;
    left: 50%;
    top: 38%;
    transform: translate(-50%, -50%);
    width: 78%;
    height: 34%;
    color: color-mix(in srgb, var(--color-brand-primary) 55%, var(--media-glyph));
    opacity: var(--opacity-80, 0.8);
  }
  .cc__flair-disc,
  .cc__flair-ring {
    position: absolute;
    left: 50%;
    top: 38%;
    transform: translate(-50%, -50%);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-full);
    color: var(--media-glyph);
    background: color-mix(in srgb, var(--media-scrim) 46%, transparent);
    border: var(--border-width) var(--border-style)
      color-mix(in srgb, var(--media-glyph) 55%, transparent);
    backdrop-filter: blur(var(--blur-sm));
    -webkit-backdrop-filter: blur(var(--blur-sm));
  }
  .cc__flair-disc {
    width: var(--space-12);
    height: var(--space-12);
  }
  /* VIDEO — a larger play-ring, no waveform behind it. */
  .cc__flair-ring {
    width: calc(var(--space-12) + var(--space-4));
    height: calc(var(--space-12) + var(--space-4));
  }
  .cc__flair-disc :global(svg),
  .cc__flair-ring :global(svg) {
    fill: currentColor;
    /* optical centring of the play triangle inside the disc/ring */
    margin-left: 0.12em;
  }

  /* ARTICLE — an oversized serif dropcap ghosted top-left of the cover. */
  .cc__flair-dropcap {
    position: absolute;
    left: -0.04em;
    top: -0.12em;
    font-family: var(--font-heading);
    font-weight: var(--font-bold);
    font-size: calc(var(--text-display) * 1.7);
    line-height: var(--leading-none);
    /* 42%, the journey tile's ink on the same pinned plate (Codex-ixe2c):
       26% over the old pale base measured 1.015:1, no letterform at all.
       One alpha serves both themes because the plate is pinned. */
    color: color-mix(in srgb, var(--media-glyph) 42%, transparent);
    user-select: none;
  }

  /* Below-media caption row for title-in-cover articles. Auto-placed into
     the grid's implicit second row so it sits UNDER the media, giving the
     card the same media-plus-caption baseline as video/audio tiles. Reuses
     the shared `.cc__creator-*` avatar/name styles plus the read-time meta. */
  .cc__article-caption {
    grid-column: 1;
    /* Second (auto) grid row — sits UNDER the media row, never overlapping it. */
    grid-row: 2;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-2);
    min-width: 0;
    padding: var(--space-3);
    font-family: var(--font-body);
    font-size: var(--text-xs);
    line-height: var(--leading-tight);
    color: var(--color-text-tertiary);
  }

  /* Square off the media's lower corners when a caption follows, so the tile
     meets the caption flush; the card's own radius + overflow clip rounds the
     outer bottom corners. */
  .cc--article-captioned .cc__thumb {
    border-radius: var(--radius-xl) var(--radius-xl) 0 0;
  }

  .cc--article-captioned .cc__body {
    border-radius: 0;
  }

  /* Floating-media cards keep ALL corners rounded — the caption sits on the
     page background BELOW the tile (not on a contiguous card surface), so the
     media reads as a self-contained rounded tile. Overrides the square-bottom
     rule above for title-in-cover. (Codex-p7wc8) */
  .cc--title-in-cover.cc--article-captioned .cc__thumb {
    border-radius: var(--radius-xl);
  }
  /* Caption aligns with the tile's left edge (no card inset) and gets a small
     top gap from the media. */
  .cc--title-in-cover .cc__article-caption {
    padding: var(--space-1) var(--space-1) 0;
    color: var(--color-text-secondary);
  }

  @media (prefers-reduced-motion: reduce) {
    .cc[data-chrome='transparent'],
    .cc--title-in-cover {
      transition:
        background var(--duration-fast) var(--ease-default),
        border-color var(--duration-fast) var(--ease-default);
    }
  }
</style>
