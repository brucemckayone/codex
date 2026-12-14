<!--
  @component ForYouPickCard

  One of Picked's cards on For you (Org Home epic 5, Codex-4mxee.5.3;
  prototype H, kit/rows.js `pickCard` and kit/rows.css `.rw-pick`, decided
  2026-11-30). A portal and a piece are drawn by the SAME card, so the row is
  one size whatever the org picked (the owner, 2026-11-25: mixed sizes in a
  row "looks sooooo bad").

  The picture fills the card, one height for the row; its words sit over it
  on a scrim from the brand's own deep colour: a kicker (New, then what kind
  of thing it is and how long), its title, what it takes, and its verb. The
  whole card is one link: one tab stop, one focus ring, and a real address
  with JS off.

  `layout="row"` (a single pick, which takes the row): its picture beside its
  words, at the card's own height.
-->
<script lang="ts">
  import { ArrowRightIcon } from '$lib/components/ui/Icon';
  import LockIcon from '$lib/components/ui/Icon/LockIcon.svelte';
  import type { PickWords } from '$lib/for-you/takes';
  import {
    coverCropSizes,
    getThumbnailDimensions,
    getThumbnailSrcset,
  } from '$lib/utils/image';

  interface Props {
    href: string;
    title: string;
    image: string | null;
    /** "New · Video · 12:04": the parts already in words. */
    kicker: string;
    /**
     * Its line for this person ("Members", "Included with membership", "A
     * single purchase") and, still to buy, its button ("Buy for £12.00"): it
     * comes with the person's access, after the card; its line keeps its
     * place meanwhile, and the button says the verb.
     */
    words?: Promise<PickWords | null> | null;
    /** Its verb: Watch, Listen, Read, Look inside. */
    cta: string;
    /** How wide the card is drawn, for the picture's `sizes`. */
    sizes: string;
    layout?: 'tile' | 'row';
  }

  const {
    href,
    title,
    image,
    kicker,
    words = null,
    cta,
    sizes,
    layout = 'tile',
  }: Props = $props();

  const srcset = $derived(image ? getThumbnailSrcset(image) : '');
  const size = $derived(getThumbnailDimensions(image));
</script>

