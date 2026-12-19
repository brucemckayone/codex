<!--
  @component PieceHoldHost

  A press held open into the page it opens (Codex-4mxee.10.18; prototype H,
  round M1 section 2): a plain press on a link the held page draws (`holdOf`)
  is held here, at the press, and the page's first frame is drawn at once
  from what the press holds (`HeldPage`) while the router reads the page as
  before. The hold is let go once the page is drawn under it, or when the
  press goes elsewhere.
  - a desktop's film or article card grows into its page (step 2); a phone's
    press is the peek's (`PiecePeekHost`);
  - a link into one of your portals' insides draws its frame, and one to a
    portal's sales page its dark ground and Back (step 3);
  - a link to For you draws For you, from the org's sets (step 4).
  A new tab, a recording and anything else are left alone.

  A quick read never cuts a card's grow short: the page waits for the rest
  of the travel spring before it is drawn (`growLeft`), none under Reduce
  Motion.

  The held page is read later: once the browser is idle after the first
  place is drawn, or when a pointer or the keyboard comes to such a link
  first (no place carries it in its own script). A press before it is in is
  a plain move.
-->
<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { onNavigate } from '$app/navigation';
  import { navigating, page } from '$app/state';
  import type { SidebarPortal } from '$lib/components/layout/SidebarRail/sidebar-lists';
  import type { ForYouFrame } from '$lib/piece/hold-of';
  import { growLeft, isHeldMove, pieceHold } from '$lib/piece/piece-hold.svelte';
  import type * as HeldPageModule from './HeldPage.svelte';

  // The frame's data: For you is drawn from its sets, an inside's frame from
  // its copy of your portals (the sidebar's rows).
  const { frame }: { frame: ForYouFrame & { yourPortals: Promise<SidebarPortal[]> } } = $props();

  const wide = new MediaQuery('(min-width: 64rem)');
  const reduced = new MediaQuery('(prefers-reduced-motion: reduce)');

  // A link a press could hold: a card's, one to a portal's inside or sales page, For you.
  const NEAR = 'a.sc__link, a[href*="/journeys/"], a[href="/"]';

  // Whether the router has begun the held move (`navigating` names it).
  let begun = false;

  let list: readonly SidebarPortal[] = [];
  $effect(() => {
    let live = true;
    frame.yourPortals.then(
      (rows) => {
        if (live) list = rows;
      },
      () => {}
    );
    return () => {
      live = false;
    };
  });

  // The held page, once read; a failed read is asked again at the next link.
  let Held = $state.raw<typeof HeldPageModule | null>(null);
  let reading: Promise<void> | null = null;
  function readHeld() {
    reading ??= import('./HeldPage.svelte').then(
      (module) => {
        Held = module;
      },
      () => {
        reading = null;
      }
    );
  }

  // Once the browser is idle after the first place is drawn, read the held
  // page, so a first press or tap is held too. Every place inside has a link
  // it holds (the sidebar's portals, a card, Your portal), some of them
  // streamed in after the idle, so it is read once a visit, not per link.
  // A place that keeps the browser busy (a world drawn, parts streaming in)
  // may never leave it idle: it is read by this long after the first place
  // is drawn even so (a phone's For you waited over two minutes without it).
  const READ_BY_MS = 2000;
  $effect(() => {
    if (Held) return;
    if (typeof requestIdleCallback === 'function') {
      const idle = requestIdleCallback(readHeld, { timeout: READ_BY_MS });
      return () => cancelIdleCallback(idle);
    }
    const later = setTimeout(readHeld, 1);
    return () => clearTimeout(later);
  });

  // A pointer over such a link, or the keyboard on one: the press may be next.
  function onNear(e: Event) {
    if (!Held && e.target instanceof Element && e.target.closest(NEAR)) readHeld();
  }

  // In the capture phase, before the router's click: the hold is drawn in
  // the frame the router paints before it starts the move.
  function onPress(e: MouseEvent) {
    if (e.defaultPrevented) return;
    const link = e.target instanceof Element ? e.target.closest(NEAR) : null;
    if (!link) return;
    if (!Held) {
      readHeld();
      return;
    }
    const held = Held.holdOf(link, page.url, e, {
      place: document.getElementById('main-content'),
      wide: wide.current,
      portals: list,
      frame,
      now: performance.now(),
    });
    pieceHold.current = held;
    begun = false;
    if (!held) return;
    // The router takes the click on its way up (it prevents the browser's
    // own move); last of all, on the window, a click it left alone lets go.
    window.addEventListener(
      'click',
      (up) => {
        if (!up.defaultPrevented && pieceHold.current === held) pieceHold.current = null;
      },
      { once: true }
    );
  }

  $effect(() => {
    document.addEventListener('click', onPress, true);
    document.addEventListener('pointerover', onNear, { passive: true });
    document.addEventListener('focusin', onNear);
    return () => {
      document.removeEventListener('click', onPress, true);
      document.removeEventListener('pointerover', onNear);
      document.removeEventListener('focusin', onNear);
    };
  });

  // The move ends, or goes elsewhere (a redirect, another press): let go.
  // Once `navigating` is cleared: the org layout reads the hold when the
  // page is drawn (a held move is neither dimmed nor faded), and the page
  // lies where the held page was drawn, so a frame with both shows one page.
  // For you's held page is all of For you, and the page under it is hidden
  // until it goes: it goes a painted frame after the page is drawn, so taking
  // it down is a frame of its own, not more of the page's.
  $effect(() => {
    const to = navigating.to;
    const held = pieceHold.current;
    if (!held) return;
    if (to) {
      begun = true;
      if (!isHeldMove(held, to.url)) pieceHold.current = null;
    } else if (begun && held.page === 'for-you') {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (pieceHold.current === held) pieceHold.current = null;
        })
      );
    } else if (begun) {
      pieceHold.current = null;
    }
  });

  // The page is read: a card's is drawn once its grow is over.
  onNavigate((navigation) => {
    const held = pieceHold.current;
    if (!held || !isHeldMove(held, navigation.to?.url)) return;
    const left = growLeft(held, performance.now(), reduced.current);
    if (left > 0) return new Promise<void>((resolve) => setTimeout(resolve, left));
  });
</script>

{#if Held}
  {#each pieceHold.current ? [pieceHold.current] : [] as held (held.href)}
    <Held.default {held} />
  {/each}
{/if}
