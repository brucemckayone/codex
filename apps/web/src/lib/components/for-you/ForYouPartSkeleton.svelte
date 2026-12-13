<!--
  @component ForYouPartSkeleton

  A streamed part's box while it reads (Codex-4mxee.5): a heading's bar and a
  row of card-shaped blocks, so the page keeps its shape as the part arrives.
  The shimmer is the shared Skeleton's, on design tokens. Hidden from readers;
  the part announces nothing until it has something to say.
-->
<script lang="ts">
  import { Skeleton } from '$lib/components/ui/Skeleton';

  interface Props {
    /** How many card blocks the row holds. */
    cards?: number;
    /** The blocks' shape: a row card (picture beside words) or a tile. */
    shape?: 'row' | 'tile';
  }

  const { cards = 3, shape = 'row' }: Props = $props();
</script>

<div class="fy-skel" aria-hidden="true" data-shape={shape}>
  <Skeleton width="40%" height="var(--space-6)" />
  <div class="fy-skel__row">
    {#each { length: cards }, i (i)}
      <Skeleton class="fy-skel__card" width="100%" height="100%" />
    {/each}
  </div>
</div>

<style>
  .fy-skel {
    display: grid;
    gap: var(--space-4);
  }

  .fy-skel__row {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(calc(var(--space-48) + var(--space-16)), 1fr);
    gap: var(--space-4);
    overflow: hidden;
  }

  .fy-skel[data-shape='row'] .fy-skel__row {
    block-size: var(--space-24);
  }

  .fy-skel[data-shape='tile'] .fy-skel__row {
    block-size: var(--space-48);
  }

  .fy-skel :global(.fy-skel__card) {
    border-radius: var(--radius-lg);
  }
</style>
