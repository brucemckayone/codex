<!--
  @component HeldPage

  The held page (Codex-4mxee.10.18; `piece-hold.svelte.ts`): the first frame
  of the page a press opens, drawn while the router reads it. Read later by
  PieceHoldHost (no place carries it on its first visit), with what decides
  a hold (`holdOf`), so a press is held only once both are in.

  Each kind's own page (a piece's, an inside's, a sales page's, For you's)
  is read apart, and only where a place can open it (step 7, `wantOn`):
  the kinds the place links to once it is drawn, and those of links drawn
  after (a part streamed in), and a link's own when a pointer or the
  keyboard comes to it. For you's is For you itself, with
  all its parts and its view of the org's sets. A press before its kind is
  in is not held (a plain move), and reads it.

  Into or out of a portal's world, the held page is what the move opens into
  (step 5, idea 4; `world-move.ts`, timed by `world-move.css`): it is drawn
  once the screen being left has been pictured, inside the move.
-->
<script lang="ts" module>
  // What it reads and holds is its own module (`held-page.svelte.ts`).
  export { holdOf, wantFor, wantOn } from './held-page.svelte';
</script>

<script lang="ts">
  import { onNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { moveLeft } from '$lib/motion/world-move';
  import type { Held } from '$lib/piece/piece-hold.svelte';
  import { heldPage } from './held-page.svelte';
  const { held }: { held: Held } = $props();

  // A move into or out of a portal's world draws this: the page is drawn
  // under it once the move is over, so the hold lets go of it then.
  // And the page opens at the top (owner 2026-12-19: "we should just start at
  // the top if its a new page"). SvelteKit scrolls there only once the page
  // has settled, a frame or more after drawing it, by when the browser has
  // clamped the old scroll to the shorter page: it was drawn part way down,
  // then put at the top. Scrolled as the router's page is drawn (the effect
  // runs in that flush, before the frame is painted), it is first drawn at
  // the top, and the page being left never moves while the held page opens
  // over it. Back and Forward are SvelteKit's to restore.
  let opens = false;
  onNavigate(async ({ type }) => {
    await moveLeft();
    opens = type !== 'popstate';
  });
  $effect.pre(() => {
    void page.url;
    if (!opens) return;
    opens = false;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  });
</script>

<!-- A hold is made only once its kind's page is in (`holdOf`). -->
{#if !heldPage.waiting}
  {#if held.page === 'inside'}
    {@const View = heldPage.views.inside?.default}
    {#if View}<View {held} />{/if}
  {:else if held.page === 'sales'}
    {@const View = heldPage.views.sales?.default}
    {#if View}<View />{/if}
  {:else if held.page === 'for-you'}
    {@const View = heldPage.views['for-you']?.ForYouHeld}
    {#if View}<View {held} />{/if}
  {:else}
    {@const View = heldPage.views.piece?.default}
    {#if View}<View {held} />{/if}
  {/if}
{/if}
