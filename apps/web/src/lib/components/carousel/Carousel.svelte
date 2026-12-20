<!--
  @component Carousel

  A horizontal scrollable row of items with CSS scroll-snap, navigation arrows,
  touch/swipe support, keyboard accessibility, and responsive item sizing.

  @prop {T[]} items - Array of items to render
  @prop {Snippet<[T, number]>} renderItem - Snippet that renders a single item
  @prop {string} title - Optional section title
  @prop {string} viewAllHref - URL for "View All" link
  @prop {string} viewAllLabel - Label for "View All" link
  @prop {string} itemMinWidth - Minimum width for each item (CSS value)
  @prop {string} [itemMaxWidth] - The widest an item grows (CSS value; 400px by default)
  @prop {string} gap - Gap between items (design token reference)
  @prop {boolean} showArrows - Show navigation arrows
  @prop {'page' | number} scrollAmount - Scroll distance per arrow click
  @prop {string} ariaLabel - Accessible label for the carousel region
  @prop {Snippet<[Snippet | null]>} [head] - The row's own head, handed the row's
    arrows to place in it (prototype H: a row's arrows sit in its head, beside
    its link, never over a card). With it, no arrows are drawn over the row.
-->
<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { onMount } from 'svelte';
  import { ChevronLeftIcon, ChevronRightIcon } from '$lib/components/ui/Icon';
  import * as m from '$paraglide/messages';

  interface Props extends HTMLAttributes<HTMLDivElement> {
    items: T[];
    renderItem: Snippet<[T, number]>;
    title?: string;
    viewAllHref?: string;
    viewAllLabel?: string;
    itemMinWidth?: string;
    /** The widest an item grows (a viewport cap still applies); 400px by default. */
    itemMaxWidth?: string;
    gap?: string;
    showArrows?: boolean;
    scrollAmount?: 'page' | number;
    ariaLabel?: string;
    /**
     * When true, the first carousel item is rendered at ~2× the regular
     * item width. Used on the org landing feed where each per-domain
     * section leads with a "hero" tile (Netflix-style row anchor).
     */
    firstItemHero?: boolean;
    /**
     * The row's own head, handed its arrows (null when `showArrows` is off)
     * to place in it, as prototype H places a row's arrows (kit/app.js
     * `title`): beside the head's link, never over a card. With it, the
     * arrows are not drawn over the row.
     */
    head?: Snippet<[Snippet | null]>;
  }

  const {
    items,
    renderItem,
    title,
    viewAllHref,
    viewAllLabel = m.carousel_view_all(),
    itemMinWidth = '280px',
    itemMaxWidth,
    gap = 'var(--space-4)',
    showArrows = true,
    scrollAmount = 'page',
    ariaLabel,
    firstItemHero = false,
    head,
    class: className,
    ...restProps
  }: Props = $props();

  let trackEl: HTMLDivElement | undefined = $state();
  let canScrollLeft = $state(false);
  let canScrollRight = $state(true);

  function updateArrowVisibility() {
    if (!trackEl) return;
    const { scrollLeft, scrollWidth, clientWidth } = trackEl;
    canScrollLeft = scrollLeft > 1;
    canScrollRight = scrollLeft + clientWidth < scrollWidth - 1;
  }

  function scrollByDirection(direction: 'left' | 'right') {
    if (!trackEl) return;
    const prefersReducedMotion =
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scrollDistance =
      scrollAmount === 'page'
        ? trackEl.clientWidth * 0.85
        : scrollAmount * parseInt(itemMinWidth, 10);

    trackEl.scrollBy({
      left: direction === 'left' ? -scrollDistance : scrollDistance,
      behavior: prefersReducedMotion ? 'instant' : 'smooth',
    });
  }

  function handleFocusIn(e: FocusEvent) {
    const target = e.target as HTMLElement;
    if (target && trackEl?.contains(target)) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  // Read once the track has been laid out: a ResizeObserver's first call
  // comes after the frame's layout, before its paint, so the read forces
  // nothing. Read in onMount, the scroll sizes forced the layout of the page
  // around every carousel as it was drawn: For you's four, 14 ms at 1x once
  // a node no longer restyled the whole page (Codex-4mxee.10.18 step 9).
  onMount(() => {
    if (!trackEl) return;
    const observer = new ResizeObserver(() => {
      observer.disconnect();
      updateArrowVisibility();
    });
    observer.observe(trackEl);
    return () => observer.disconnect();
  });
</script>

{#if items.length > 0}
  <div
    class="carousel {className ?? ''}"
    role="region"
    aria-roledescription="carousel"
    aria-label={ariaLabel ?? title ?? m.carousel_default_label()}
    {...restProps}
  >
    {#if head}
      {@render head(showArrows ? headArrows : null)}
    {:else if title}
      <div class="carousel__header">
        <h2 class="carousel__title">{title}</h2>
        {#if viewAllHref}
          <a href={viewAllHref} class="carousel__view-all">
            {viewAllLabel} &rarr;
          </a>
        {/if}
      </div>
    {/if}

    <div class="carousel__wrapper">
      <div
        class="carousel__track"
        class:carousel__track--first-hero={firstItemHero}
        bind:this={trackEl}
        onscroll={updateArrowVisibility}
        onfocusin={handleFocusIn}
        style:--carousel-item-min-width={itemMinWidth}
        style:--carousel-item-max-width={itemMaxWidth}
        style:--carousel-gap={gap}
      >
        {#each items as item, index (index)}
          <div class="carousel__item">
            {@render renderItem(item, index)}
          </div>
        {/each}
      </div>

      {#if showArrows && !head}
        <button
          class="carousel__arrow carousel__arrow--left"
          hidden={!canScrollLeft}
          onclick={() => scrollByDirection('left')}
          aria-label={m.carousel_scroll_left()}
        >
          <ChevronLeftIcon size={20} />
        </button>
        <button
          class="carousel__arrow carousel__arrow--right"
          hidden={!canScrollRight}
          onclick={() => scrollByDirection('right')}
          aria-label={m.carousel_scroll_right()}
        >
          <ChevronRightIcon size={20} />
        </button>
      {/if}
    </div>
  </div>
{/if}

<!-- The arrows a head places (H: dimmed at the row's end, still there; from
     lg up, where a row is not swiped). -->
{#snippet headArrows()}
  <span class="carousel__steps">
    <button
      type="button"
      class="carousel__step"
      aria-disabled={!canScrollLeft}
      onclick={() => canScrollLeft && scrollByDirection('left')}
      aria-label={m.carousel_scroll_left()}
    >
      <ChevronLeftIcon size={16} />
    </button>
    <button
      type="button"
      class="carousel__step"
      aria-disabled={!canScrollRight}
      onclick={() => canScrollRight && scrollByDirection('right')}
      aria-label={m.carousel_scroll_right()}
    >
      <ChevronRightIcon size={16} />
    </button>
  </span>
{/snippet}

<style>
  .carousel {
    display: flex;
    flex-direction: column;
    /* A row whose part spaced its own head keeps that spacing once the head
       moves inside (`head`). */
    gap: var(--carousel-head-gap, var(--space-4));
  }

  .carousel__header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .carousel__title {
    margin: 0;
    font-size: var(--text-2xl);
    font-weight: var(--font-bold);
    color: var(--color-text-primary);
  }

  .carousel__view-all {
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-link);
    text-decoration: none;
    white-space: nowrap;
    transition: color var(--duration-fast) var(--ease-default);
  }

  .carousel__view-all:hover {
    color: var(--color-link-hover);
  }

  .carousel__wrapper {
    position: relative;
  }

  .carousel__track {
    display: flex;
    gap: var(--carousel-gap, var(--space-4));
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    -webkit-overflow-scrolling: touch;
    scroll-behavior: smooth;
    scroll-padding-inline-start: var(--space-1);
    padding-block-end: var(--space-2);

    /* Thin scrollbar */
    scrollbar-width: thin;
    scrollbar-color: var(--color-border) transparent;
  }

  .carousel__track::-webkit-scrollbar {
    height: var(--space-1);
  }

  .carousel__track::-webkit-scrollbar-track {
    background: transparent;
  }

  .carousel__track::-webkit-scrollbar-thumb {
    background: var(--color-border);
    border-radius: var(--radius-full);
  }

  .carousel__item {
    /* DEFINITE width — not content-driven. `flex: 0 0 auto` sized each item to
       its max-content width, which leaks the thumbnail image's INTRINSIC
       resolution: a low-res cover produced a narrow card while a high-res one
       hit the cap, so cards in the same rail rendered at wildly different
       widths (204–400px). A fixed flex-basis pins every tile to one width so a
       row of 3:4 / 1:1 cards reads as a single rhythm. Viewport-capped (`82vw`)
       so a phone shows one card plus a peek of the next; the cap wins only
       below a ~488px viewport, leaving tablet/desktop at the intended size. */
    flex: 0 0 min(var(--carousel-item-min-width, 280px), 82vw);
    max-width: min(var(--carousel-item-max-width, 400px), 82vw);
    scroll-snap-align: start;
    /* Pass the stretched track height down to the card. The flex track
       stretches every item to the tallest card; without this the `.cc` inside
       keeps its natural height, so a shorter card (a title-in-cover article
       beside a taller video/audio tile) floats at the top of an over-tall slot
       with blank space beneath. Column-flex + the child rule below make the
       card fill its slot, so heights match and bottoms align. */
    display: flex;
    flex-direction: column;
  }

  /* The single card inside each item fills the (possibly stretched) slot. */
  .carousel__item > :global(*) {
    flex: 1 1 auto;
    min-height: 0;
  }

  /* Hero variant — first tile in the carousel is ~2× width. Used by the
     org landing feed's per-domain sections where each section leads with
     a larger "anchor" tile. The cap accounts for very wide min-widths
     which would otherwise produce a hero tile that dwarfs the viewport. */
  .carousel__track--first-hero > .carousel__item:first-child {
    min-width: min(
      calc(var(--carousel-item-min-width, 280px) * 2),
      40rem
    );
    max-width: 40rem;
  }

  /* Navigation arrows */
  .carousel__arrow {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--space-10);
    height: var(--space-10);
    border-radius: var(--radius-full);
    border: var(--border-width) var(--border-style) var(--color-border);
    background: color-mix(in srgb, var(--color-surface) 85%, transparent);
    color: var(--color-text);
    cursor: pointer;
    transition: var(--transition-colors), var(--transition-shadow);
    backdrop-filter: blur(4px);
  }

  .carousel__arrow:hover {
    background: var(--color-surface);
    box-shadow: var(--shadow-md);
  }

  .carousel__arrow:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .carousel__arrow--left {
    left: var(--space-2);
  }

  .carousel__arrow--right {
    right: var(--space-2);
  }

  .carousel__arrow[hidden] {
    display: none;
  }

  /* The head's arrows (prototype H, kit/app.css .ap-arrows). */
  .carousel__steps {
    display: none;
    gap: var(--space-1);
  }

  @media (--breakpoint-lg) {
    .carousel__steps {
      display: inline-flex;
    }
  }

  .carousel__step {
    display: grid;
    place-items: center;
    inline-size: var(--space-8);
    block-size: var(--space-8);
    padding: 0;
    border-radius: var(--radius-full);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    background: var(--color-surface);
    color: var(--color-text);
    cursor: pointer;
    transition: var(--transition-colors);
  }

  .carousel__step:hover:not([aria-disabled='true']) {
    background: var(--color-surface-secondary);
  }

  .carousel__step[aria-disabled='true'] {
    opacity: var(--opacity-40);
    cursor: default;
  }

  .carousel__step:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* Hide arrows on touch devices where swipe is natural */
  @media (hover: none) {
    .carousel__arrow {
      display: none;
    }
  }
</style>
