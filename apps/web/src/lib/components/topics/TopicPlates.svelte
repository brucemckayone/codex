<!--
  @component TopicPlates

  A topic's Other topics (Org Home epic 6; prototype H, kit/topics.js
  `plate`, kit/topics.css `.tp-plate`): one sideways row of tall picture
  plates, each its topic's cover with its name, its blurb and how many pieces
  over a scrim at the foot. A way across, not a thing to play, so a plate is
  a link and nothing else.

  For you keeps its small tiles (decided 2026-11-30); a topic's page, where
  the topics are the subject, shows them as H does, big.

  A plate is a way in to its topic (`data-topic-way`, its picture
  `data-topic-pic`), so the topic move grows it into the next page's top.
-->
<script lang="ts">
  import Carousel from '$lib/components/carousel/Carousel.svelte';
  import type { TopicItem } from '$lib/components/topic/topic-card.types';
  import { coverCropSizes, getThumbnailSrcset, getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    topics: readonly TopicItem[];
    title: string;
    id: string;
  }

  const { topics, title, id }: Props = $props();

  /** 62% of a phone, 16rem from 768 (prototype H). */
  const SIZES = '(min-width: 48rem) 16rem, 62vw';
  /** The plate is 4:5; a wider picture is cropped, so drawn wider. */
  const PLATE = 4 / 5;

  const countOf = (topic: TopicItem): string | null =>
    topic.contentCount == null
      ? null
      : topic.contentCount === 1
        ? m.for_you_topic_count_one()
        : m.for_you_topic_count_other({ count: String(topic.contentCount) });
  const initialOf = (name: string) => (Array.from(name.trim())[0] ?? '').toUpperCase();
</script>

<section class="tpl" {id} data-part="others" aria-labelledby="{id}-h">
  <!-- The arrows sit in the head, never over a plate (H: `title('Other
       topics', null, others.length > 4)`). -->
  <Carousel
    items={[...topics]}
    itemMinWidth="var(--tpl-w)"
    gap="var(--space-4)"
    showArrows={topics.length > 4}
    ariaLabel={title}
  >
    {#snippet head(arrows)}
      <header class="tpl__head">
        <h2 class="tpl__h" id="{id}-h">{title}</h2>
        {@render arrows?.()}
      </header>
    {/snippet}
    {#snippet renderItem(topic)}
      {@const cover = topic.coverImageUrl ?? null}
      <a class="tpl-plate" href="/topics/{encodeURIComponent(topic.slug)}" data-topic-way={topic.slug}>
        <span class="tpl-plate__media" aria-hidden="true" data-topic-pic>
          {#if cover}
            <img
              class="tpl-plate__img"
              src={getThumbnailUrl(cover, 'md')}
              srcset={getThumbnailSrcset(cover) || undefined}
              sizes={coverCropSizes(SIZES, PLATE, cover)}
              alt=""
              loading="lazy"
              decoding="async"
            />
          {:else}
            <span class="tpl-plate__mark">{initialOf(topic.name)}</span>
          {/if}
        </span>
        <span class="tpl-plate__label">
          <span class="tpl-plate__rule" aria-hidden="true"></span>
          <span class="tpl-plate__name">{topic.name}</span>
          {#if topic.description}
            <span class="tpl-plate__desc">{topic.description}</span>
          {/if}
          {#if countOf(topic)}
            <span class="tpl-plate__count">{countOf(topic)}</span>
          {/if}
        </span>
      </a>
    {/snippet}
  </Carousel>
</section>

<style>
  .tpl {
    --tpl-w: 62vw;
    /* The head is inside the row; it keeps the part's own spacing. */
    --carousel-head-gap: var(--space-3);

    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-3);
    min-inline-size: 0;
    scroll-margin-block-start: var(--space-8);
  }

  @media (--breakpoint-md) {
    .tpl {
      --tpl-w: 16rem;
    }
  }

  .tpl__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .tpl__h {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
    letter-spacing: var(--tracking-tight);
    line-height: var(--leading-snug);
    overflow-wrap: anywhere;
  }

  .tpl-plate {
    position: relative;
    isolation: isolate;
    display: grid;
    align-content: end;
    inline-size: 100%;
    aspect-ratio: 4 / 5;
    overflow: clip;
    border-radius: var(--radius-lg);
    background: var(--media-scrim);
    color: var(--media-glyph);
    text-decoration: none;
  }

  .tpl-plate:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .tpl-plate__media {
    position: absolute;
    inset: 0;
    z-index: -2;
  }

  .tpl-plate__img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .tpl-plate__img {
      transition: scale var(--duration-slow) var(--ease-out);
    }

    .tpl-plate:hover .tpl-plate__img {
      scale: var(--card-image-hover-scale, 1.04);
    }
  }

  /* No cover: the brand's colour, and the topic's initial as texture. */
  .tpl-plate__mark {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: color-mix(in oklab, var(--color-brand-primary) 55%, var(--media-scrim));
    font-family: var(--font-heading);
    font-size: var(--text-5xl);
    line-height: var(--leading-none);
    color: color-mix(in srgb, var(--media-glyph) 30%, transparent);
  }

  /* The scrim at the foot, so the words read over any cover. */
  .tpl-plate::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(
      to top,
      color-mix(in srgb, var(--media-scrim) 92%, transparent),
      color-mix(in srgb, var(--media-scrim) 55%, transparent) 45%,
      transparent 75%
    );
  }

  .tpl-plate__label {
    display: grid;
    gap: var(--space-1);
    padding: var(--space-4);
  }

  .tpl-plate__rule {
    inline-size: var(--space-8);
    block-size: var(--border-width-thick);
    margin-block-end: var(--space-1);
    background: currentColor;
    opacity: var(--opacity-80);
  }

  .tpl-plate__name {
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    line-height: var(--leading-tight);
    overflow-wrap: anywhere;
  }

  @media (hover: hover) {
    .tpl-plate:hover .tpl-plate__name {
      text-decoration: underline;
      text-underline-offset: var(--space-0-5);
    }
  }

  .tpl-plate__desc {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: var(--text-sm);
    color: color-mix(in srgb, var(--media-glyph) 82%, transparent);
  }

  .tpl-plate__count {
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    color: color-mix(in srgb, var(--media-glyph) 82%, transparent);
  }
</style>
