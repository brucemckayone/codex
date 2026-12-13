<!--
  @component ForYouPickCard

  One of Picked's cards on For you (Org Home epic 5, Codex-4mxee.5.3;
  prototype H, kit/rows.js `pickCard`, decided 2026-11-30). A portal and a
  piece are drawn by the SAME card, so the row is one size whatever the org
  picked (the owner, 2026-11-25: mixed sizes in a row "looks sooooo bad").

  Its picture, a kicker (New, then what kind of thing it is and how long),
  its title, and what it takes. The whole card is one link: one tab stop, one
  focus ring, and a real address with JS off.

  `layout="row"` (a single pick, which takes the row): its picture beside its
  words, at the card's own height.
-->
<script lang="ts">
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
     * What it takes, when it is not open to you ("Members", "£12.00"): it
     * comes with the person's access, after the card; its line keeps its
     * place meanwhile.
     */
    takes?: Promise<string | null> | null;
    /** How wide the card is drawn, for the picture's `sizes`. */
    sizes: string;
    layout?: 'tile' | 'row';
  }

  const {
    href,
    title,
    image,
    kicker,
    takes = null,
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
      {#await takes then words}{words ?? ''}{/await}
    </span>
  </span>
</a>

<style>
  .fy-pick {
    display: grid;
    grid-template-rows: auto 1fr;
    block-size: 100%;
    min-inline-size: 0;
    border-radius: var(--radius-lg);
    color: var(--color-text);
    text-decoration: none;
  }

  .fy-pick:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  .fy-pick__pic {
    display: block;
    aspect-ratio: 16 / 9;
    overflow: clip;
    border-radius: var(--radius-lg);
    /* No picture: the brand's colour, quietly, so the card keeps its shape. */
    background: color-mix(
      in oklab,
      var(--color-brand-primary) calc(var(--opacity-20) * 100%),
      var(--color-surface-secondary)
    );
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
    display: grid;
    align-content: start;
    gap: var(--space-1);
    padding-block-start: var(--space-3);
    min-inline-size: 0;
  }

  .fy-pick__kicker {
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-secondary);
  }

  .fy-pick__title {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    line-height: var(--leading-snug);
    color: var(--color-heading);
    overflow-wrap: anywhere;
  }

  .fy-pick__takes {
    min-block-size: calc(var(--text-sm) * var(--leading-normal));
    font-size: var(--text-sm);
    line-height: var(--leading-normal);
    color: var(--color-text-secondary);
  }

  /* One pick takes the row: its picture beside its words. */
  .fy-pick[data-layout='row'] {
    grid-template-rows: none;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: var(--space-6);
    align-items: center;
  }

  .fy-pick[data-layout='row'] .fy-pick__words {
    padding-block-start: 0;
  }

  @media (--below-md) {
    .fy-pick[data-layout='row'] {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }

    .fy-pick[data-layout='row'] .fy-pick__words {
      padding-block-start: var(--space-3);
    }
  }
</style>
