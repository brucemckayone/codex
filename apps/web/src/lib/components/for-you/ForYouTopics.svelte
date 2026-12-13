<!--
  @component ForYouTopics

  Explore by topic, on For you (Org Home epic 5, Codex-4mxee.5.3; prototype
  H, kit/rows.js `topicWays`, `tplate=tile`, decided 2026-11-30): a way to go
  somewhere, not a thing to play. Small tiles, each in its topic's colour:
  its name, a small picture, how many pieces, and the arrow.

  Laid out by how many, in a grid so every topic is in sight: columns by
  count so no row is left with one (`topicColumns`), measured on the part's
  own width. Three rows at most: twelve on a desktop, six on a phone, the last
  place holding "All N topics", which opens the rest in place.

  THE TILE'S COLOUR. The prototype reads each cover's pixels for a tone. The
  app's covers come from the CDN without CORS, so a canvas cannot read them;
  instead the tile wears its own cover, blown up and blurred to its colours,
  under ONE uniform veil of the page's surface: the tile is in the topic's
  colour and its words keep the surface's contrast, in light and dark. No
  cover: the brand's colour stands in.

  Gone with fewer than two topics. A failed read keeps its box and says so.

  A tile opens its topic's own page (Codex-4mxee.6.2), and grows into its
  top (6.3: `data-topic-way`, its picture `data-topic-pic`). A topic's page
  reuses the part for its Other topics (`title`, and `minimum` one).
-->
<script lang="ts">
  import ChevronRightIcon from '$lib/components/ui/Icon/ChevronRightIcon.svelte';
  import type { TopicItem } from '$lib/components/topic/topic-card.types';
  import { liveTopics, topicColumns } from '$lib/for-you/org';
  import type { ForYouRead } from '$lib/for-you/types';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import ForYouHead from './ForYouHead.svelte';

  interface Props {
    read: ForYouRead<TopicItem[]>;
    /** The part's heading: For you's "Explore by topic" when left out. */
    title?: string;
    /** The fewest topics worth the part (For you: two). */
    minimum?: number;
  }

  const { read, title = m.for_you_topics_title(), minimum = 2 }: Props = $props();

  /** A phone's three rows of two, a desktop's three of four. */
  const CAP_NARROW = 6;
  const CAP_WIDE = 12;

  const headId = $props.id();
  const gridId = `${headId}-grid`;
  const topics = $derived(read.ok ? liveTopics(read.value) : []);
  const n = $derived(topics.length);
  const wide = $derived(topicColumns(n));
  let open = $state(false);

  const countOf = (topic: TopicItem): string | null =>
    topic.contentCount == null
      ? null
      : topic.contentCount === 1
        ? m.for_you_topic_count_one()
        : m.for_you_topic_count_other({ count: String(topic.contentCount) });

</script>

