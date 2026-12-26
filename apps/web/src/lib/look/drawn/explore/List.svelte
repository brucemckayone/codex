<!--
  @component What was chosen, as a list: its name, how many and how many are
  open to them, what is on, and the cards, 24 at a time. What is open to them
  comes first, and how the rest is had is said over it.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { page } from '$app/state';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import type { Piece } from '$lib/kinds/filters';
  import { forYouPieceOf } from '$lib/org-copy/views/for-you';
  import * as m from '$paraglide/messages';
  import type { Taken } from '../filter/filter.svelte';
  import InTurn from '../filter/InTurn.svelte';
  import LongList from '../filter/LongList.svelte';
  import TakeOff from '../filter/TakeOff.svelte';
  import { pieceHref, playableOf } from '../piece';
  import { quietLast } from '../quiet';
  import { capital, numberWord } from '../say';
  import type { Where } from './been';
  import { inOrderOf, widened } from './choose';
  import { addressIn, type Choosing, hereWords, portalsHere, unsaid } from './groups';
  import { listed } from './list';
  import type { IsOpen } from './order';
  import PieceCard from './PieceCard.svelte';

  interface Props {
    of: Choosing;
    name: string;
    found: readonly Piece[];
    taken: readonly Taken[];
    isOpen: IsOpen;
    org: { id: string; slug: string };
    access: ForYouRead<ForYouAccess>;
    where: Where;
    /** The most of this kind that are kept here, when there are more. */
    capped?: number | null;
    /** Where nothing is chosen, when that is more than taking off what narrows it. */
    clear?: string;
    /** How a card is drawn, when it is not as for those inside. */
    card?: Snippet<[Piece]>;
    /** Before the cards: the portals that were found too. */
    before?: Snippet;
    /** How many of those. Null where they were not read: then nobody is told that nothing was found. */
    others?: number | null;
  }

  const { of, name, found, taken, isOpen, org, access, where, capped = null, clear: away, card, before, others = 0 }: Props = $props();
  const uid = $props.id();

  const list = $derived(listed(found, of.chosen.ord, isOpen, access));
  const open = $derived(found.filter(isOpen));
  const plays = $derived(
    list.pieces.filter(isOpen).flatMap((piece) => {
      const row = forYouPieceOf(piece);
      return playableOf(row, pieceHref(page.url, row, org.slug)) ?? [];
    })
  );
  /** With a length asked for: the ones that give none are said, never quietly left out. */
  const missing = $derived(of.chosen.len ? unsaid(of) : 0);
  const also = $derived(portalsHere(others ?? 0, found.length));
  /** Nothing was found: a visitor has the newest to take instead, a row of them. */
  const instead = $derived(
    of.visitor && found.length === 0 && others === 0 ? quietLast(inOrderOf(of.all ?? of.pieces, 'new')).slice(0, 4) : []
  );
  const clear = $derived(away ?? addressIn(of, widened(of.chosen)));
</script>

<section class="xp-r" aria-labelledby="{uid}-h" data-queue={name}>
  <header>
    <div>
      <h2 id="{uid}-h">{name}</h2>
      {#if found.length > 0}<p>{hereWords(found.length, access.ok ? open.length : null, of.visitor)}{#if also}{' '}{also}{/if}</p>
      {:else if also}<p>{also}</p>{/if}
      {#if capped !== null}<p>{m.kind_capped({ count: String(capped) })}</p>{/if}
    </div>
    {#if !of.visitor}<InTurn pieces={plays} from={name} />{/if}
  </header>
  <TakeOff {taken} {clear} />
  {@render before?.()}
  {#if found.length > 0}
    {#if also}<h2 class="fl-un">{m.drawn_menu_explore()}</h2>{/if}
    {#if list.allUnknown}
      <p class="xp-no">{found.length === 1 ? m.drawn_explore_unknown_one() : m.drawn_explore_unknown({ count: capital(numberWord(found.length)) })}</p>
    {/if}
    <LongList items={list.pieces} key={(piece) => piece.id} heading={(piece) => list.heading.get(piece.id) ?? null} name="explore" class="xp-g">
      {#snippet line(piece)}
        <li>{#if card}{@render card(piece)}{:else}<PieceCard {piece} {org} {access} {where} sizes="(max-width: 43.75rem) 44vw, 17rem" />{/if}</li>
      {/snippet}
    </LongList>
  {:else if others === 0}
    <div class="xp-none">
      <p><b>{m.drawn_explore_none()}</b></p>
      <p>{m.drawn_explore_none_do()} <a href={clear} data-sveltekit-noscroll>{m.drawn_explore_show_all()}</a></p>
    </div>
    {#if instead.length > 0 && card}
      <h2 class="fl-un">{m.drawn_explore_new()}</h2>
      <ul class="xp-g">{#each instead as piece (piece.id)}<li>{@render card(piece)}</li>{/each}</ul>
    {/if}
  {/if}
  {#if missing > 0}
    <p class="xp-no">
      {missing === 1 ? m.drawn_explore_unsaid_one() : m.drawn_explore_unsaid({ count: capital(numberWord(missing)) })}
      <a href={addressIn(of, { ...of.chosen, len: null, ord: 'short' })} data-sveltekit-noscroll>{m.drawn_explore_unsaid_see()}</a>
    </p>
  {/if}
</section>
