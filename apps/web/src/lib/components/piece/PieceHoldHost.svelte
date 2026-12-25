<!--
  @component PieceHoldHost

  A press held open into the page it opens (Codex-4mxee.10.18; prototype H,
  round M1 section 2): a plain press on a link the held page draws (`holdOf`)
  is held here, at the press, and the page's first frame is drawn at once
  from what the press holds (`HeldPage`) while the router reads the page as
  before. The hold is let go once the page is drawn under it, or when the
  press goes elsewhere.
  - a desktop's film or article card grows into its page (step 2), and a
    recording's on its player's skeleton (step 3b); a phone's press is the
    peek's (`PiecePeekHost`);
  - a link into one of your portals' insides draws its frame, and one to a
    portal's sales page its dark ground and Back (step 3);
  - a link to For you draws For you, from the org's sets (step 4).
  A new tab and anything else are left alone.

  A quick read never cuts a card's grow short: the page waits for the rest
  of the travel spring before it is drawn (`growLeft`), none under Reduce
  Motion.

  The held page is read later, and each kind's own page only where a place
  can open it (step 7): in the background once a place is drawn
  (`inBackground`), those its links open, and a link's own when a pointer
  or the keyboard comes to it first (no place carries any in its own
  script). A press before its page is in is a plain move.
-->
<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { onNavigate } from '$app/navigation';
  import { navigating, page } from '$app/state';
  import type { SidebarPortal } from '$lib/components/layout/SidebarRail/sidebar-lists';
  import type { ForYouFrame } from '$lib/piece/for-you-hold';
  import { growLeft, isHeldMove, pieceHold } from '$lib/piece/piece-hold.svelte';
  import { inBackground } from '$lib/utils/in-background';
  import type * as HeldPageModule from './HeldPage.svelte';

  // The frame's data: For you is drawn from its sets, an inside's frame from
  // its copy of your portals (the sidebar's rows).
  const { frame }: { frame: ForYouFrame & { yourPortals: Promise<SidebarPortal[] | null> } } = $props();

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
        if (live) list = rows ?? [];
      },
      () => {}
    );
    return () => {
      live = false;
    };
  });

  // The held page, once read; a failed read is asked again at the next link.
  let Held = $state.raw<typeof HeldPageModule | null>(null);
  let reading: Promise<typeof HeldPageModule> | null = null;
  function read(then: (module: typeof HeldPageModule) => void) {
    reading ??= import('./HeldPage.svelte').then(
      (module) => {
        Held = module;
        return module;
      },
      (error: unknown) => {
        reading = null;
        throw error;
      }
    );
    reading.then(then).catch(() => {});
  }
  /** Read the held page, and each kind's that a press on these links could open. */
  const readFor = (links: Iterable<Element>) =>
    read((module) => module.wantFor(links, page.url, wide.current));

  // In the background once each place is drawn, so a first press or tap is
  // held too: what its links open (the sidebar's portals, a card, Your
  // portal), and those drawn after it.
  $effect(() => {
    void page.url;
    return inBackground(() =>
      read((module) => module.wantOn(document, NEAR, () => ({ here: page.url, wide: wide.current })))
    );
  });

  // A pointer over such a link, or the keyboard on one: the press may be next.
  function onNear(e: Event) {
    const link = e.target instanceof Element ? e.target.closest(NEAR) : null;
    if (link) readFor([link]);
  }

  // In the capture phase, before the router's click: the hold is drawn in
  // the frame the router paints before it starts the move.
  function onPress(e: MouseEvent) {
    if (e.defaultPrevented) return;
    const link = e.target instanceof Element ? e.target.closest(NEAR) : null;
    if (!link) return;
    if (!Held) {
      readFor([link]);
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