{#if !read.ok}
  <section class="fy-part" data-part="topics" aria-labelledby={headId}>
    <ForYouHead id={headId} {title} />
    <p class="fy-tps__failed" role="status">{m.for_you_topics_failed()}</p>
  </section>
{:else if n >= minimum}
  <section class="fy-part fy-tpsec" data-part="topics" aria-labelledby={headId}>
    <ForYouHead id={headId} {title} />
    <ul
      class="fy-tps"
      id={gridId}
      data-open={open || undefined}
      style:--fy-tp-cw={wide}
      style:--fy-tp-cm={Math.min(wide, 3)}
      style:--fy-tp-cn={n === 3 ? 1 : 2}
    >
      {#each topics as topic, i (topic.id)}
        <!-- One small file serves the picture and the wash: one request. -->
        {@const cover = topic.coverImageUrl ?? null}
        <li
          class="fy-tps__place"
          data-over={(n > CAP_NARROW && i >= CAP_NARROW - 1) || undefined}
          data-over-wide={(n > CAP_WIDE && i >= CAP_WIDE - 1) || undefined}
        >
          <a
            class="fy-tp"
            href="/topics/{encodeURIComponent(topic.slug)}"
            data-topic-way={topic.slug}
            data-covered={cover ? '' : undefined}
          >
            {#if cover}
              <img
                class="fy-tp__wash"
                src={getThumbnailUrl(cover, 'sm')}
                alt=""
                loading="lazy"
                decoding="async"
              />
            {/if}
            <span class="fy-tp__pic" aria-hidden="true" data-topic-pic>
              {#if cover}
                <img src={getThumbnailUrl(cover, 'sm')} alt="" loading="lazy" decoding="async" />
              {:else}
                <span class="fy-tp__mark">{topic.name.trim().charAt(0).toUpperCase()}</span>
              {/if}
            </span>
            <span class="fy-tp__words">
              <span class="fy-tp__name">{topic.name}</span>
              {#if countOf(topic)}
                <span class="fy-tp__n">{countOf(topic)}</span>
              {/if}
            </span>
            <span class="fy-tp__go" aria-hidden="true"><ChevronRightIcon size={16} /></span>
          </a>
        </li>
      {/each}
      {#if n > CAP_NARROW}
        <li class="fy-tps__place" data-more={n > CAP_WIDE ? 'wide' : 'narrow'}>
          <button
            type="button"
            class="fy-tp fy-tp--more"
            aria-expanded={open}
            aria-controls={gridId}
            onclick={() => (open = !open)}
          >
            <span class="fy-tp__words">
              <span class="fy-tp__name">
                {open ? m.for_you_topics_fewer() : m.for_you_topics_all({ count: String(n) })}
              </span>
            </span>
            <span class="fy-tp__go" aria-hidden="true"><ChevronRightIcon size={16} /></span>
          </button>
        </li>
      {/if}
    </ul>
  </section>
{/if}

<style>
  .fy-part {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
    min-inline-size: 0;
  }

  .fy-tps__failed {
    margin: 0;
    padding: var(--space-6);
    border-radius: var(--radius-lg);
    background: var(--color-surface-secondary);
    color: var(--color-text-secondary);
  }

  /* Columns by how many, on the part's own width (a folded or open sidebar
     gets the right count): two in a narrow box, at most three in between,
     the count's own on a desktop. */
  .fy-tpsec {
    container: fy-tp / inline-size;
  }

  .fy-tps {
    display: grid;
    grid-template-columns: repeat(var(--fy-tp-cn, 2), minmax(0, 1fr));
    /* Every row as tall as the tallest: a name on two lines never makes one
       row of tiles a different size. */
    grid-auto-rows: 1fr;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .fy-tps__place {
    display: flex;
    min-inline-size: 0;
  }

  @container fy-tp (max-width: 19rem) {
    .fy-tps {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @container fy-tp (min-width: 36rem) {
    .fy-tps {
      grid-template-columns: repeat(var(--fy-tp-cm, 3), minmax(0, 1fr));
      gap: var(--space-3);
    }
  }

  @container fy-tp (min-width: 56rem) {
    .fy-tps {
      grid-template-columns: repeat(var(--fy-tp-cw, 4), minmax(0, 1fr));
    }
  }

  /* Past three rows the rest wait behind "All N topics". */
  .fy-tps:not([data-open]) > [data-over] {
    display: none;
  }

  @container fy-tp (min-width: 56rem) {
    .fy-tps:not([data-open]) > [data-over]:not([data-over-wide]) {
      display: flex;
    }

    .fy-tps > [data-more='narrow'] {
      display: none;
    }
  }

  .fy-tp {
    position: relative;
    isolation: isolate;
    overflow: clip;
    flex: 1;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-inline-size: 0;
    min-block-size: var(--tap-target-min);
    padding: var(--space-2) var(--space-3) var(--space-2) var(--space-2);
    border: 0;
    border-radius: var(--radius-lg);
    /* No cover: the brand's colour, softly. */
    background: color-mix(
      in oklab,
      var(--color-brand-primary) calc(var(--opacity-20) * 100%),
      var(--color-surface)
    );
    color: var(--color-text);
    font: inherit;
    text-align: start;
    text-decoration: none;
    cursor: pointer;
  }

  .fy-tp:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  /* The cover, blown up, blurred to its colours and saturated, so under
     the veil the tile is a pale tint of the cover's own hue (prototype H,
     kit/topic.css --tt-wash), not grey … */
  .fy-tp__wash {
    /* One tone, with no pixel read (TopicMast's technique): the whole
       cover drawn tiny, blurred so its pixels run together, blown up. */
    position: absolute;
    inset: 0;
    z-index: -2;
    inline-size: var(--space-6);
    block-size: var(--space-6);
    margin: auto;
    object-fit: cover;
    filter: blur(var(--blur-sm)) saturate(2.5);
    transform: scale(50);
  }

  /* … under one uniform veil of the surface, over the whole tile. */
  .fy-tp[data-covered]::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    background: color-mix(
      in oklab,
      var(--color-surface) calc(var(--opacity-80) * 100%),
      transparent
    );
  }

  @media (prefers-reduced-motion: no-preference) {
    .fy-tp::before {
      transition: background-color var(--duration-fade) var(--ease-fade);
    }
  }

  @media (hover: hover) {
    .fy-tp[data-covered]:hover::before {
      background: color-mix(
        in oklab,
        var(--color-surface) calc(var(--opacity-70) * 100%),
        transparent
      );
    }

    .fy-tp:hover .fy-tp__name {
      text-decoration: underline;
      text-underline-offset: var(--space-0-5);
    }
  }

  .fy-tp--more {
    background: var(--color-surface-secondary);
  }

  .fy-tp__pic {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--space-8);
    block-size: var(--space-8);
    overflow: clip;
    border-radius: var(--radius-md);
    background: var(--color-brand-primary);
  }

  .fy-tp__pic img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .fy-tp__mark {
    font-family: var(--font-heading);
    font-size: var(--text-base);
    line-height: 1;
    color: var(--color-text-on-brand);
  }

  .fy-tp__words {
    flex: 1;
    display: grid;
    min-inline-size: 0;
  }

  .fy-tp__name {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    line-height: var(--leading-snug);
    overflow-wrap: anywhere;
  }

  .fy-tp__n {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .fy-tp__go {
    flex: none;
    display: none;
    color: var(--color-text-secondary);
  }

  .fy-tp--more[aria-expanded='true'] .fy-tp__go {
    rotate: -90deg;
  }

  @container fy-tp (min-width: 36rem) {
    .fy-tp {
      min-block-size: var(--space-16);
      padding: var(--space-3);
    }

    .fy-tp__pic {
      inline-size: var(--space-11);
      block-size: var(--space-11);
    }

    .fy-tp__name {
      font-size: var(--text-base);
    }

    .fy-tp__go {
      display: block;
    }
  }
</style>
