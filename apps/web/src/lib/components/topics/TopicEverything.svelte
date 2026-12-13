<!--
  @component TopicEverything

  Everything in a topic (Codex-4mxee.6.2; prototype H, kit/topic.js
  `allHtml`): every piece in it, narrowed by kind (All, Videos, Recordings,
  Articles, each with what it would leave), by a maker (Who makes it's tap),
  and Browse's filters (Who can play it, Length, Order), twenty-four at a
  time. Wide, the filters sit on the page and the pieces are a grid of four;
  narrower, Filters opens them in the sheet Browse uses and the pieces are a
  list of rows, the picture beside the words (prototype H, `tt-list`). The facets live in the address (`?kind=`, `?by=`,
  `?who=`, `?len=`, `?ord=`); a change never re-runs the load.
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { tick } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { SlidersIcon, XIcon } from '$lib/components/ui/Icon';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import {
    FILTER_DEFAULTS,
    type Filters,
    filtersOn,
    filtersPatch,
    NO_FILTERS,
    type Piece,
    type PieceType,
    readFilters,
  } from '$lib/kinds/filters';
  import { EVERYTHING_PAGE, everything, type Maker, readFacets } from '$lib/topics/page';
  import { applyFilterPatch } from '$lib/utils/filter-url';
  import { cappedSizes } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import KindFilterGroups from '../kinds/KindFilterGroups.svelte';
  import KindFilterSheet from '../kinds/KindFilterSheet.svelte';
  import PieceCard from '../kinds/PieceCard.svelte';

  interface Props {
    topicName: string;
    pieces: readonly Piece[];
    makers: readonly Maker[];
    access: ForYouRead<ForYouAccess>;
    orgSlug: string;
    id: string;
  }

  const { topicName, pieces, makers, access, orgSlug, id }: Props = $props();

  const KIND_WORD: Record<PieceType, () => string> = {
    video: m.topic_kind_video,
    audio: m.topic_kind_audio,
    written: m.topic_kind_written,
  };
  const pieceWord = (n: number) =>
    n === 1 ? m.for_you_topic_count_one() : m.for_you_topic_count_other({ count: String(n) });

  const facets = $derived(readFacets(page.url.searchParams));
  const filters = $derived(readFilters(page.url.searchParams));
  let show = $state(EVERYTHING_PAGE);
  const all = $derived(everything(pieces, facets, filters, access, show));
  const maker = $derived(makers.find((x) => x.id === facets.by) ?? null);
  const on = $derived(filtersOn(filters));
  const any = $derived(on > 0 || facets.kind !== null || facets.by !== null);
  const sum = $derived(
    any && all.pieces.length !== pieces.length
      ? m.kind_count_of({ n: String(all.pieces.length), all: pieceWord(pieces.length) })
      : pieceWord(pieces.length)
  );
  let sheetOpen = $state(false);
  /** From 1024 a grid of cards; narrower, a list of rows. A desktop first. */
  const wide = new MediaQuery('(min-width: 64rem)', true);
  const groupsId = $props.id();

  function navigate(patch: Record<string, string | null>) {
    show = EVERYTHING_PAGE;
    const next = applyFilterPatch(new URL(page.url), patch, FILTER_DEFAULTS);
    return goto(next, { replaceState: true, noScroll: true, keepFocus: true });
  }
  const setFilters = (next: Filters) => navigate(filtersPatch(next));
  const clear = () => navigate({ kind: null, by: null, ...filtersPatch(NO_FILTERS) });

  let grid = $state<HTMLElement | null>(null);
  async function showMore() {
    const before = all.shown.length;
    show = before + EVERYTHING_PAGE;
    await tick();
    grid?.children.item(before)?.querySelector<HTMLElement>('a, button')?.focus();
  }
</script>

<section class="te" {id} data-part="all" aria-labelledby="{groupsId}-h">
  <h2 class="te__h" id="{groupsId}-h">{m.topic_everything({ topic: topicName })}</h2>

  {#if pieces.length === 0}
    <p class="te__empty">{m.topic_nothing_yet()}</p>
  {:else}
    <div class="te__tools">
      <div class="te__row" role="group" aria-label={m.topic_narrow()}>
        <button
          type="button"
          class="te__chip te__filters"
          aria-haspopup="dialog"
          aria-label={on ? m.kind_filters_on({ count: String(on) }) : m.kind_filters()}
          onclick={() => (sheetOpen = true)}
        >
          <SlidersIcon size={16} /><span>{m.kind_filters()}</span>
          {#if on}<b class="te__n">{on}</b>{/if}
        </button>
        {#each all.kinds as choice (choice.kind ?? 'all')}
          <button
            type="button"
            class="te__chip"
            aria-pressed={facets.kind === choice.kind}
            disabled={choice.count === 0 && facets.kind !== choice.kind}
            onclick={() => navigate({ kind: choice.kind })}
          >
            <span>{choice.kind ? KIND_WORD[choice.kind]() : m.topic_kind_all()}</span>
            <b class="te__n">{choice.count}</b>
          </button>
        {/each}
        {#if maker}
          <button
            type="button"
            class="te__chip"
            data-by-chip
            aria-pressed="true"
            aria-label={m.topic_by_clear({ name: maker.name })}
            onclick={() => navigate({ by: null })}
          >
            <span>{m.topic_by({ name: maker.name })}</span><XIcon size={14} />
          </button>
        {/if}
      </div>
      <div class="te__groups">
        <KindFilterGroups pieces={all.scope} {filters} ctx={all.ctx} onchange={setFilters} id="{groupsId}-f" />
      </div>
      <p class="te__sum" aria-live="polite">
        <span>{sum}</span>
        {#if any}<button type="button" class="te__clear" onclick={clear}>{m.kind_clear()}</button>{/if}
      </p>
    </div>

    {#if all.shown.length > 0}
      <ul class="te__grid" bind:this={grid}>
        {#each all.shown as piece (piece.id)}
          <li>
            <PieceCard
              {piece}
              {access}
              {orgSlug}
              sizes={wide.current ? cappedSizes(25, '20rem') : cappedSizes(40, '12rem')}
              shape={facets.kind === 'audio' ? '1:1' : '16:9'}
              row={!wide.current}
            />
          </li>
        {/each}
      </ul>
      {#if all.left > 0}
        <p class="te__pager">
          <span>{m.kind_showing({ shown: String(all.shown.length), all: String(all.pieces.length) })}</span>
          <button type="button" class="te__clear" onclick={showMore}>
            {m.kind_show_more({ count: String(Math.min(EVERYTHING_PAGE, all.left)) })}
          </button>
        </p>
      {/if}
    {:else}
      <div class="te__none">
        <p class="te__empty">{m.topic_none_match()}</p>
        <button type="button" class="te__clear" onclick={clear}>{m.kind_clear_filters()}</button>
      </div>
    {/if}
  {/if}
</section>

{#if pieces.length > 0}
  <KindFilterSheet
    open={sheetOpen}
    onOpenChange={(next) => (sheetOpen = next)}
    pieces={all.scope}
    {filters}
    ctx={all.ctx}
    onchange={setFilters}
    countWord={pieceWord}
  />
{/if}

<style>
  .te {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-3);
    min-inline-size: 0;
    scroll-margin-block-start: var(--space-8);
  }

  .te__h {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
    letter-spacing: var(--tracking-tight);
    line-height: var(--leading-snug);
    overflow-wrap: anywhere;
  }

  .te__tools {
    display: grid;
    gap: var(--space-3);
  }

  .te__row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  /* Narrower: one sideways row (Filters, the kinds, a maker), edge to edge,
     as Browse's phone row. */
  @media (--below-lg) {
    .te__row {
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
      margin-inline: calc(-1 * var(--te-gutter, var(--space-4)));
      padding-inline: var(--te-gutter, var(--space-4));
    }

    .te__row::-webkit-scrollbar {
      display: none;
    }

    .te__row > * {
      flex: none;
    }
  }

  .te__chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-block-size: var(--space-11);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;
  }

  .te__chip[aria-pressed='true'] {
    border-color: var(--color-interactive);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
  }

  .te__chip:disabled {
    opacity: var(--opacity-50);
    cursor: default;
  }

  .te__n {
    font-weight: var(--font-semibold);
    font-variant-numeric: tabular-nums;
  }

  /* Wide: the filters sit on the page; a phone opens them in the sheet. */
  .te__groups {
    display: none;
  }

  @media (--breakpoint-lg) {
    .te__filters {
      display: none;
    }

    /* The groups side by side, as prototype H's `tt-tools__groups`. */
    .te__groups {
      display: block;
    }

    .te__groups :global(.kf) {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3) var(--space-6);
    }
  }

  .te__sum,
  .te__pager {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .te__clear {
    min-block-size: var(--space-11);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;
  }

  .te__chip:focus-visible,
  .te__clear:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* A phone: one row a line; from 768 two; from 1024 a grid of four. */
  .te__grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Every card in a line as tall as the tallest. */
  .te__grid > li {
    display: grid;
    min-inline-size: 0;
  }

  @media (--breakpoint-md) {
    .te__grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (--breakpoint-lg) {
    .te__grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: var(--space-4);
    }
  }

  .te__none {
    display: grid;
    justify-items: start;
    gap: var(--space-3);
  }

  .te__empty {
    margin: 0;
    color: var(--color-text-secondary);
  }
</style>
