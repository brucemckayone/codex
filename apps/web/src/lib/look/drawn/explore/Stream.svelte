<!--
  @component One stream, followed down the page, with pieces hanging from it:
  where they are, then what is ahead in a good order, then what is not open to
  them. It is inked as far as they have come. A topic's page, and Explore when
  there is next to nothing on the shelves.

  The words and the cards are the page. The stream is drawn once from where
  they stand, and again only if they move. What comes after the pieces is in
  the same drawing: it runs on down between two columns (`children`), and ends
  at the `foot`, in the ground of a portal (`.tp-u`) or on the paper (`.tp-e`).
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { page } from '$app/state';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import type { Piece } from '$lib/kinds/filters';
  import { reducedMotion } from '$lib/motion/view-transition';
  import * as m from '$paraglide/messages';
  import Streams from '../parts/Streams.svelte';
  import { pieceHref } from '../piece';
  import { isQuiet } from '../quiet';
  import type { Where } from './been';
  import { type Down, downStream, type Hangs, type State } from './draw';
  import { hereWords } from './groups';
  import { boxIn, isNarrow, markIn, redraws } from './measure';
  import { hangsIn, inOrder, type IsOpen } from './order';
  import PieceCard from './PieceCard.svelte';

  interface Props {
    /** What is said large, and the topic's name where that is not it. */
    title: string;
    name?: string | null;
    blurb?: string | null;
    /** The topic, for what is behind them in their library. */
    slug?: string | null;
    pieces: readonly Piece[];
    isOpen: IsOpen;
    org: { id: string; slug: string };
    access: ForYouRead<ForYouAccess>;
    where: Where;
    id?: string;
    /** Under the words at its head. */
    said?: Snippet;
    children?: Snippet;
    foot: Snippet;
  }

  const { title, name = null, blurb = null, slug = null, pieces, isOpen, org, access, where, id, said, children, foot }: Props = $props();
  const uid = $props.id();

  /** The rest is in Everything in it. */
  const HANGS = 12;
  /** Of what is behind them, the last few. */
  const BEHIND = 3;
  /** A blurb past this many letters is folded on a phone. */
  const LONG = 140;

  const order = $derived(inOrder(pieces, isOpen, where));
  const hung = $derived(hangsIn(order));
  const hangs = $derived(hung.pieces.slice(0, HANGS));
  const open = $derived(pieces.filter(isOpen).length);
  const behind = $derived(hung.through ? [] : order.behind.slice(0, BEHIND));
  const more = $derived(order.behind.length - BEHIND);
  let unfolded = $state(false);

  const hrefOf = (piece: Piece) =>
    pieceHref(page.url, { ...piece, organization: piece.organizationSlug ? { slug: piece.organizationSlug } : null }, org.slug);

  function stateOf(piece: Piece, i: number): State {
    if (where.finished.has(piece.id)) return 'done';
    if (i === 0 && !hung.through) return 'here';
    return where.begun.has(piece.id) ? 'going' : 'later';
  }

  let root = $state<HTMLElement>();
  let head = $state<HTMLElement>();
  let list = $state<HTMLElement>();
  let drawn = $state.raw<{ width: number; height: number; down: Down } | null>(null);
  let flows = $state(false);
  let once = false;

  function measure(all: HTMLElement, within: HTMLElement, items: HTMLElement) {
    const box = all.getBoundingClientRect();
    const at = boxIn(box);
    const narrow = isNarrow();
    const ground = all.querySelector('.tp-u');
    const end = all.querySelector('.tp-e');
    const hanging = [...items.querySelectorAll<HTMLElement>(':scope > li')].flatMap((li): Hangs[] => {
      const picture = li.querySelector('.cd__p');
      return picture
        ? [{ box: at(picture), side: li.dataset.side === 'l' ? 'l' : 'r', state: li.dataset.state as State, now: 'now' in li.dataset }]
        : [];
    });
    const last = ground ?? end;
    const width = Math.round(box.width);
    const height = Math.round(box.height);
    drawn = {
      width,
      height,
      down: downStream({
        width,
        height,
        within: at(within),
        items: hanging,
        narrow,
        source: narrow ? markIn(box) : null,
        end: { y: last ? at(last).t + (ground || last.firstElementChild ? 0 : 70) : height, ground: !!ground },
      }),
    };
  }

  $effect(() => {
    if (!root || !head || !list) return;
    const [all, within, items] = [root, head, list];
    // What hangs, and how far they are in it: a change is drawn again.
    void hangs;
    void where;
    flows = !once && !reducedMotion();
    once = true;
    return redraws(all, () => measure(all, within, items));
  });
