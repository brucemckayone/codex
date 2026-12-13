<!--
  @component KindShelf

  One topic's shelf in Watch, Listen or Read (Codex-4mxee.6.1; prototype H,
  kit/topics.js `paneBody`, round 5c): the topic's picture, name, a line of
  its words and how many, then its pieces sideways, twelve at most, all one
  card size. "See all N" opens the topic as a grid, twenty-four at a time.

  The words scan: a short blurb, two lines at most, then the count.
-->
<script lang="ts">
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
  /** Four films or articles to a view on a desktop, five recordings. */
  const CARD: Record<PieceType, string> = {
    video: 'calc(var(--space-48) + var(--space-16))',
    audio: 'calc(var(--space-32) + var(--space-12))',
    written: 'calc(var(--space-48) + var(--space-16))',
  };
  const PER_VIEW: Record<PieceType, number> = { video: 4, audio: 5, written: 4 };
  const cards = $derived(shelfCards(pieces));
  const seeAll = $derived(pieces.length > PER_VIEW[type]);
  const name = $derived(topic?.name ?? title);
  const initial = $derived((Array.from(name.trim())[0] ?? '').toUpperCase());
</script>

<section class="ks" id={anchor} data-shelf={topic?.slug ?? ''} aria-labelledby={headId}>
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
          <a class="ks__link" {href} data-topic-way={topic?.slug}>{name}</a>
        {:else}
          {name}
        {/if}
      </h2>
      <p class="ks__sub">
        {#if topic?.description}<span class="ks__desc">{topic.description}</span>{/if}
        <span class="ks__count">{count}</span>
      </p>
    </div>
    {#if seeAll}
      <button type="button" class="ks__all" onclick={onSeeAll}>
        {m.for_you_see_all({ count: String(pieces.length) })}
      </button>
    {/if}
  </header>
  <Carousel
    items={cards}
    itemMinWidth={CARD[type]}
    gap="var(--space-4)"
    showArrows={cards.length > PER_VIEW[type]}
    ariaLabel={name}
  >
    {#snippet renderItem(piece)}
      <PieceCard {piece} {access} {orgSlug} sizes={cappedSizes(82, type === 'audio' ? '11rem' : '16rem')} />
    {/snippet}
  </Carousel>
</section>

<style>
  .ks {
    display: grid;
    gap: var(--space-3);
    min-inline-size: 0;
    scroll-margin-block-start: var(--space-20);
  }

  .ks__head {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-1) var(--space-3);
  }

  .ks__head:not(:has(.ks__dot)) {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .ks__dot {
    display: grid;
    place-items: center;
    inline-size: var(--space-10);
    block-size: var(--space-10);
    overflow: clip;
    border-radius: var(--radius-full);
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

  .ks__words {
    display: grid;
    gap: var(--space-0-5);
    min-inline-size: 0;
  }

  .ks__name {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-xl);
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

    .ks__all {
      grid-column: 1 / -1;
      justify-self: start;
      padding-inline: 0;
    }
  }
</style>
