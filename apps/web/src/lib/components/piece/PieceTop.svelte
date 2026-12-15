<!--
  @component PieceTop

  The top of a piece's page (Codex-4mxee.9.1, 9.2; prototype H, kit/piece.css
  `.pc-top`). A desktop: Back, saying where ("Back to For you"). A phone (the
  owner's third notes: "it should be image right at the top"): it lies over
  the picture, one glass chevron doing what a pull down does (to the peek, or
  away). The page under the frame's bars is covered, so this is its way back.
-->
<script lang="ts">
  import { ChevronDownIcon, ChevronLeftIcon } from '$lib/components/ui/Icon';
  import { getPeekControls } from '$lib/piece/peek-state.svelte';
  import * as m from '$paraglide/messages';

  interface Props {
    /** Where Back goes, in words ("Back to For you"). */
    label: string;
    onback: () => void;
    /** A phone's chevron, when it does something else (a peek pulled up: back to the peek). */
    chevron?: { label: string; onpress: () => void };
  }

  const { label, onback, chevron }: Props = $props();

  // Inside a phone's peek pulled up, the chevron brings it back to the peek (H).
  const peek = getPeekControls();
  const down = $derived(
    chevron ?? (peek ? { label: m.piece_peek_down(), onpress: () => peek.toPeek() } : undefined)
  );
</script>

<div class="piece-top">
  <button type="button" class="piece-top__back" data-pc="back" onclick={onback}>
    <ChevronLeftIcon /><span>{label}</span>
  </button>
  <button
    type="button"
    class="piece-top__chevron"
    data-pc="collapse"
    aria-label={down?.label ?? label}
    onclick={() => (down ? down.onpress() : onback())}
  >
    <ChevronDownIcon />
  </button>
</div>

<style>
  .piece-top {
    position: sticky;
    inset-block-start: 0;
    z-index: 3;
    display: flex;
    align-items: center;
    block-size: calc(var(--space-12) + var(--space-2));
    padding-inline: var(--space-2);
    background: color-mix(in oklab, var(--color-background) 97%, transparent);
    backdrop-filter: blur(var(--blur-md));
    -webkit-backdrop-filter: blur(var(--blur-md));
  }

  .piece-top__back {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
    min-block-size: var(--space-11);
    padding: 0 var(--space-3);
    border: 0;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text);
    font: inherit;
    font-weight: var(--font-semibold);
    cursor: pointer;
  }

  .piece-top__back :global(svg),
  .piece-top__chevron :global(svg) {
    inline-size: var(--space-5);
    block-size: var(--space-5);
  }

  .piece-top__back:hover {
    background: var(--color-surface-secondary);
  }

  .piece-top__chevron {
    display: none;
  }

  /* A phone: over the picture, one glass chevron (light ink over a picture
     in either theme, as the player's glass). */
  @media (max-width: 63.9375rem) {
    .piece-top {
      margin-block-end: calc(-1 * (var(--space-12) + var(--space-2)));
      background: transparent;
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
      pointer-events: none;
    }

    .piece-top__back {
      display: none;
    }

    .piece-top__chevron {
      display: grid;
      place-items: center;
      inline-size: var(--space-11);
      block-size: var(--space-11);
      padding: 0;
      border: var(--border-width) var(--border-style) color-mix(in oklab, white 24%, transparent);
      border-radius: var(--radius-full);
      background: color-mix(in oklab, black 36%, transparent);
      backdrop-filter: blur(var(--blur-lg)) saturate(1.6);
      -webkit-backdrop-filter: blur(var(--blur-lg)) saturate(1.6);
      color: white;
      cursor: pointer;
      pointer-events: auto;
    }
  }

  :is(.piece-top__back, .piece-top__chevron):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
