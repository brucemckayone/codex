<!--
  @component HeldPage

  The held page (Codex-4mxee.10.18; `piece-hold.svelte.ts`): the first frame
  of the page a press opens, drawn while the router reads it. Read later by
  PieceHoldHost (no place carries it on its first visit), with what decides
  a hold (`holdOf`), so a press is held only once both are in.

  For you's held page is For you itself, with all its parts: it is read in
  turn, once this is, so the script every place shares names none of them.
  Until it is in, a press on For you is not held (today's move).

  Into or out of a portal's world, the held page is what the move opens into
  (step 5, idea 4; `world-move.ts`, timed by `world-move.css`): it is drawn
  once the screen being left has been pictured, inside the move.
-->
<script lang="ts" module>
  import { flushSync, settled } from 'svelte';
  import { listenForPresses, moveLeft, startWorldMove } from '$lib/motion/world-move';
  import { holdOf as holdFrom } from '$lib/piece/hold-of';

  let ForYouHeld = $state.raw<
    (typeof import('../for-you/ForYouHeld.svelte'))['default'] | null
  >(null);
  import('../for-you/ForYouHeld.svelte').then(
    (m) => {
      ForYouHeld = m.default;
    },
    // Not read: For you is not held.
    () => {}
  );

  /** Hidden while a move pictures the screen it leaves. */
  let waiting = $state(false);
  const gate = {
    hide: () => {
      waiting = true;
    },
    show: () => {
      waiting = false;
      flushSync();
      // what it draws a moment after (For you's parts, from what it holds)
      return settled();
    },
  };
  listenForPresses(flushSync);

  export const holdOf: typeof holdFrom = (link, here, press, on) => {
    const held = holdFrom(link, here, press, ForYouHeld ? on : { ...on, frame: null });
    if (held) startWorldMove(held, link, gate);
    return held;
  };
</script>

<script lang="ts">
  import { onNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import type { Held } from '$lib/piece/piece-hold.svelte';
  import InsideHeld from '../portal-inside/InsideHeld.svelte';
  import SalesHeld from '../portal-page/SalesHeld.svelte';
  import PieceHeld from './PieceHeld.svelte';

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

{#if !waiting}
  {#if held.page === 'inside'}
    <InsideHeld {held} />
  {:else if held.page === 'sales'}
    <SalesHeld />
  {:else if held.page === 'for-you'}
    {#if ForYouHeld}
      <ForYouHeld {held} />
    {/if}
  {:else}
    <PieceHeld {held} />
  {/if}
{/if}