</script>

<div class="tp" bind:this={root}>
  <div class="dr-wrap tp-g" {id} bind:this={head}>
    <header class="dr-top tp-h">
      <h1 data-travels={slug ? `words:topic/${slug}` : undefined}>{title}</h1>
      {#if blurb}
        <p class="tp-b" data-folded={blurb.length > LONG && !unfolded ? '' : undefined} id="{uid}-b">{#if name}<b>{name}.</b> {/if}{blurb}</p>
        {#if blurb.length > LONG}
          <button class="tp-more ink-under" type="button" aria-expanded={unfolded} aria-controls="{uid}-b" onclick={() => (unfolded = !unfolded)}>{unfolded ? m.topic_less() : m.topic_more()}</button>
        {/if}
      {:else if name}
        <p class="tp-b"><b>{name}.</b></p>
      {/if}
      {#if pieces.length > 0}
        <p>
          {hereWords(pieces.length, access.ok ? open : null)}
          {#if hung.through && order.behind.length > 0 && order.shut.length === 0}{m.drawn_topic_through()}{/if}
        </p>
      {/if}
      {#if behind.length > 0}
        <p class="tp-f">
          {m.drawn_topic_behind()}
          {#each behind as piece, i (piece.id)}{i > 0 ? ', ' : ''}<a href={hrefOf(piece)}>{piece.title}</a>{/each}{#if more > 0}, <a href="/library?part=finished{slug ? `&topic=${encodeURIComponent(slug)}` : ''}">{m.drawn_topic_behind_more({ count: String(more) })}</a>{/if}.
        </p>
      {/if}
      {@render said?.()}
    </header>
    <ol class="tp-l" data-queue={name ?? title} bind:this={list}>
      {#each hangs as piece, i (piece.id)}
        {@const now = i === 0 && !hung.through}
        <li
          class="tp-i"
          data-side={i % 2 ? 'l' : 'r'}
          data-state={stateOf(piece, i)}
          data-now={now ? '' : undefined}
          data-small={isQuiet(piece) ? '' : undefined}
          style:--tp-row={i ? `${i + 2} / span 2` : '1 / span 3'}
        >
          {#if now}<p class="tp-k">{where.begun.has(piece.id) ? m.drawn_topic_here() : m.drawn_begin_here()}</p>{/if}
          <PieceCard
            {piece}
            {org}
            {access}
            {where}
            carry={where.begun.has(piece.id)}
            level={2}
            eager={i < 2}
            sizes={now ? '(max-width: 63.99rem) 80vw, 26rem' : '(max-width: 63.99rem) 9rem, 21rem'}
          />
        </li>
      {/each}
    </ol>
  </div>

  {@render children?.()}
  {@render foot()}

  {#if drawn}
    {@const { down } = drawn}
    <svg class="tp-s" class:flow={flows} viewBox="0 0 {drawn.width} {drawn.height}" style:height="{drawn.height}px" aria-hidden="true">
      <Streams drawn={down.whole} />
      {#each down.come ? [down.come] : [] as come}<Streams drawn={come} />{/each}
      {#each down.hooks as hook, i (i)}<g><Streams drawn={hook} /></g>{/each}
      {#each down.under ? [down.under] : [] as under}
        <linearGradient id="{uid}-d" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={under.from} y2={under.to}>
          <stop offset="0" stop-color="#ee6a4c" /><stop offset=".45" stop-color="#e8604a" stop-opacity=".8" /><stop offset="1" stop-color="#e8604a" stop-opacity="0" />
        </linearGradient>
        <g class="deep" style:--tp-deep="url(#{uid}-d)"><Streams drawn={under.drawn} /></g>
      {/each}
      {#each down.beads as bead, i (i)}<path class="bd bd--{bead.state}" d={bead.d} />{/each}
    </svg>
  {/if}
</div>
