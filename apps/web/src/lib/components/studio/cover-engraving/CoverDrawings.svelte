<!--
  @component CoverDrawings

  A portal's cover as its pages draw it: the red engraving for light pages and
  the one for dark, under the cover in the builder's Media panel. Only for a
  space that may choose the Drawn look (`mayChooseLook`), and only once there is
  a cover; the panel asks both.

  Uploading a cover draws it (the panel calls `coverDrawings.draw`). This shows
  how far that is, what came of it, and a button where the creator has to ask:
  a cover from before there were drawings, or one that could not be drawn. The
  photograph is never at risk, and every failure says so.

  @prop {string} pageId - the portal whose cover this is
-->
<script lang="ts">
  import { COVER_ENGRAVING_SIZE } from '@codex/validation/pure';
  import { Button } from '$lib/components/ui';
  import { sellMedia } from '$lib/page-builder/sell-media-store.svelte';
  import { INKS, isDrawn } from '$lib/portals/engraving/inks';
  import * as m from '$paraglide/messages';
  import { coverDrawings } from './cover-drawings.svelte';
  import { failureWords } from './failure-words';

  interface Props {
    pageId: string;
  }

  const { pageId }: Props = $props();

  const [WIDTH, HEIGHT] = COVER_ENGRAVING_SIZE;
  const GROUNDS = [
    {
      ground: 'paper',
      label: m.studio_builder_media_cover_drawings_light,
      alt: m.studio_builder_media_cover_drawings_light_alt,
    },
    {
      ground: 'dark',
      label: m.studio_builder_media_cover_drawings_dark,
      alt: m.studio_builder_media_cover_drawings_dark_alt,
    },
  ] as const;

  const step = $derived(coverDrawings.step(pageId));
  const failure = $derived(step ? null : coverDrawings.failure(pageId));
  const drawings = $derived(sellMedia.coverEngraving);
  const drawn = $derived(isDrawn(drawings));

  /** Whether it was drawn while this panel was open: it draws itself in. */
  let fresh = $state(false);
  $effect(() => {
    if (step) fresh = true;
  });

  let says = $state<HTMLElement | null>(null);

  const status = $derived.by(() => {
    if (step === 'waiting') return m.studio_builder_media_cover_drawings_waiting();
    if (step === 'drawing') return m.studio_builder_media_cover_drawings_drawing();
    if (step === 'keeping') return m.studio_builder_media_cover_drawings_keeping();
    if (failure) return '';
    if (drawn) return fresh ? m.studio_builder_media_cover_drawings_ready() : '';
    return drawings
      ? m.studio_builder_media_cover_drawings_old()
      : m.studio_builder_media_cover_drawings_none();
  });

  function draw(): void {
    // The button goes while it is drawn, so the words that say so take focus.
    says?.focus();
    const asked = pageId;
    void coverDrawings.draw(asked).then((outcome) => {
      if (outcome.ok) sellMedia.applyCoverEngraving(asked, outcome.coverEngraving);
    });
  }
</script>

<div class="drawings">
  <h4 class="drawings__name">{m.studio_builder_media_cover_drawings()}</h4>
  <p class="drawings__hint">{m.studio_builder_media_cover_drawings_hint()}</p>

  {#if drawings || step}
    <div class="drawings__pair" aria-busy={step !== null}>
      {#each GROUNDS as { ground, label, alt } (ground)}
        <figure class="drawings__one">
          <div
            class="drawings__ground"
            data-waiting={step !== null}
            style:background-color="rgb({INKS[ground].bare.join(' ')})"
          >
            {#if drawings && !step}
              <img
                class="drawings__img"
                data-fresh={fresh}
                src={drawings[ground]}
                width={WIDTH}
                height={HEIGHT}
                alt={alt()}
              />
            {/if}
          </div>
          <figcaption class="drawings__hint">{label()}</figcaption>
        </figure>
      {/each}
    </div>
  {/if}

  <!-- Always there, so a screen reader hears each change of it. -->
  <p class="drawings__status" role="status" tabindex="-1" bind:this={says}>{status}</p>

  {#if failure}
    <p class="drawings__failed" role="alert">{failureWords(failure)}</p>
  {/if}
  {#if !step && !drawn}
    <div>
      <Button variant="secondary" size="sm" onclick={draw}>
        {#if failure}
          {m.studio_builder_media_cover_drawings_retry()}
        {:else if drawings}
          {m.studio_builder_media_cover_drawings_redraw()}
        {:else}
          {m.studio_builder_media_cover_drawings_draw()}
        {/if}
      </Button>
    </div>
  {/if}
</div>

<style>
  .drawings {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  /* Not `__title`: the brand's heading colour is given to those. */
  .drawings__name {
    margin: 0;
    font-family: var(--font-sans);
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    color: var(--color-text-secondary);
  }

  .drawings__hint,
  .drawings__status {
    margin: 0;
    font-size: var(--text-xs);
    line-height: var(--leading-snug);
    color: var(--color-text-secondary);
  }

  .drawings__status:empty {
    /* Out of the column's gaps, and still there to be spoken. */
    position: absolute;
  }

  .drawings__status:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }

  .drawings__pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .drawings__one {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
  }

  .drawings__ground {
    aspect-ratio: 3 / 2;
    overflow: hidden;
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
  }

  .drawings__ground[data-waiting='true'] {
    animation: drawings-wait var(--duration-slowest) var(--ease-in-out) infinite
      alternate;
  }

  .drawings__img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .drawings__img[data-fresh='true'] {
    animation: drawings-in var(--duration-slowest) var(--ease-out) both;
  }

  .drawings__failed {
    margin: 0;
    padding: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-status-warning-border);
    border-radius: var(--radius-md);
    background-color: var(--color-status-warning-surface);
    font-size: var(--text-xs);
    line-height: var(--leading-normal);
    color: var(--color-status-warning-text);
  }

  @keyframes drawings-wait {
    to {
      opacity: 0.6;
    }
  }

  @keyframes drawings-in {
    from {
      clip-path: inset(0 100% 0 0);
    }
    to {
      clip-path: inset(0);
    }
  }
</style>