<a class="fy-pick" {href} data-layout={layout}>
  <span class="fy-pick__pic">
    {#if image}
      <img
        src={image}
        srcset={srcset || undefined}
        sizes={srcset ? coverCropSizes(sizes, 16 / 9, image) : undefined}
        width={size?.width}
        height={size?.height}
        alt=""
        loading="lazy"
        decoding="async"
      />
    {/if}
  </span>
  <span class="fy-pick__words">
    {#if kicker}
      <span class="fy-pick__kicker">{kicker}</span>
    {/if}
    <span class="fy-pick__title">{title}</span>
    <span class="fy-pick__takes">
      {#await words then said}{#if said?.locked}<LockIcon size={12} />{/if}{said?.line ?? ''}{/await}
    </span>
    <span class="fy-pick__cta">
      {#await words}{cta}{:then said}{said?.cta ?? cta}{:catch}{cta}{/await}<ArrowRightIcon />
    </span>
  </span>
</a>

<style>
  .fy-pick {
    /* The brand's own deep colours (prototype H, kit/kit.css --hp-*): the
       ground under a picture, its scrim, and the ink over it. */
    --_deep: oklch(from var(--color-brand-primary) 0.24 calc(c * 0.6) h);
    --_scrim: oklch(from var(--color-brand-primary) 0.17 calc(c * 0.45) h);
    --_ink: oklch(from var(--color-brand-primary) 0.97 0.012 h);

    position: relative;
    isolation: isolate;
    display: grid;
    align-content: end;
    block-size: 15rem;
    min-inline-size: 0;
    overflow: clip;
    border-radius: var(--radius-lg);
    background: var(--_deep);
    color: var(--_ink);
    text-decoration: none;
  }

  @media (--breakpoint-md) {
    .fy-pick {
      block-size: 16rem;
    }
  }

  @media (--breakpoint-xl) {
    .fy-pick {
      block-size: 18rem;
    }
  }

  /* The scrim: deep at the foot, gone by the top fifth. */
  .fy-pick::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background: linear-gradient(
      to top,
      color-mix(in oklab, var(--_scrim) 94%, transparent),
      color-mix(in oklab, var(--_scrim) 58%, transparent) 52%,
      transparent 84%
    );
  }

  .fy-pick:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  .fy-pick__pic {
    position: absolute;
    inset: 0;
    z-index: -2;
    display: block;
  }

  .fy-pick__pic img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  @media (prefers-reduced-motion: no-preference) {
    .fy-pick__pic img {
      transition: transform var(--duration-normal) var(--ease-default);
    }
  }

  @media (hover: hover) {
    .fy-pick:hover .fy-pick__pic img {
      transform: scale(var(--card-hover-scale, 1.02));
    }

    .fy-pick:hover .fy-pick__title {
      text-decoration: underline;
      text-underline-offset: var(--space-0-5);
    }
  }

  .fy-pick__words {
    position: relative;
    display: grid;
    justify-items: start;
    gap: var(--space-1);
    padding: var(--space-4);
    min-inline-size: 0;
  }

  /* A veil of the same scrim under the words alone, its top fading, so a
     bright photograph never reaches them (H's round B2). */
  .fy-pick__words::before {
    content: '';
    position: absolute;
    inset: calc(-1 * var(--space-5)) 0 0;
    z-index: -1;
    pointer-events: none;
    background: linear-gradient(
      to top,
      color-mix(in oklab, var(--_scrim) 72%, transparent) calc(100% - var(--space-5)),
      transparent
    );
  }

  .fy-pick__words > * {
    max-inline-size: 34rem;
  }

  .fy-pick__kicker {
    font-size: var(--text-sm);
    text-transform: var(--text-transform-label, none);
  }

  .fy-pick__title {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    /* Over a picture the title takes the scrim's ink, not the brand's
       heading colour (org-brand.css colours every `__title`). */
    color: inherit;
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    font-weight: var(--heading-weight, var(--font-semibold));
    line-height: var(--leading-tight);
    text-wrap: balance;
    overflow-wrap: anywhere;
  }

  .fy-pick__takes {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-block-size: calc(var(--text-sm) * var(--leading-normal));
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    line-height: var(--leading-normal);
  }

  /* The verb: the card's one glint, as the cards' CTA (not a second link). */
  .fy-pick__cta {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
    margin-block-start: var(--space-1-5);
    padding: var(--space-1) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-interactive);
    color: var(--color-on-interactive);
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
  }

  .fy-pick__cta :global(svg) {
    flex: none;
    inline-size: 1em;
    block-size: 1em;
  }

  /* One pick takes the row: its picture beside its words, on the page's
     quiet surface. */
  @media (--breakpoint-md) {
    .fy-pick[data-layout='row'] {
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      align-content: stretch;
      background: var(--color-surface-secondary);
      color: var(--color-text);
    }

    .fy-pick[data-layout='row']::before,
    .fy-pick[data-layout='row'] .fy-pick__words::before {
      display: none;
    }

    .fy-pick[data-layout='row'] .fy-pick__pic {
      position: relative;
      z-index: auto;
    }

    .fy-pick[data-layout='row'] .fy-pick__pic img {
      position: absolute;
      inset: 0;
    }

    .fy-pick[data-layout='row'] .fy-pick__words {
      align-self: center;
      padding: var(--space-6);
    }

    .fy-pick[data-layout='row'] .fy-pick__kicker,
    .fy-pick[data-layout='row'] .fy-pick__takes {
      color: var(--color-text-secondary);
    }

    .fy-pick[data-layout='row'] .fy-pick__title {
      color: var(--color-heading);
      font-size: var(--text-2xl);
    }
  }
</style>
