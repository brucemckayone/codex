<!--
  @component ForYouHeld

  For you at the press (Codex-4mxee.10.18 step 4; motion-gaps "Pre-states":
  everything For you draws is the browser's copy). While the router reads
  the org's address (its load reads only the org), For you is drawn here,
  by the page's own component, from the view the press read from the copy
  (`forYouOf`, as the page does), in the place's box as it lies with the page
  at its top. The old place under it is hidden (`data-held-over`), so the
  place's ground is the page's own and nothing shows through.

  The page lands under it hidden too; once the router has settled (the page
  scrolled to its top), the hold lets go and, in the same frame, the page
  shows where this was. It takes no input and no part in the frame (`held`).
-->
<script lang="ts">
  import type { ForYouHeld } from '$lib/piece/piece-hold.svelte';
  import ForYou from './ForYou.svelte';

  const { held }: { held: ForYouHeld } = $props();

  // The place's content hidden while this is drawn over it, the old place's
  // and then the landed page's; shown again in the frame this goes.
  $effect(() => {
    const place = document.getElementById('main-content');
    if (!place) return;
    place.dataset.heldOver = '';
    return () => {
      delete place.dataset.heldOver;
    };
  });
</script>

<div
  class="fy-held"
  inert
  aria-hidden="true"
  style:top="{held.box.top}px"
  style:left="{held.box.left}px"
  style:width="{held.box.width}px"
>
  <ForYou held data={held.view.data} org={held.org} user={held.user} />
</div>

<style>
  /* Over the place, under the frame (the bar, the dock): the place is its
     own layer (z-index 1), and this comes after it. */
  .fy-held {
    position: fixed;
    bottom: 0;
    z-index: 1;
    overflow: clip;
    pointer-events: none;
  }

  :global(#main-content[data-held-over]) > :global(*) {
    visibility: hidden;
  }

  /* Held over a page that covers the window (a portal's inside or sales
     page, a piece: `.org-main--cover`, lifted over the frame), the place
     is let down to its own layer again while this is drawn, so this lies
     over it as over any place (step 5: the world closes into For you's card
     here; before, For you held from such a page was the place's bare
     ground until it landed). */
  :global(#main-content[data-held-over]) {
    z-index: 1;
  }
</style>
