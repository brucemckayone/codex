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
  import { flushSync, settled } from 'svelte';
  import { listenForPresses, moveLeft, startWorldMove } from '$lib/motion/world-move';
  import type { ForYouFrame } from '$lib/piece/for-you-hold';
  import { heldPageOf, holdOf as holdFrom } from '$lib/piece/hold-of';
  import type { Press } from '$lib/piece/peek';
  import type { Held } from '$lib/piece/piece-hold.svelte';

  /** Each kind's held page, as its module. */
  interface Views {
    piece: typeof import('./PieceHeld.svelte');
    inside: typeof import('../portal-inside/InsideHeld.svelte');
    sales: typeof import('../portal-page/SalesHeld.svelte');
    'for-you': typeof import('../for-you/for-you-held-page');
  }
  type Page = keyof Views;
  const READ: { [K in Page]: () => Promise<Views[K]> } = {
    piece: () => import('./PieceHeld.svelte'),
    inside: () => import('../portal-inside/InsideHeld.svelte'),
    sales: () => import('../portal-page/SalesHeld.svelte'),
    'for-you': () => import('../for-you/for-you-held-page'),
  };

  let views = $state.raw<Partial<Views>>({});
  const reading: Partial<Record<Page, Promise<void>>> = {};
  /** A kind's held page, read once; a failed read is asked again next time. */
  function want<K extends Page>(kind: K) {
    reading[kind] ??= READ[kind]().then(
      (view) => {
        const next = { ...views };
        next[kind] = view;
        views = next;
      },
      () => {
        reading[kind] = undefined;
      }
    );
  }

  /** Read the held pages a press on these links could open (none in a picture: a held page is inert). */
  export function wantFor(links: Iterable<Element>, here: URL, wide: boolean) {
    for (const link of links) {
      if (link.closest('[inert]')) continue;
      const kind = heldPageOf(link, here, wide);
      if (kind) want(kind);
    }
  }

  const allAsked = () => (Object.keys(READ) as Page[]).every((kind) => reading[kind]);
  let drawn: MutationObserver | null = null;
  /**
   * Read the held pages the links on the page open (`near`), now and as
   * more are drawn: a part streamed in, a list read after the place, the
   * next place. So a tap, which comes to a link only as it presses it, is
   * held as a click is. Watched until every kind is asked for.
   */
  export function wantOn(
    root: Document,
    near: string,
    at: () => { here: URL; wide: boolean }
  ) {
    const { here, wide } = at();
    wantFor(root.querySelectorAll(near), here, wide);
    if (drawn || allAsked()) return;
    drawn = new MutationObserver((records) => {
      const now = at();
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node.matches(near)) wantFor([node], now.here, now.wide);
          wantFor(node.querySelectorAll(near), now.here, now.wide);
        }
      }
      if (allAsked()) {
        drawn?.disconnect();
        drawn = null;
      }
    });
    drawn.observe(root, { childList: true, subtree: true });
  }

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

  /** What a press on this link holds, once its kind's held page is in, or null: a plain move. */
  export function holdOf(
    link: Element,
    here: URL,
    press: Press,
    on: Parameters<typeof holdFrom>[3] & {
      /** The frame For you is drawn from, or null outside an org's space. */
      frame: ForYouFrame | null;
    }
  ): Held | null {
    const kind = heldPageOf(link, here, on.wide);
    if (!kind) return null;
    const view = views[kind];
    if (!view) {
      want(kind);
      return null;
    }
    const held =
      'forYouHoldOf' in view
        ? view.forYouHoldOf(link, here, press, on.frame, on.place, on.now)
        : holdFrom(link, here, press, on);
    if (held) startWorldMove(held, link, gate);
    return held;
  }
</script>

<script lang="ts">
  import { onNavigate } from '$app/navigation';
  import { page } from '$app/state';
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
{#if !waiting}
  {#if held.page === 'inside'}
    {@const View = views.inside?.default}
    {#if View}<View {held} />{/if}
  {:else if held.page === 'sales'}
    {@const View = views.sales?.default}
    {#if View}<View />{/if}
  {:else if held.page === 'for-you'}
    {@const View = views['for-you']?.ForYouHeld}
    {#if View}<View {held} />{/if}
  {:else}
    {@const View = views.piece?.default}
    {#if View}<View {held} />{/if}
  {/if}
{/if}
