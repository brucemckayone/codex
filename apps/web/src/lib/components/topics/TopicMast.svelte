<!--
  @component TopicMast

  A topic's top (Codex-4mxee.6.2; prototype H, kit/topic.js `ownHead`,
  rounds T1 and T2): its cover beside its name, a short line of its words,
  what is in it, and ONE next thing.

  THE TONE (prototype H, kit/topic.css `--tt-*`): the page's wash and the
  band behind the words are the COVER's tone, never the brand's: the wash a
  pale tint of it (T2, the owner: "full width wash with the deep panel"),
  the band a dark one under a neutral veil. H reads the cover's pixels; the
  app's covers come from the CDN without CORS, so instead the cover is drawn
  tiny and blurred into its average colours, then blown up. Each is ONE
  uniform veil over the whole of it, never patches behind words
  ("terrible"). For you's tiles take their tone the same way
  (ForYouTopics). No cover: the brand's colour stands in.

  The words scan: a long blurb folds on a phone (More opens it in place).
-->
<script lang="ts">
  import type { TopicItem } from '$lib/components/topic/topic-card.types';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import type { PieceType } from '$lib/kinds/filters';
  import type { NextThing } from '$lib/topics/page';
  import { LONG_BLURB } from '$lib/topics/page';
  import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
  import { formatDuration, formatDurationHuman, formatPrice } from '$lib/utils/format';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { buildContentUrl } from '$lib/utils/subdomain';
  import { page } from '$app/state';
  import * as m from '$paraglide/messages';

  interface Props {
    topic: TopicItem;
    orgName: string;
    orgSlug: string;
    /** "9 pieces (5 videos, 4 articles) and 2 portals", or null with the list unread. */
    facts: string | null;
    next: NextThing | null;
    /** The element id a jump to the top scrolls to. */
    id: string;
  }

  const { topic, orgName, orgSlug, facts, next, id }: Props = $props();

  const cover = $derived(topic.coverImageUrl ?? null);
  const long = $derived((topic.description ?? '').length > LONG_BLURB);
  let open = $state(false);
  const blurbId = $props.id();
  const initial = $derived((Array.from(topic.name.trim())[0] ?? '').toUpperCase());
  const size = $derived(topic.name.length <= 16 ? 'short' : topic.name.length > 28 ? 'long' : undefined);

  const START: Record<PieceType, () => string> = {
    video: m.frame_kind_watch,
    audio: m.frame_kind_listen,
    written: m.frame_kind_read,
  };
  const KIND: Record<PieceType, () => string> = {
    video: m.content_type_video,
    audio: m.content_type_audio,
    written: m.content_type_article,
  };
  const hrefOf = (piece: { slug: string | null; id: string; organizationSlug?: string | null }) =>
    buildContentUrl(page.url, {
      slug: piece.slug,
      id: piece.id,
      organizationSlug: piece.organizationSlug ?? orgSlug,
    });

  // Carry on (prototype H's top band): the piece under way here, how long is
  // left, and its own verb ("Keep listening").
  const RESUME: Record<ContinueWatchingItem['contentType'], () => string> = {
    video: m.library_resume,
    audio: m.library_resume_listening,
    article: m.library_resume_reading,
  };
  const KIND_OF: Record<ContinueWatchingItem['contentType'], () => string> = {
    video: m.content_type_video,
    audio: m.content_type_audio,
    article: m.content_type_article,
  };
  /** A piece the topic lists, as Carry on names its kind (while its row is on its way). */
  const ITEM_KIND: Record<PieceType, ContinueWatchingItem['contentType']> = {
    video: 'video',
    audio: 'audio',
    written: 'article',
  };
  const lengthOf = (item: ContinueWatchingItem) => item.progress.durationSeconds || item.duration;
  const leftOf = (item: ContinueWatchingItem) => {
    const left = lengthOf(item) - (item.progress.positionSeconds ?? 0);
    return left > 0 ? m.library_time_remaining({ time: formatDurationHuman(left) }) : null;
  };
  const percentOf = (item: ContinueWatchingItem) => {
    const length = lengthOf(item);
    return length > 0 ? Math.min(100, Math.round(((item.progress.positionSeconds ?? 0) / length) * 100)) : 0;
  };
