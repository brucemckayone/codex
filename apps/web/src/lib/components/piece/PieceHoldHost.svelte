<!--
  @component PieceHoldHost

  On a desktop a card opens into its page (Codex-4mxee.10.18 step 2;
  prototype H, round M1 section 2): a plain press on a card's link to a film
  or an article is held here, at the press, and the page grows out of the
  card with the card's picture and title in it (`PieceHeld`) while the
  router reads the piece's page as before. The hold is let go once the page
  is drawn under it, or when the press goes elsewhere. A phone's press is
  the peek's (`PiecePeekHost`); a new tab, a recording and anything else are
  left alone.

  A quick read never cuts the grow short: the page waits for the rest of the
  travel spring before it is drawn (`growLeft`), none under Reduce Motion.
-->
<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { afterNavigate, onNavigate } from '$app/navigation';
  import { navigating, page } from '$app/state';
  import { growLeft, holdOf, isHeldMove, pieceHold } from '$lib/piece/piece-hold.svelte';
  import { backWord } from '$lib/piece/piece-page';
  import PieceHeld from './PieceHeld.svelte';

  // A desktop only: a phone's card opens a peek (PiecePeekHost).
  const wide = new MediaQuery('(min-width: 64rem)');
  const reduced = new MediaQuery('(prefers-reduced-motion: reduce)');

  // Whether the router has begun the held move (`navigating` names it).
  let begun = false;

  // In the capture phase, before the router's click: the hold is drawn in
  // the frame the router paints before it starts the move.
  function onPress(e: MouseEvent) {
    if (e.defaultPrevented || !wide.current) return;
    const link = e.target instanceof Element ? e.target.closest('a.sc__link') : null;
    if (!link) return;
    const held = holdOf(link, page.url, e, document.getElementById('main-content'), performance.now());
    pieceHold.current = held;
    begun = false;
    if (!held) return;
    // The router starts a move one painted frame after the press. If none
    // has begun by then, the press went elsewhere: let go.
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (pieceHold.current === held && !begun) pieceHold.current = null;
      })
    );
  }

  $effect(() => {
    document.addEventListener('click', onPress, true);
    return () => document.removeEventListener('click', onPress, true);
  });

  // The move ends, or goes elsewhere (a redirect, another press): let go.
  $effect(() => {
    const to = navigating.to;
    const held = pieceHold.current;
    if (!held) return;
    if (to) {
      begun = true;
      if (!isHeldMove(held, to.url)) pieceHold.current = null;
    } else if (begun) {
      pieceHold.current = null;
    }
  });

  // The piece's page is read: let it be drawn once the grow is over.
  onNavigate((navigation) => {
    const held = pieceHold.current;
    if (!held || !isHeldMove(held, navigation.to?.url)) return;
    const left = growLeft(held, performance.now(), reduced.current);
    if (left > 0) return new Promise<void>((resolve) => setTimeout(resolve, left));
  });

  // Drawn under it: let go in the same frame (the org layout has read the
  // hold already: its callback was registered first).
  afterNavigate(() => {
    pieceHold.current = null;
  });
</script>

{#each pieceHold.current ? [pieceHold.current] : [] as held (held.href)}
  <PieceHeld {held} back={backWord(page.url.pathname)} />
{/each}
