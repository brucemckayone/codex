<!--
  @component Everything in a topic, as plain lines: to narrow by kind, by who
  made it, and with the filter. The stream runs on down between its columns.
-->
<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import type { Piece } from '$lib/kinds/filters';
  import { FEW } from '$lib/kinds/view';
  import { forYouPieceOf } from '$lib/org-copy/views/for-you';
  import type { Maker } from '$lib/topics/page';
  import * as m from '$paraglide/messages';
  import { closesUp } from '../filter/close-up.svelte';
  import { createFilter } from '../filter/filter.svelte';
  import FilterButton from '../filter/FilterButton.svelte';
  import Filters from '../filter/Filters.svelte';
  import InTurn from '../filter/InTurn.svelte';
  import LongList from '../filter/LongList.svelte';
  import TakeOff from '../filter/TakeOff.svelte';
  import CardMenu from '../parts/CardMenu.svelte';
  import ListItem from '../parts/ListItem.svelte';
  import { cardOf, choicesFor, pieceHref, playableOf } from '../piece';
  import { capital, countOf, howPiece, numberWord } from '../say';
  import { saidOf, type Where } from './been';
  import { addressOf, narrowedBy, stays, widened } from './choose';
  import { type Choosing, groupsOf, KINDS, kindWords, takenOf, unsaid } from './groups';
  import { listed } from './list';
  import type { IsOpen } from './order';

  interface Props {
    of: Choosing;
    /** The topic's name, for Up next. */
    name: string;
    makers: readonly Maker[];
    isOpen: IsOpen;
    org: { id: string; slug: string };
    access: ForYouRead<ForYouAccess>;
    where: Where;
    id: string;
  }

  const { of, name, makers, isOpen, org, access, where, id }: Props = $props();

  const chosen = $derived(of.chosen);
  const found = $derived(of.pieces.filter(stays(chosen, of.ground)));
  const list = $derived(listed(found, chosen.ord, isOpen, access));
  const taken = $derived(takenOf(of));
  const hrefOf = (piece: Piece) => pieceHref(page.url, forYouPieceOf(piece), org.slug);
  const plays = $derived(
    list.pieces.filter(isOpen).flatMap((piece) => playableOf(forYouPieceOf(piece), hrefOf(piece)) ?? [])
  );
  /** Each kind there is, with what it would leave. */
  const kinds = $derived.by(() => {
    const left = of.pieces.filter(stays(chosen, of.ground, 'kind'));
    return KINDS.filter((kind) => of.pieces.some((piece) => piece.contentType === kind)).map((kind) => ({
      kind,
      count: left.filter((piece) => piece.contentType === kind).length,
    }));
  });
  const allKinds = $derived(kinds.reduce((sum, { count }) => sum + count, 0));
  const missing = $derived(chosen.len ? unsaid(of) : 0);
  const clear = $derived(addressOf(widened(chosen), of.inTopic));

  const filter = createFilter('topic');
  let host = $state<HTMLElement | null>(null);
  let line = $state<HTMLElement | null>(null);
  closesUp(
    () => host,
    () => page.url.search
  );
  // Chosen from far down the list: its head comes back into sight.
  afterNavigate(({ type }) => {
    if (type === 'enter' || type === 'popstate' || !line || filter.sheet) return;
    if (line.getBoundingClientRect().top < 0) line.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
</script>

{#snippet kindLink(kind: (typeof KINDS)[number] | null, words: string, count: number)}
  {#if count === 0 && chosen.kind !== kind}
    <span class="tp-0">{words} <small>0</small></span>
  {:else}
    <a
      class="ink-under"
      href={addressOf({ ...chosen, kind }, of.inTopic)}
      aria-current={chosen.kind === kind ? 'true' : undefined}
      data-sveltekit-noscroll
      data-sveltekit-keepfocus
    >{words} <small>{count}</small></a>
  {/if}
{/snippet}

<section class="dr-wrap tp-a" {id} aria-labelledby="{id}-h" data-queue={name}>
  <header>
    <div class="tp-ah">
      <h2 id="{id}-h">{m.drawn_topic_every()}</h2>
      <InTurn pieces={plays} from={name} />
    </div>
    <div class="tp-n" bind:this={line}>
      {#if kinds.length > 1}
        <nav aria-label={m.drawn_filter_kind()}>
          {@render kindLink(null, m.topic_kind_all(), allKinds)}
          {#each kinds as { kind, count } (kind)}{@render kindLink(kind, kindWords(kind), count)}{/each}
        </nav>
      {/if}
      {#if of.pieces.length >= FEW || taken.length > 0}<FilterButton {filter} count={narrowedBy(chosen).length} />{/if}
    </div>
    {#if makers.length > 1}
      <p class="tp-m">
        {m.topic_makers()}:
        {#each makers.slice(0, 8) as maker, i (maker.id)}
          {@const on = chosen.by === maker.id}
          {i > 0 ? ', ' : ''}<a
            href={addressOf({ ...chosen, by: on ? null : maker.id }, of.inTopic)}
            aria-current={on ? 'true' : undefined}
            data-sveltekit-noscroll
            data-sveltekit-keepfocus
          >{maker.name}</a> <small>{maker.count}</small>{/each}
      </p>
    {/if}
  </header>
  <Filters
    {filter}
    groups={groupsOf(of)}
    clear={narrowedBy(chosen).length > 0 ? clear : null}
    show={found.length > 0 ? m.kind_show_results({ what: countOf(chosen.kind ?? 'thing', found.length, { figures: true }) }) : m.drawn_explore_none_short()}
    some={found.length > 0}
    {line}
  >
    <div class="tp-al" bind:this={host}>
      <TakeOff {taken} {clear} after={() => line?.querySelector<HTMLElement>('a, button')} />
      {#if found.length > 0}
        <LongList items={list.pieces} key={(piece) => piece.id} heading={(piece) => list.heading.get(piece.id) ?? null} name="topic">
          {#snippet line(piece)}
            {@const row = forYouPieceOf(piece)}
            {@const { what, ...drawn } = cardOf(row)}
            {@const far = saidOf(where, { ...drawn, what })}
            {@const href = hrefOf(piece)}
            <ListItem {...drawn} {href} say={far.what} how={howPiece(row, access)} at={far.at} done={far.finished}>
              {#snippet menu()}<CardMenu class="it__b" title={piece.title} of={() => choicesFor(row, href, org, access)} />{/snippet}
            </ListItem>
          {/snippet}
        </LongList>
      {:else}
        <p class="tp-no"><b>{m.drawn_explore_none()}</b> {m.drawn_explore_none_do()} <a href={clear} data-sveltekit-noscroll>{m.drawn_explore_show_all()}</a></p>
      {/if}
      {#if missing > 0}
        <p class="tp-no">
          {missing === 1 ? m.drawn_explore_unsaid_one() : m.drawn_explore_unsaid({ count: capital(numberWord(missing)) })}
          <a href={addressOf({ ...chosen, len: null, ord: 'short' }, of.inTopic)} data-sveltekit-noscroll>{m.drawn_explore_unsaid_see()}</a>
        </p>
      {/if}
    </div>
  </Filters>
</section>