</script>

<header class="tm" {id} data-covered={cover ? '' : undefined}>
  <div class="tm__ground" aria-hidden="true">
    {#if cover}
      <img class="tm__wash" src={getThumbnailUrl(cover, 'sm')} alt="" decoding="async" />
    {/if}
  </div>
  <!-- The topic's top: what a way in grows into (Codex-4mxee.6.3). -->
  <div class="tm__in" data-topic-top={topic.slug}>
    <!-- The band (prototype H, kit/topic.css `.tt-mast`, T2's "deep panel"):
         the cover's own colours, blurred and darkened, under ONE uniform
         veil over the whole panel, so every word sits on the same ground. -->
    <div class="tm__band" aria-hidden="true">
      {#if cover}
        <img class="tm__band-img" src={getThumbnailUrl(cover, 'sm')} alt="" decoding="async" />
      {/if}
    </div>
    <div class="tm__words">
      <p class="tm__kicker">{m.topic_kicker({ org: orgName })}</p>
      <h1 class="tm__name" data-len={size} tabindex="-1">{topic.name}</h1>
      {#if topic.description}
        <p class="tm__desc" id={blurbId} data-long={long ? '' : undefined} data-open={open ? '' : undefined}>
          {topic.description}
        </p>
        {#if long}
          <button
            type="button"
            class="tm__fold"
            aria-expanded={open}
            aria-controls={blurbId}
            onclick={() => (open = !open)}
          >
            {open ? m.topic_less() : m.topic_more()}
          </button>
        {/if}
      {/if}
      {#if facts}<p class="tm__facts">{facts}</p>{/if}

      {#if next}
        <div class="tm__next" data-how={next.how}>
          <Awaits value={next.how === 'waiting' ? PENDING : next}>
          {#snippet waiting()}
          {#if next?.how === 'waiting'}
            {@const first = next.pieces[0] ?? null}
            <!-- Carry on while its rows are on their way (a first page streams
                 them): the same box, its words from the pieces the topic
                 lists, and bars where how far you are will land. -->
            <p class="tm__label">{m.topic_carry_on()}</p>
            <div class="tm__row" aria-busy="true">
              {#if first}
                <a class="tm__piece" href={hrefOf(first)}>
                  {#if first.thumbnail}
                    <img src={getThumbnailUrl(first.thumbnail, 'sm')} alt="" loading="lazy" decoding="async" />
                  {:else}
                    <span class="tm__blank" aria-hidden="true"></span>
                  {/if}
                  <span class="tm__piece-words">
                    <b>{first.title}</b>
                    <span aria-hidden="true"><Skeleton width="8rem" height="1lh" /></span>
                    <span class="tm__track" aria-hidden="true"></span>
                  </span>
                </a>
                <a class="tm__go" href={hrefOf(first)}>{RESUME[ITEM_KIND[first.contentType]]()}</a>
              {:else}
                <span class="tm__piece" aria-hidden="true">
                  <span class="tm__blank"></span>
                  <span class="tm__piece-words">
                    <b><Skeleton width="10rem" height="1lh" /></b>
                    <span><Skeleton width="8rem" height="1lh" /></span>
                    <span class="tm__track"></span>
                  </span>
                </span>
                <span class="tm__go" aria-hidden="true"><Skeleton width="var(--space-24)" height="1lh" /></span>
              {/if}
            </div>
            {#if next.pieces.length > 1}
              {@const also = next.pieces[1] ?? null}
              <p class="tm__also">
                {m.topic_also_under_way()}
                {#if also}
                  <a href={hrefOf(also)}>{also.title}</a>
                {:else}
                  <span aria-hidden="true"><Skeleton width="8rem" height="1lh" /></span>
                {/if}
              </p>
            {/if}
          {/if}
          {/snippet}
          {#snippet children(next)}
          {#if next.how === 'carry'}
            {@const item = next.item}
            {@const left = leftOf(item)}
            <p class="tm__label">{m.topic_carry_on()}</p>
            <div class="tm__row">
              <a class="tm__piece" href={hrefOf(item)}>
                {#if item.thumbnail}
                  <img src={getThumbnailUrl(item.thumbnail, 'sm')} alt="" loading="lazy" decoding="async" />
                {:else}
                  <span class="tm__blank" aria-hidden="true"></span>
                {/if}
                <span class="tm__piece-words">
                  <b>{item.title}</b>
                  <span>{KIND_OF[item.contentType]()}{#if left}, {left}{/if}</span>
                  <span class="tm__track" aria-hidden="true">
                    <span class="tm__done" style:inline-size="{percentOf(item)}%"></span>
                  </span>
                </span>
              </a>
              <a class="tm__go" href={hrefOf(item)}>{RESUME[item.contentType]()}</a>
            </div>
            {#if next.also}
              <p class="tm__also">
                {m.topic_also_under_way()}
                <a href={hrefOf(next.also)}>{next.also.title}</a>
              </p>
            {/if}
          {:else if next.how === 'member'}
            <p class="tm__label">
              {next.all ? m.kind_who_member() : m.topic_some_for_members({ count: String(next.count) })}
            </p>
            <p class="tm__line">{next.all ? m.topic_members_all() : m.topic_members_rest()}</p>
            <a class="tm__go" href="/pricing">{m.topic_see_membership()}</a>
          {:else}
            {@const piece = next.piece}
            <p class="tm__label">{next.how === 'buy' ? m.kind_who_buy() : m.topic_start_here()}</p>
            <div class="tm__row">
              <a class="tm__piece" href={hrefOf(piece)}>
                {#if piece.thumbnail}
                  <img src={getThumbnailUrl(piece.thumbnail, 'sm')} alt="" loading="lazy" decoding="async" />
                {:else}
                  <span class="tm__blank" aria-hidden="true"></span>
                {/if}
                <span class="tm__piece-words">
                  <b>{piece.title}</b>
                  <span>
                    {KIND[piece.contentType]()}{#if piece.durationSeconds}, {formatDuration(piece.durationSeconds)}{/if}
                  </span>
                </span>
              </a>
              <a class="tm__go" href={hrefOf(piece)}>
                {next.how === 'buy'
                  ? m.topic_buy_for({ price: formatPrice(piece.priceCents ?? 0) })
                  : START[piece.contentType]()}
              </a>
            </div>
          {/if}
          {/snippet}
          </Awaits>
        </div>
      {/if}
    </div>
    <figure class="tm__pic" data-topic-pic>
      {#if cover}
        <img
          src={getThumbnailUrl(cover, 'lg')}
          srcset="{getThumbnailUrl(cover, 'md')} 640w, {getThumbnailUrl(cover, 'lg')} 1280w"
          sizes="(min-width: 64rem) 32rem, 100vw"
          alt=""
          decoding="async"
        />
      {:else}
        <span class="tm__mark" aria-hidden="true">{initial}</span>
      {/if}
    </figure>
  </div>
</header>

<style>
  /* The page's top: the cover's colours washed across the page's whole room
     behind ONE panel (prototype H, kit/topic.css T2 "combo": "full width
     wash with the deep panel"). The panel is the band and the cover: the
     words on a band of the cover's own colour, the cover filling its side,
     and the one next thing in the band. */
  .tm {
    /* No cover: the brand's own deep colour is the band (H's --tt-from
       falls back to the brand), and the inks on it lean to its hue. */
    --_deep: oklch(from var(--color-brand-primary) 0.24 calc(c * 0.6) h);
    --_on: oklch(from var(--color-brand-primary) 0.97 0.012 h);
    --_on-quiet: oklch(from var(--color-brand-primary) 0.85 0.03 h);

    position: relative;
    isolation: isolate;
    padding: var(--space-8) var(--space-8) var(--space-4);
  }

  /* A cover: the band is the COVER's tone, never the brand's (prototype H,
     kit/topic.css --tt-deep: the cover's hue at a low lightness). H reads
     the cover's pixels; the CDN sends no CORS, so here the cover itself,
     blurred and darkened under a NEUTRAL veil, is the band, and its hue
     shows through. The ground before it loads and the inks are neutral
     too, so no brand hue leaks into a blue topic. */
  .tm[data-covered] {
    --_deep: var(--media-scrim);
    --_on: oklch(from var(--color-brand-primary) 0.97 0 h);
    --_on-quiet: oklch(from var(--color-brand-primary) 0.85 0 h);
  }

  .tm__ground {
    --_fade: linear-gradient(to bottom, black 55%, transparent);

    position: absolute;
    inset: 0 0 calc(-1 * var(--space-20));
    z-index: -1;
    overflow: clip;
    background: color-mix(
      in oklab,
      var(--color-brand-primary) calc(var(--opacity-10) * 100%),
      var(--color-background)
    );
    -webkit-mask-image: var(--_fade);
    mask-image: var(--_fade);
    pointer-events: none;
  }

  .tm[data-covered] .tm__ground {
    background: none;
  }

  /* ONE TONE FROM THE COVER, with no pixel read: the whole cover drawn
     tiny, blurred so its pixels run together into its average colours, then
     blown up past its blurred edge. The tone is the cover's, almost flat,
     as H's --tt-from. */
  .tm__wash,
  .tm__band-img {
    position: absolute;
    inset: 0;
    inline-size: var(--space-10);
    block-size: var(--space-10);
    max-inline-size: none;
    margin: auto;
    object-fit: cover;
  }

  .tm__wash {
    filter: blur(var(--blur-sm)) saturate(2);
    transform: scale(100);
  }

  /* … under ONE uniform veil of the page's ground, over the whole wash
     (saturated first, so the tint keeps the cover's hue, H's --tt-wash):
     quiet, so the panel keeps its edge on it. */
  .tm[data-covered] .tm__ground::after {
    content: '';
    position: absolute;
    inset: 0;
    background: color-mix(
      in oklab,
      var(--color-background) calc(var(--opacity-80) * 100%),
      transparent
    );
  }

  /* THE PANEL: on a phone the cover above the band; from 768 the band
     beside the cover, five parts to six. */
  .tm__in {
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    max-inline-size: var(--container-max);
    margin-inline: auto;
    overflow: clip;
    border-radius: var(--radius-lg);
    background: var(--_deep);
    box-shadow: var(--shadow-lg);
    color: var(--_on);
  }

  @media (--breakpoint-md) {
    .tm__in {
      grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
      align-items: stretch;
    }
  }

  .tm__band {
    position: absolute;
    inset: 0;
    z-index: -1;
    overflow: clip;
  }

  .tm__band-img {
    filter: blur(var(--blur-sm)) saturate(1.2) brightness(0.65);
    transform: scale(100);
  }

  /* ONE uniform neutral veil over the whole band. With the darkening above
     a white cover lands at sRGB 0.33 (luminance 0.09): 7:1 for the words,
     5:1 for the quiet ones. A blue-grey sky lands a dark blue-grey, H's
     --tt-deep (L 0.3) give or take. */
  .tm__band::after {
    content: '';
    position: absolute;
    inset: 0;
    background: color-mix(in oklab, black calc(var(--opacity-50) * 100%), transparent);
  }

  .tm__words {
    display: grid;
    align-content: center;
    gap: var(--space-2);
    min-inline-size: 0;
    padding: var(--space-6) var(--space-5) var(--space-5);
  }

  @media (--breakpoint-md) {
    .tm__words {
      padding: var(--space-8);
    }
  }

  .tm__kicker {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--_on-quiet);
  }

  .tm__name {
    margin: 0;
    color: inherit;
    font-family: var(--font-heading);
    font-size: var(--text-3xl);
    line-height: var(--leading-tight);
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  .tm__name:focus {
    outline: none;
  }

  .tm__name[data-len='long'] {
    font-size: var(--text-2xl);
  }

  @media (--breakpoint-md) {
    .tm__name {
      font-size: var(--text-4xl);
    }

    /* A short name at display size (prototype H): the scale's 5xl is
       smaller than its 4xl, so it is not the step up it reads as. */
    .tm__name[data-len='short'] {
      font-size: var(--text-display);
      line-height: var(--leading-display);
    }

    .tm__name[data-len='long'] {
      font-size: var(--text-3xl);
    }
  }

  /* Short words, never a block of text. */
  .tm__desc {
    margin: 0;
    max-inline-size: 46ch;
    text-wrap: pretty;
  }

  @media (--breakpoint-md) {
    .tm__desc {
      font-size: var(--text-lg);
    }
  }

  @media (--below-md) {
    .tm {
      padding-inline: var(--space-4);
    }

    .tm__desc[data-long]:not([data-open]) {
      display: -webkit-box;
      overflow: hidden;
      -webkit-line-clamp: 4;
      line-clamp: 4;
      -webkit-box-orient: vertical;
    }
  }

  @media (--breakpoint-md) {
    .tm__fold {
      display: none;
    }
  }

  .tm__fold {
    justify-self: start;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: var(--font-semibold);
    text-decoration: underline;
    cursor: pointer;
  }

  .tm__facts {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--_on-quiet);
  }

  /* The one next thing, in a box of its own in the band. */
  .tm__next {
    display: grid;
    gap: var(--space-2);
    margin-block-start: var(--space-3);
    padding: var(--space-3);
    border: var(--border-width) var(--border-style) color-mix(in oklab, var(--_on) 16%, transparent);
    border-radius: var(--radius-md);
    background: color-mix(in oklab, var(--_on) 9%, transparent);
  }

  .tm__label {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    text-transform: var(--text-transform-label, none);
    color: var(--_on-quiet);
  }

  .tm__line {
    margin: 0;
    font-size: var(--text-sm);
  }

  .tm__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  /* 14rem is where the verb wraps under the piece (H's .tt-next__piece). A
     wrap point, not a spacing: a density-scaled space token would move it. */
  .tm__piece {
    flex: 1 1 14rem;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-inline-size: 0;
    color: inherit;
    text-decoration: none;
  }

  .tm__piece img,
  .tm__blank {
    flex: none;
    inline-size: var(--space-14);
    block-size: var(--space-14);
    border-radius: var(--radius-sm);
    object-fit: cover;
    background: color-mix(in oklab, var(--_on) 12%, transparent);
  }

  .tm__piece-words {
    display: grid;
    min-inline-size: 0;
  }

  .tm__piece-words b {
    font-weight: var(--font-semibold);
    line-height: var(--leading-snug);
  }

  .tm__piece-words > span:not(.tm__track) {
    font-size: var(--text-sm);
    color: var(--_on-quiet);
  }

  .tm__go {
    flex: none;
    display: inline-flex;
    align-items: center;
    min-block-size: var(--space-10);
    padding-inline: var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
    font-weight: var(--font-semibold);
    text-decoration: none;
    justify-self: start;
  }

  /* On a phone the verb takes its own line, the width of the band (H). */
  @media (--below-md) {
    .tm__go {
      flex: 1 1 100%;
      justify-content: center;
    }
  }

  /* Carry on's bar: how far, under the piece's words (H's band). */
  .tm__track {
    display: block;
    block-size: var(--space-1);
    margin-block-start: var(--space-2);
    border-radius: var(--radius-full);
    background: color-mix(in oklab, currentColor 22%, transparent);
    overflow: clip;
  }

  .tm__done {
    display: block;
    block-size: 100%;
    border-radius: inherit;
    background: var(--color-interactive);
  }

  .tm__also {
    margin: var(--space-2) 0 0;
    font-size: var(--text-sm);
    color: var(--_on-quiet);
  }

  /* A link in running words is underlined, as H's is: colour alone does not
     say it is one. */
  .tm__also a {
    color: var(--_on);
    text-decoration: underline;
    text-underline-offset: var(--space-0-5);
  }

  .tm__go:focus-visible,
  .tm__piece:focus-visible,
  .tm__fold:focus-visible,
  .tm__also a:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* The cover fills its side of the panel; on a phone it leads. */
  .tm__pic {
    position: relative;
    order: -1;
    margin: 0;
    min-block-size: 0;
    aspect-ratio: 16 / 10;
    background: color-mix(in oklab, var(--_on) 8%, transparent);
  }

  @media (--breakpoint-md) {
    .tm__pic {
      order: 0;
      aspect-ratio: auto;
    }

    /* The panel's least height: the cover at 4:3 beside short words. */
    .tm__pic::before {
      content: '';
      display: block;
      aspect-ratio: 4 / 3;
    }
  }

  .tm__pic img {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .tm__mark {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font-family: var(--font-heading);
    font-size: var(--text-5xl);
    color: color-mix(in oklab, var(--_on) 40%, transparent);
  }
</style>
