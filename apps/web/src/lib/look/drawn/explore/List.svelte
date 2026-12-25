<!--
  @component What was chosen, as a list: its name, how many and how many are
  open to them, what is on, and the cards, 24 at a time. What is open to them
  comes first, and how the rest is had is said over it.
-->
<script lang="ts">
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
  import { capital, numberWord } from '../say';
  import type { Where } from './been';
  import { addressOf, widened } from './choose';
  import { type Choosing, hereWords, unsaid } from './groups';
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
  }

  const { of, name, found, taken, isOpen, org, access, where, capped = null }: Props = $props();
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
  const clear = $derived(addressOf(widened(of.chosen)));
</script>

<section class="xp-r" aria-labelledby="{uid}-h" data-queue={name}>
  <header>
    <div>
      <h2 id="{uid}-h">{name}</h2>
      {#if found.length > 0}<p>{hereWords(found.length, access.ok ? open.length : null)}</p>{/if}
      {#if capped !== null}<p>{m.kind_capped({ count: String(capped) })}</p>{/if}
    </div>
    <InTurn pieces={plays} from={name} />
  </header>
  <TakeOff {taken} {clear} />
  {#if found.length > 0}
    {#if list.allUnknown}
      <p class="xp-no">{found.length === 1 ? m.drawn_explore_unknown_one() : m.drawn_explore_unknown({ count: capital(numberWord(found.length)) })}</p>
    {/if}
    <LongList items={list.pieces} key={(piece) => piece.id} heading={(piece) => list.heading.get(piece.id) ?? null} name="explore" class="xp-g">
      {#snippet line(piece)}
        <li><PieceCard {piece} {org} {access} {where} sizes="(max-width: 43.75rem) 44vw, 17rem" /></li>
      {/snippet}
    </LongList>
  {:else}
    <div class="xp-none">
      <p><b>{m.drawn_explore_none()}</b></p>
      <p>{m.drawn_explore_none_do()} <a href={clear} data-sveltekit-noscroll>{m.drawn_explore_show_all()}</a></p>
    </div>
  {/if}
  {#if missing > 0}
    <p class="xp-no">
      {missing === 1 ? m.drawn_explore_unsaid_one() : m.drawn_explore_unsaid({ count: capital(numberWord(missing)) })}
      <a href={addressOf({ ...of.chosen, len: null, ord: 'short' })} data-sveltekit-noscroll>{m.drawn_explore_unsaid_see()}</a>
    </p>
  {/if}
</section>
