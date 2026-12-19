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
  (step 5, idea 4; `world-move.ts`): it is drawn once the screen being
  left has been pictured, inside the move, and its styles below time the move.
-->
<script lang="ts" module>
  import { flushSync, settled } from 'svelte';
  import { listenForPresses, startWorldMove } from '$lib/motion/world-move';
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
  import type { Held } from '$lib/piece/piece-hold.svelte';
  import InsideHeld from '../portal-inside/InsideHeld.svelte';
  import SalesHeld from '../portal-page/SalesHeld.svelte';
  import PieceHeld from './PieceHeld.svelte';

  const { held }: { held: Held } = $props();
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

<style>
  /* THE WORLD MOVE (step 5, idea 4; its mock, build/motion-e10o/idea-4), only
     while one runs (`html[data-world-move]`, set by world-move.ts). The
     motion tokens time every part; under Reduce Motion none is started. All
     opacity and translate, which the compositor runs, but the world's box,
     whose size the browser lays out each frame (its few boxes, not the page). */
  :global {
    /* The frame is part of the picture: the place and the sidebar not apart. */
    html[data-world-move] .org-main,
    html[data-world-move] .sidebar-rail {
      view-transition-name: none;
    }

    /* The card's box opens into the world on the travel spring (TM1's grow):
       each face at its own size, anchored at the box's corner, so the card's
       words never balloon and the world is revealed as the box opens. */
    html[data-world-move]::view-transition-group(portal-world) {
      animation-duration: var(--duration-travel);
      animation-timing-function: var(--ease-travel);
    }
    html[data-world-move]::view-transition-image-pair(portal-world) {
      overflow: clip;
    }
    html[data-world-move]::view-transition-old(portal-world),
    html[data-world-move]::view-transition-new(portal-world) {
      inline-size: 100%;
      block-size: 100%;
      object-fit: none;
      object-position: left top;
      animation-duration: var(--duration-travel);
      animation-timing-function: var(--ease-travel);
    }
    html[data-world-move='in']::view-transition-old(portal-world) {
      animation-name: world-card-out;
    }
    html[data-world-move='in']::view-transition-new(portal-world) {
      animation-name: world-in;
    }
    html[data-world-move='out']::view-transition-old(portal-world) {
      animation-name: world-out;
    }
    html[data-world-move='out']::view-transition-new(portal-world) {
      animation-name: world-card-in;
    }

    /* The page round it: in, the page you leave lies over the world's ground
       and fades off it (no white between them); out, the ground stays until
       For you has come back up over it. */
    html[data-world-move]::view-transition-old(root),
    html[data-world-move]::view-transition-new(root) {
      animation-duration: var(--duration-quick);
      animation-timing-function: var(--ease-quick);
      mix-blend-mode: normal;
    }
    html[data-world-move='in']::view-transition-old(root) {
      animation-name: world-fade;
      z-index: 1;
    }
    html[data-world-move='in']::view-transition-new(root),
    html[data-world-move='out']::view-transition-old(root) {
      animation-name: none;
    }
    html[data-world-move='out']::view-transition-new(root) {
      animation: world-page-back var(--duration-travel) var(--ease-travel) both;
    }

    /* What floats over the card (the bar, the dock) goes with the page. */
    html[data-world-move]::view-transition-group(world-frame) {
      animation: none;
    }
    html[data-world-move]::view-transition-old(world-frame) {
      animation: world-fade var(--duration-quick) var(--ease-quick) both;
    }

    /* The words: rising once the world is most of the way (TM1's words follow
       the picture; H's inside, ins-rise), and going first on the way out. */
    html[data-world-move]::view-transition-group(world-top),
    html[data-world-move]::view-transition-group(world-words),
    html[data-world-move]::view-transition-group(world-more) {
      animation: none;
    }
    html[data-world-move='in']::view-transition-new(world-top),
    html[data-world-move='in']::view-transition-new(world-words),
    html[data-world-move='in']::view-transition-new(world-more) {
      animation: world-words-follow var(--duration-travel) var(--ease-travel) both;
    }
    html[data-world-move='out']::view-transition-old(world-top),
    html[data-world-move='out']::view-transition-old(world-words),
    html[data-world-move='out']::view-transition-old(world-more) {
      animation: world-words-go var(--duration-travel) var(--ease-travel) both;
    }
  }

  @keyframes -global-world-card-out {
    0% { opacity: 1; }
    45%, 100% { opacity: 0; }
  }
  @keyframes -global-world-in {
    0% { opacity: 0; }
    45%, 100% { opacity: 1; }
  }
  @keyframes -global-world-out {
    0%, 55% { opacity: 1; }
    100% { opacity: 0; }
  }
  @keyframes -global-world-card-in {
    0%, 55% { opacity: 0; }
    100% { opacity: 1; }
  }
  @keyframes -global-world-fade {
    to { opacity: 0; }
  }
  @keyframes -global-world-page-back {
    0%, 30% { opacity: 0; }
    100% { opacity: 1; }
  }
  @keyframes -global-world-words-follow {
    0%, 40% { opacity: 0; translate: 0 var(--space-2); }
    90%, 100% { opacity: 1; translate: 0 0; }
  }
  @keyframes -global-world-words-go {
    0% { opacity: 1; translate: 0 0; }
    35%, 100% { opacity: 0; translate: 0 var(--space-2); }
  }
</style>
