<!--
  @component KindShelf

  One topic's shelf in Watch, Listen or Read (Codex-4mxee.6.1; prototype H,
  kit/topics.js `paneBody`, round 5c): the topic's picture, name, a line of
  its words and how many, then its pieces sideways, twelve at most, all one
  card size. "See all N" opens the topic as a grid, twenty-four at a time.

  The words scan: a short blurb, two lines at most, then the count.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import Carousel from '$lib/components/carousel/Carousel.svelte';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import type { Piece, PieceType } from '$lib/kinds/filters';
  import { shelfCards } from '$lib/kinds/view';
  import { cappedSizes, getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import PieceCard from './PieceCard.svelte';

  interface Props {
    /** The topic, or null for what no topic holds. */
    topic: { slug: string; name: string; description?: string | null; coverImageUrl?: string | null } | null;
    /** The shelf's name when it has no topic. */
    title: string;
    /** Its pieces, the filters on (the whole list: the shelf shows twelve). */
    pieces: readonly Piece[];
    /** "12 of 30 videos" / "30 videos". */
    count: string;
    type: PieceType;
    access: ForYouRead<ForYouAccess>;
    orgSlug: string;
    onSeeAll: () => void;
    /** The heading's link (a topic's own page), when it has one. */
    href?: string | null;
    /** The element id a topic jump scrolls to. */
    anchor: string;
  }

  const { topic, title, pieces, count, type, access, orgSlug, onSeeAll, href = null, anchor }: Props =
    $props();

  const headId = $props.id();
  /**
   * Four films or articles to a view on a desktop, five recordings, and no
   * tile narrower than 15rem (prototype H, kit/kit.css round C1, the owner:
   * cards "way too small"): a shelf scrolls, so a wider tile costs nothing,
   * and it keeps its words. The arrows show only where the shelf can move.
   * The widths are the style's (`--ks-card`), so no size reads as a `sizes`.
   */
  const PER_VIEW: Record<PieceType, number> = { video: 4, audio: 5, written: 4 };
  const cards = $derived(shelfCards(pieces));
  const seeAll = $derived(pieces.length > PER_VIEW[type]);
  const name = $derived(topic?.name ?? title);
  const initial = $derived((Array.from(name.trim())[0] ?? '').toUpperCase());
</script>

<section class="ks" id={anchor} data-shelf={topic?.slug ?? ''} data-type={type} aria-labelledby={headId}>
  <!-- The arrows sit in the head beside See all, never over a card (H:
       kit/topics.js `paneBody`: arrows and See all together, only where more
       than a view's worth waits). -->
  <Carousel
    items={cards}
    itemMinWidth="var(--ks-card)"
    gap="var(--space-4)"
    showArrows={seeAll}
    ariaLabel={name}
    head={shelfHead}
  >
    {#snippet renderItem(piece)}
      <PieceCard {piece} {access} {orgSlug} sizes={cappedSizes(82, '16rem')} />
    {/snippet}
  </Carousel>
</section>

{#snippet shelfHead(arrows: Snippet | null)}
  <header class="ks__head">
    {#if topic}
      <span class="ks__dot" aria-hidden="true">
        {#if topic.coverImageUrl}
          <img src={getThumbnailUrl(topic.coverImageUrl, 'sm')} alt="" loading="lazy" decoding="async" />
        {:else}
          {initial}
        {/if}
      </span>
    {/if}
    <div class="ks__words">
      <h2 class="ks__name" id={headId} tabindex="-1">
        {#if href}
          <a class="ks__link" {href} data-topic-way={topic?.slug}
            >{name}<span class="ks__chev" aria-hidden="true">›</span></a
          >
        {:else}
          {name}
        {/if}
      </h2>
      <p class="ks__sub">
        {#if topic?.description}<span class="ks__desc">{topic.description}</span>{/if}
        <span class="ks__count">{count}</span>
      </p>
    </div>
    {#if arrows || seeAll}
      <span class="ks__tools">
        {@render arrows?.()}
        {#if seeAll}
          <button type="button" class="ks__all" onclick={onSeeAll}>
            {m.for_you_see_all({ count: String(pieces.length) })}
          </button>
        {/if}
      </span>
    {/if}
  </header>
{/snippet}

<style>
  .ks {
    --ks-card: max(calc(var(--space-48) + var(--space-16)), 15rem);

    /* The head is inside the row; it keeps the shelf's own spacing. */
    --carousel-head-gap: var(--space-3);

    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-inline-size: 0;
    scroll-margin-block-start: var(--space-20);
  }

  .ks[data-type='audio'] {
    --ks-card: max(calc(var(--space-32) + var(--space-12)), 15rem);
  }

  /* A phone: the next card peeks, a film or an article 62% wide, a square
     recording 42% (prototype H, kit/app.css `--hp-share`); the 15rem floor
     is from 768 up. */
  @media (--below-md) {
    .ks {
      --ks-card: 62%;
    }

    .ks[data-type='audio'] {
      --ks-card: 42%;
    }
  }

  /* A recording's cover is square (prototype H, kit/blocks.css
     `[data-cover='square']`): a shelf is one kind, so one card size. */
  .ks[data-type='audio'] :global(.sc) {
    --card-cover-ratio: 1 / 1;
  }

  /* The topic's square cover beside its name, its words under both
     (prototype H, kit/topics.css `.tp-shelf__head`). */
  .ks__head {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-2) var(--space-3);
  }

  .ks__head:not(:has(.ks__dot)) {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .ks__words {
    display: contents;
  }

  .ks__sub {
    grid-column: 1 / -1;
  }

  .ks__dot {
    display: grid;
    place-items: center;
    inline-size: var(--space-10);
    block-size: var(--space-10);
    overflow: clip;
    border-radius: var(--radius-md);
    background: color-mix(in oklab, var(--color-brand-primary) calc(var(--opacity-20) * 100%), var(--color-surface));
    color: var(--color-text);
    font-family: var(--font-heading);
    font-weight: var(--font-semibold);
  }

  .ks__dot img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .ks__name {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
    overflow-wrap: anywhere;
  }

  .ks__name:focus {
    outline: none;
  }

  .ks__link {
    color: inherit;
    text-decoration: none;
  }

  .ks__link:hover {
    text-decoration: underline;
    text-underline-offset: var(--space-1);
  }

  /* "›": the name leads to the topic's own page. */
  .ks__chev {
    display: inline-block;
    margin-inline-start: var(--space-1);
    color: var(--color-text);
    font-family: var(--font-body);
    font-size: var(--text-base);
    text-decoration: none;
  }

  .ks__link:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }

  .ks__sub {
    display: -webkit-box;
    margin: 0;
    overflow: hidden;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .ks__desc::after {
    content: ' ';
  }

  .ks__count {
    font-variant-numeric: tabular-nums;
  }

  /* The head's tools: the arrows (from lg up), then See all (H's
     `.ap-head__tools`). */
  .ks__tools {
    grid-row: 1;
    grid-column: -2;
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  .ks__all {
    min-block-size: var(--space-11);
    padding-inline: var(--space-3);
    border: 0;
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--color-interactive);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    white-space: nowrap;
    cursor: pointer;
  }

  .ks__all:hover {
    background: var(--color-surface-secondary);
  }

  .ks__all:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* A phone: the words over the shelf, See all under them. */
  @media (--below-sm) {
    .ks__head {
      grid-template-columns: auto minmax(0, 1fr);
    }

    .ks__head:not(:has(.ks__dot)) {
      grid-template-columns: minmax(0, 1fr);
    }

    .ks__tools {
      grid-row: auto;
      grid-column: 1 / -1;
      justify-self: start;
    }

    .ks__all {
      padding-inline: 0;
    }
  }
</style>
