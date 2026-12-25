<!--
  @component PiecePeekHost

  On a phone, a card opens its piece's page as a peek (Codex-4mxee.9.1;
  prototype H, psheet=grow, decided). A plain press on a card's link to a
  piece is caught here, before the router: a history step is pushed
  (`pushState`, `page.state.frame = 'piece'`, so Back closes it) and the
  sheet rises at once, the card's picture and title in it, while the page's
  data is read (`preloadData`, begun on the press's pointer down). Then the
  piece's own page fills it (`piece`, the route's component, given that
  data). A press inside an open peek swaps its piece in place. Anything else
  is left alone: a desktop's press, a direct link, a new tab. A read that
  fails goes to the whole page.

  The page itself is read the first time a peek opens (`loadPage`, begun on
  the same pointer down as the data, then kept; Codex-4mxee.10.15), so the
  frame never carries it and every other place loads lighter. The card is
  held until both are in, as it is held for the data.
-->
<script lang="ts" generics="P">
  import { type Snippet } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { goto, preloadData, pushState, replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import { peekHref } from '$lib/piece/peek';
  import { peekState } from '$lib/piece/peek-state.svelte';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import PiecePeek from './PiecePeek.svelte';

  interface Props {
    /** Reads the piece route's page: asked when a peek first opens, then kept. */
    loadPage: () => Promise<P>;
    /** Draws the piece's page (as `loadPage` gave it) from the data its load gave. */
    piece: Snippet<[P, unknown]>;
  }

  const { loadPage, piece }: Props = $props();

  // A phone only: on a desktop a card opens the page whole (H, the owner's third notes).
  const wide = new MediaQuery('(min-width: 64rem)');
  let ticket = 0;

  // The page, once read; a failed read is asked again at the next press.
  let pageView = $state.raw<P | null>(null);
  let pageRead: Promise<P> | null = null;
  function readPage(): Promise<P> {
    pageRead ??= loadPage().then(
      (view) => {
        pageView = view;
        return view;
      },
      (error: unknown) => {
        pageRead = null;
        throw error;
      }
    );
    return pageRead;
  }

  function cardLink(e: MouseEvent): { link: HTMLAnchorElement; href: string } | null {
    if (e.defaultPrevented || wide.current) return null;
    const link = e.target instanceof Element ? e.target.closest('a.sc__link, a[data-peek]') : null;
    if (!(link instanceof HTMLAnchorElement)) return null;
    const href = peekHref(link.href, page.url, e);
    return href ? { link, href } : null;
  }

  // The reads start as the finger lands, so the page is often there by the lift.
  function onCardDown(e: PointerEvent) {
    const hit = cardLink(e);
    if (!hit) return;
    void preloadData(hit.href);
    // A failure here is met again, and handled, by the press.
    readPage().catch(() => {});
  }

  async function onCardPress(e: MouseEvent) {
    const hit = cardLink(e);
    if (!hit) return;
    const { link, href } = hit;
    e.preventDefault();
    const mine = ++ticket;
    const card = link.closest('article, li') ?? link;
    const swap = page.state.frame === 'piece' && !!peekState.open;
    // Focus goes back to the card the first peek came from.
    const from = swap ? (peekState.open?.from ?? link) : link;
    if (swap) replaceState(href, { ...page.state, frame: 'piece' });
    else pushState(href, { ...page.state, frame: 'piece' });
    peekState.open = {
      href,
      data: null,
      from,
      card: {
        image: card.querySelector('img')?.currentSrc || null,
        title: link.textContent?.trim() ?? '',
      },
    };
    const [result, view] = await Promise.all([
      preloadData(href).catch(() => null),
      readPage().catch(() => null),
    ]);
    if (mine !== ticket || peekState.open?.href !== href) return;
    if (!view || result?.type !== 'loaded' || result.status !== 200) {
      // The page could not be read here: take the step back, and go to it whole.
      peekState.open = null;
      history.back();
      void goto(href);
      return;
    }
    peekState.open = { ...peekState.open, data: result.data };
  }

  // In the capture phase: SvelteKit's router takes a link's click on the way
  // up, so the peek decides first, and the router sees it already handled.
  $effect(() => {
    document.addEventListener('pointerdown', onCardDown, true);
    document.addEventListener('click', onCardPress, true);
    return () => {
      document.removeEventListener('pointerdown', onCardDown, true);
      document.removeEventListener('click', onCardPress, true);
    };
  });

  /** What shows: the history entry says whether, the store says what. */
  const shown = $derived(page.state.frame === 'piece' ? peekState.open : null);
</script>

<!-- One sheet, kept while open; the piece inside is keyed on itself (a peek
     swaps pieces: an each-of-one, never an {#if} child, #724). -->
{#each shown ? [shown] : [] as open ('peek')}
  <PiecePeek {open} onclose={() => history.back()}>
    {#each [open] as one (one.href)}
      <Awaits value={one.data && pageView ? { data: one.data, view: pageView } : PENDING}>
        {#snippet waiting()}
          <!-- The card, held until its page is read. -->
          <div class="piece-peek-wait" aria-busy="true">
            <div class="piece-peek-wait__pic">
              {#if one.card.image}<img src={one.card.image} alt="" />{/if}
            </div>
            <p class="piece-peek-wait__title">{one.card.title}</p>
            <Skeleton class="piece-peek-wait__line" width={null} height={null} />
            <Skeleton class="piece-peek-wait__acts" width={null} height={null} order={1} />
          </div>
        {/snippet}
        {#snippet children(read)}
          {@render piece(read.view, read.data)}
        {/snippet}
      </Awaits>
    {/each}
  </PiecePeek>
{/each}

<style>
  .piece-peek-wait {
    display: grid;
    gap: var(--space-4);
    padding-block-end: var(--space-6);
  }

  .piece-peek-wait__pic {
    aspect-ratio: 16 / 9;
    overflow: clip;
    background: var(--color-surface-secondary);
  }

  .piece-peek-wait__pic img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .piece-peek-wait__title {
    margin: 0;
    padding-inline: var(--space-4);
    font-family: var(--font-heading, inherit);
    font-size: var(--text-3xl);
    line-height: var(--leading-tight);
    color: var(--color-heading, var(--color-text));
  }

  .piece-peek-wait :global(.piece-peek-wait__line),
  .piece-peek-wait :global(.piece-peek-wait__acts) {
    margin-inline: var(--space-4);
    border-radius: var(--radius-md);
  }

  .piece-peek-wait :global(.piece-peek-wait__line) {
    block-size: var(--space-4);
    inline-size: 40%;
  }

  /* Holds the actions' room, so the peek's height is near right at once. */
  .piece-peek-wait :global(.piece-peek-wait__acts) {
    block-size: calc(var(--space-16) + var(--space-2));
  }
</style>
