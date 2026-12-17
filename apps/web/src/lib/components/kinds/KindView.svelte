<!--
  @component KindView

  Watch, Listen or Read, for someone inside (Org Home epic 6,
  Codex-4mxee.6.1; prototype H, kit/topics.js `tshelf=pane`, round 5c,
  decided 2026-11-27): the kind as a shelf per topic, in the curator's order.

  - Wide (1280 and up): the side panel holds every topic of the kind and the
    filters (Who can play it, Length, Order). The counts follow the filters,
    the topic in view is marked as you scroll, and a tap goes to its shelf.
  - Narrower: ONE pinned row under the top: Filters at its start, then Open
    to me and the topics, sliding sideways inside the row (the page never
    scrolls sideways). A topic chip filters the page in place.
  - Under six pieces the kind is one grid: nothing to sort, no panel.

  The filters and the topic live in the address (`?who=`, `?len=`, `?ord=`,
  `?topic=`), written through `$lib/utils/filter-url`, so Back steps out of
  a topic and a link keeps what it shows. They never re-run the load: every
  count comes from the one list it read.

  A failed read keeps its box and says so; "nothing here" is only ever said
  of a kind that really has nothing.
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { tick } from 'svelte';
  import { KIND_SEARCH } from '$lib/components/layout/ActionBar/action-bar';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import { SlidersIcon } from '$lib/components/ui/Icon';
  import {
    FILTER_DEFAULTS,
    type FilterContext,
    type Filters,
    filtersOn,
    filtersPatch,
    NO_FILTERS,
    openToggle,
    type PieceType,
    readFilters,
    refine,
    whoOf,
  } from '$lib/kinds/filters';
  import {
    GRID_PAGE,
    LONG_TOPIC_LIST,
    LOOSE,
    layoutOf,
    nextPage,
    topicCounts,
  } from '$lib/kinds/view';
  import type { KindViewData } from '$lib/org-copy/sets';
  import { applyFilterPatch } from '$lib/utils/filter-url';
  import { cappedSizes, getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import KindFilterGroups from './KindFilterGroups.svelte';
  import KindFilterSheet from './KindFilterSheet.svelte';
  import KindShelf from './KindShelf.svelte';
  import KindTopicSheet from './KindTopicSheet.svelte';
  import PieceCard from './PieceCard.svelte';

  interface Props {
    data: KindViewData;
    orgSlug: string;
    /** A topic's own page, for a shelf's heading (6.2); none until it exists. */
    topicHref?: ((slug: string) => string) | null;
    /** Read the kind again after a failed read (Codex-4mxee.10.9); none, and the box only says so. */
    onRetry?: () => Promise<unknown>;
  }

  const { data, orgSlug, topicHref = null, onRetry }: Props = $props();
  let retrying = $state(false);
  async function retry() {
    if (!onRetry || retrying) return;
    retrying = true;
    try {
      await onRetry();
    } finally {
      retrying = false;
    }
  }

  const TITLE: Record<PieceType, () => string> = {
    video: m.frame_kind_watch,
    audio: m.frame_kind_listen,
    written: m.frame_kind_read,
  };
  const COUNT: Record<PieceType, (n: number) => string> = {
    video: (n) => (n === 1 ? m.kind_count_video_one() : m.kind_count_video_other({ count: String(n) })),
    audio: (n) => (n === 1 ? m.kind_count_audio_one() : m.kind_count_audio_other({ count: String(n) })),
    written: (n) =>
      n === 1 ? m.kind_count_written_one() : m.kind_count_written_other({ count: String(n) }),
  };
  const EMPTY: Record<PieceType, () => string> = {
    video: m.kind_empty_video,
    audio: m.kind_empty_audio,
    written: m.kind_empty_written,
  };
  const MORE: Record<PieceType, () => string> = {
    video: m.kind_more_video,
    audio: m.kind_more_audio,
    written: m.kind_more_written,
  };

  const countWord = (n: number) => COUNT[data.type](n);
  /** "12 of 30 videos" with a filter that leaves fewer, else "30 videos". */
  const ofWord = (n: number, of: number) =>
    n === of ? countWord(of) : m.kind_count_of({ n: String(n), all: countWord(of) });

  const pieces = $derived(data.read.ok ? data.read.pieces : []);
  const ctx = $derived<FilterContext>({ access: data.access, split: data.type });
  const filters = $derived(readFilters(page.url.searchParams));
  const active = $derived(page.url.searchParams.get('topic'));
  // A page of a grid, then a page more; back to one page on any change.
  let show = $state(GRID_PAGE);
  const layout = $derived(
    layoutOf({ pieces, topics: data.topics, filters, ctx, active, show })
  );
  const counts = $derived(topicCounts(pieces, data.topics, filters, ctx));
  const refined = $derived(refine(pieces, filters, ctx));
  const tools = $derived(layout.mode === 'grid' || layout.mode === 'shelves');
  const open = $derived(openToggle(pieces, filters, ctx));
  const on = $derived(filtersOn(filters));
  const pickedTopic = $derived(layout.mode === 'grid' ? (layout.topic?.slug ?? null) : null);

  const sub = $derived.by(() => {
    const all = countWord(pieces.length);
    if (!data.access.ok || pieces.length === 0) return all;
    const access = data.access.value;
    const playable = pieces.filter((piece) => whoOf(piece, access) === 'open').length;
    return playable === pieces.length
      ? all
      : m.kind_sub_open({ all, open: String(playable) });
  });

  let sheetOpen = $state(false);
  let topicSheetOpen = $state(false);
  const panelId = $props.id();

  const pickedName = $derived(
    pickedTopic ? (counts.find((c) => c.topic.slug === pickedTopic)?.topic.name ?? null) : null
  );

  // THE BAR (prototype H, kit/side.js `toolsHtml`): from 1024 to 1279, where
  // the side panel is not, Topic and Filters ride in the action bar beside
  // Watch, Listen and Read, in place of the pinned row; from 1280 the panel
  // holds them and the bar centres beside it.
  claimBarTools(() => ({
    label: m.kind_panel_label(),
    jumps: [],
    current: null,
    // Named for its place, as H's (kit/side.js `SCOPE`): "Search videos".
    searchLabel: KIND_SEARCH[data.type](),
    pane: tools,
    actions: tools
      ? [
          ...(counts.length > 1
            ? [
                {
                  id: 'topics',
                  label: pickedName ?? m.kind_all_topics(),
                  icon: 'topics' as const,
                  open: topicSheetOpen,
                  onclick: () => (topicSheetOpen = true),
                },
              ]
            : []),
          {
            id: 'filters',
            label: m.kind_filters(),
            ariaLabel: on ? m.kind_filters_on({ count: String(on) }) : m.kind_filters(),
            icon: 'filters' as const,
            count: on,
            open: sheetOpen,
            onclick: () => (sheetOpen = true),
          },
        ]
      : [],
  }));

  /** Reduce Motion: every scroll is instant. */
  const instant = () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function navigate(patch: Record<string, string | null>, push = false) {
    show = GRID_PAGE;
    const next = applyFilterPatch(new URL(page.url), patch, FILTER_DEFAULTS);
    return goto(next, { replaceState: !push, noScroll: true, keepFocus: true });
  }

  function setFilters(next: Filters) {
    void navigate(filtersPatch(next));
  }

  let top = $state<HTMLElement | null>(null);
  /** A topic picked (See all, a chip, the panel in a grid): Back steps out of it. */
  async function pickTopic(slug: string | null) {
    await navigate({ topic: slug }, true);
    await tick();
    top?.scrollIntoView({ block: 'start', behavior: instant() ? 'auto' : 'smooth' });
    top?.querySelector<HTMLElement>('h1, h2')?.focus({ preventScroll: true });
  }

  /** On the shelves, a topic in the panel goes to its shelf. */
  function jumpTo(slug: string) {
    const shelf = document.getElementById(`kind-shelf-${slug}`);
    if (!shelf) return;
    shelf.scrollIntoView({ block: 'start', behavior: instant() ? 'auto' : 'smooth' });
    shelf.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }

  let grid = $state<HTMLElement | null>(null);
  async function showMore(left: number) {
    const before = layout.mode === 'grid' ? layout.shown.length : 0;
    show = before + nextPage(left);
    await tick();
    // The focus moves to the first new one.
    grid?.children.item(before)?.querySelector<HTMLElement>('a, button')?.focus();
  }

  // The topic in view, marked in the panel: the last shelf whose top has come
  // a third of the way down the screen. A handful of rectangles, on scroll.
  let current = $state<string | null>(null);
  $effect(() => {
    if (layout.mode !== 'shelves') return;
    let frame = 0;
    const spy = () => {
      frame = 0;
      const shelves = document.querySelectorAll<HTMLElement>('[data-shelf]');
      const line = window.innerHeight * 0.35;
      let now: string | null = shelves.item(0)?.dataset.shelf ?? null;
      for (const shelf of shelves) {
        if (shelf.getBoundingClientRect().top <= line) now = shelf.dataset.shelf ?? now;
      }
      current = now || null;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(spy);
    };
    spy();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  });

  // The pinned row keeps the chosen chip in view, inside itself (a script
  // scroll of the row: it has no snap to fight it, and never scrolls the page).
  let row = $state<HTMLElement | null>(null);
  $effect(() => {
    const chip = row?.querySelector<HTMLElement>(`[data-topic-chip="${pickedTopic ?? ''}"]`);
    if (!row || !chip) return;
    const left = chip.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + chip.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: Math.max(0, left - row.clientWidth / 4), behavior: 'auto' });
    }
  });

  // A client-only mark: hydrated, its handlers live (e2e waits for it).
  let ready = $state(false);
  $effect(() => {
    ready = true;
  });

  const initialOf = (name: string) => (Array.from(name.trim())[0] ?? '').toUpperCase();
  const gridSizes = cappedSizes(45, '20rem');
</script>

{#snippet dot(topic: { name: string; coverImageUrl?: string | null })}
  <span class="kv-dot" aria-hidden="true">
    {#if topic.coverImageUrl}
      <img src={getThumbnailUrl(topic.coverImageUrl, 'sm')} alt="" loading="lazy" decoding="async" />
    {:else}
      {initialOf(topic.name)}
    {/if}
  </span>
{/snippet}

{#snippet clearLine()}
  <div class="kv-none">
    <p class="kv-empty">{m.kind_none_match()}</p>
    <button type="button" class="kv-more" onclick={() => setFilters(NO_FILTERS)}>
      {m.kind_clear_filters()}
    </button>
  </div>
{/snippet}

<div
  class="kv"
  data-kind-view={data.kind}
  data-mode={layout.mode}
  data-tools={tools ? '' : undefined}
  data-ready={ready ? '' : undefined}
  bind:this={top}
>
  <header class="kv-head">
    <h1 class="kv-title" tabindex="-1">{TITLE[data.type]()}</h1>
    {#if data.read.ok}
      <p class="kv-line">
        {sub}{#if data.read.capped}{' '}{m.kind_capped({ count: String(pieces.length) })}{/if}
      </p>
    {/if}
  </header>

  {#if tools}
    <div class="kv-row" data-kind-row>
      <button
        type="button"
        class="kv-chip kv-chip--filters"
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
        aria-label={on ? m.kind_filters_on({ count: String(on) }) : m.kind_filters()}
        onclick={() => (sheetOpen = true)}
      >
        <SlidersIcon size={16} />
        <span class="kv-chip__words">{m.kind_filters()}</span>
        {#if on}<b class="kv-badge">{on}</b>{/if}
      </button>
      <div class="kv-row__chips" role="group" aria-label={m.kind_topics()} bind:this={row}>
        {#if open}
          <button
            type="button"
            class="kv-chip"
            data-open-toggle
            aria-pressed={filters.who === 'open'}
            onclick={() => setFilters({ ...filters, who: filters.who === 'open' ? null : 'open' })}
          >
            <span>{m.kind_who_open()}</span><b class="kv-n">{open.count}</b>
          </button>
          <span class="kv-row__gap" aria-hidden="true"></span>
        {/if}
        {#if counts.length > 1}
          <button
            type="button"
            class="kv-chip"
            data-topic-chip=""
            aria-pressed={pickedTopic === null}
            onclick={() => pickTopic(null)}
          >
            <span>{m.kind_all_topics()}</span><b class="kv-n">{refined.length}</b>
          </button>
          {#each counts as count (count.topic.slug)}
            <button
              type="button"
              class="kv-chip"
              data-topic-chip={count.topic.slug}
              aria-pressed={pickedTopic === count.topic.slug}
              disabled={count.n === 0 && pickedTopic !== count.topic.slug}
              onclick={() => pickTopic(pickedTopic === count.topic.slug ? null : count.topic.slug)}
            >
              {@render dot(count.topic)}
              <span class="kv-chip__name">{count.topic.name}</span><b class="kv-n">{count.n}</b>
            </button>
          {/each}
        {/if}
      </div>
    </div>
  {/if}

  <div class="kv-body">
    <div class="kv-main">
      {#if !data.read.ok}
        <div class="kv-failed" role="status">
          <p>{m.kind_failed()}</p>
          {#if onRetry}
            <button type="button" class="kv-more" onclick={retry} disabled={retrying} aria-busy={retrying}>
              {m.kind_failed_retry()}
            </button>
          {/if}
        </div>
      {:else if layout.mode === 'empty'}
        <p class="kv-empty">{EMPTY[data.type]()}</p>
      {:else if layout.mode === 'few'}
        <ul class="kv-grid" data-cover={data.type}>
          {#each layout.pieces as piece (piece.id)}
            <li><PieceCard {piece} access={data.access} {orgSlug} sizes={gridSizes} /></li>
          {/each}
        </ul>
      {:else if layout.mode === 'grid'}
        {@const name = layout.topic?.name ?? (active === LOOSE ? MORE[data.type]() : null)}
        <section class="kv-topic" aria-labelledby="{panelId}-grid">
          {#if layout.back}
            <p class="kv-back">
              <button type="button" class="kv-more" onclick={() => pickTopic(null)}>
                {m.kind_all_topics()}
              </button>
            </p>
          {/if}
          {#if name}
            <h2 class="kv-topic__name" id="{panelId}-grid" tabindex="-1">
              {#if layout.topic && topicHref}
                <a
                  class="kv-topic__link"
                  href={topicHref(layout.topic.slug)}
                  data-topic-way={layout.topic.slug}>{name}</a
                >
              {:else}
                {name}
              {/if}
            </h2>
            <p class="kv-line">
              {#if layout.topic?.description}{layout.topic.description}{' '}{/if}{ofWord(layout.pieces.length, layout.of)}
            </p>
          {/if}
          {#if layout.shown.length > 0}
            <ul class="kv-grid" data-cover={data.type} bind:this={grid}>
              {#each layout.shown as piece (piece.id)}
                <li><PieceCard {piece} access={data.access} {orgSlug} sizes={gridSizes} /></li>
              {/each}
            </ul>
            {#if layout.left > 0}
              <p class="kv-pager">
                <span>{m.kind_showing({ shown: String(layout.shown.length), all: String(layout.pieces.length) })}</span>
                <button type="button" class="kv-more" onclick={() => showMore(layout.left)}>
                  {m.kind_show_more({ count: String(nextPage(layout.left)) })}
                </button>
              </p>
            {/if}
          {:else}
            {@render clearLine()}
          {/if}
        </section>
      {:else}
        {#if layout.shelves.length === 0 && layout.loose.length === 0}
          {@render clearLine()}
        {/if}
        {#each layout.shelves as shelf (shelf.topic.slug)}
          <KindShelf
            topic={shelf.topic}
            title={shelf.topic.name}
            pieces={shelf.pieces}
            count={ofWord(shelf.n, shelf.of)}
            type={data.type}
            access={data.access}
            {orgSlug}
            href={topicHref ? topicHref(shelf.topic.slug) : null}
            anchor="kind-shelf-{shelf.topic.slug}"
            onSeeAll={() => pickTopic(shelf.topic.slug)}
          />
        {/each}
        {#if layout.loose.length > 0}
          <KindShelf
            topic={null}
            title={MORE[data.type]()}
            pieces={layout.loose}
            count={countWord(layout.loose.length)}
            type={data.type}
            access={data.access}
            {orgSlug}
            anchor="kind-shelf-{LOOSE}"
            onSeeAll={() => pickTopic(LOOSE)}
          />
        {/if}
      {/if}
    </div>

    {#if tools}
      <aside class="kv-panel" data-kind-panel aria-label={m.kind_panel_label()}>
        {#if counts.length > 0}
          <section class="kv-part" aria-labelledby="{panelId}-topics">
            <header class="kv-part__head">
              <h2 class="kv-part__h" id="{panelId}-topics">{m.kind_topics()}</h2>
              <span class="kv-part__n">
                {counts.length === 1 ? m.kind_topics_one() : m.kind_topics_other({ count: String(counts.length) })}
              </span>
            </header>
            <ul class="kv-topics" data-cols={counts.length > LONG_TOPIC_LIST ? '2' : undefined}>
              {#if pickedTopic && counts.length > 1}
                <li class="kv-topics__wide">
                  <button type="button" class="kv-topic-item" onclick={() => pickTopic(null)}>
                    <span>{m.kind_all_topics()}</span><b class="kv-n">{refined.length}</b>
                  </button>
                </li>
              {/if}
              {#each counts as count (count.topic.slug)}
                {@const here = layout.mode === 'grid' ? pickedTopic === count.topic.slug : current === count.topic.slug}
                <li>
                  <button
                    type="button"
                    class="kv-topic-item"
                    aria-current={here ? 'true' : undefined}
                    disabled={count.n === 0}
                    onclick={() =>
                      layout.mode === 'grid' ? pickTopic(count.topic.slug) : jumpTo(count.topic.slug)}
                  >
                    {@render dot(count.topic)}
                    <span class="kv-topic-item__name">{count.topic.name}</span>
                    <b class="kv-n">{count.n}</b>
                  </button>
                </li>
              {/each}
            </ul>
          </section>
        {/if}
        <section class="kv-part" aria-labelledby="{panelId}-filters">
          <header class="kv-part__head">
            <h2 class="kv-part__h" id="{panelId}-filters">{m.kind_filters()}</h2>
            {#if on}
              <button type="button" class="kv-more" onclick={() => setFilters(NO_FILTERS)}>{m.kind_clear()}</button>
            {/if}
          </header>
          <p class="kv-part__sum" aria-live="polite">{ofWord(refined.length, pieces.length)}</p>
          <KindFilterGroups {pieces} {filters} {ctx} onchange={setFilters} id="{panelId}-f" />
        </section>
      </aside>
    {/if}
  </div>
</div>

{#if tools}
  <KindTopicSheet
    open={topicSheetOpen}
    onOpenChange={(next) => (topicSheetOpen = next)}
    {counts}
    all={refined.length}
    picked={pickedTopic}
    onpick={(slug) => pickTopic(slug)}
  />
  <KindFilterSheet
    open={sheetOpen}
    onOpenChange={(next) => (sheetOpen = next)}
    {pieces}
    {filters}
    {ctx}
    onchange={setFilters}
    {countWord}
  />
{/if}

<style>
  /* The frame's page column, as For you and Explore draw it. */
  .kv {
    --_top: var(--space-8);
    --_gutter: var(--space-8);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-6);
    inline-size: 100%;
    max-inline-size: var(--container-max);
    min-inline-size: 0;
    margin-inline: auto;
    padding: var(--_top) var(--_gutter) var(--space-16);
  }

  @media (--below-md) {
    .kv {
      --_top: var(--space-6);
      --_gutter: var(--space-4);
      padding-block-end: var(--space-12);
    }
  }

  /* The kind and how many, on one line (prototype H: "Watch 10 videos."). */
  .kv-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-1) var(--space-3);
  }

  .kv-title {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    line-height: var(--leading-tight);
  }

  .kv-head .kv-line {
    font-size: var(--text-sm);
  }

  /* On the phone's frame the dock's kinds name the view: the page opens on
     its pinned row (prototype H). The heading stays for a screen reader. */
  @media (--below-lg) {
    .kv-head {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }

  .kv-title:focus,
  .kv-topic__name:focus {
    outline: none;
  }

  .kv-line {
    margin: 0;
    color: var(--color-text-secondary);
  }

  /* ── The pinned row (the phone's frame, under 1024) ──────────────── */
  .kv-row {
    /* The ink's opposite lightness mixed into the ground (TopicBar's glass):
       a surface on the far side of the ink, at any brand lightness. */
    --_glass: color-mix(
      in oklch,
      var(--color-background) calc(var(--opacity-70) * 100%),
      oklch(from var(--color-text) calc(1 - l) 0 0)
    );

    position: sticky;
    inset-block-start: 0;
    z-index: var(--z-sticky);
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-inline-size: 0;
    padding: var(--space-2);
    border: var(--border-width) var(--border-style)
      color-mix(in oklch, var(--color-text) calc(var(--opacity-10) * 100%), transparent);
    border-radius: var(--radius-lg);
    background: color-mix(in oklch, var(--_glass) calc(var(--opacity-80) * 100%), transparent);
    -webkit-backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    box-shadow: var(--shadow-sm);
  }

  /* The chips slide inside the row; the page never scrolls sideways. Native
     scrolling: touch drags it, and nothing snaps under a script scroll. */
  .kv-row__chips {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--space-2);
    min-inline-size: 0;
    overflow-x: auto;
    overscroll-behavior-inline: contain;
    scrollbar-width: none;
    padding-inline-end: var(--space-8);
    -webkit-mask-image: linear-gradient(to right, black calc(100% - var(--space-8)), transparent);
    mask-image: linear-gradient(to right, black calc(100% - var(--space-8)), transparent);
  }

  .kv-row__chips::-webkit-scrollbar {
    display: none;
  }

  /* Under the phone's top bar, edge to edge behind a hairline, in the top
     bar's glass (prototype H, kit/topics.css `.tp-sbar`). */
  @media (--below-lg) {
    .kv-row {
      inset-block-start: var(--frame-top-h, 0px);
      margin-inline: calc(-1 * var(--_gutter));
      margin-block-start: calc(-1 * var(--_top));
      padding: var(--space-2) var(--_gutter);
      border: 0;
      border-block-end: var(--border-width) var(--border-style) var(--color-border);
      border-radius: 0;
      background: color-mix(in oklab, var(--color-background) 84%, transparent);
      box-shadow: none;
    }
  }

  /* A phone: Filters is its icon alone (its name stays for a screen reader). */
  @media (--below-sm) {
    .kv-chip--filters {
      padding-inline: var(--space-2);
    }

    .kv-chip__words {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }

  .kv-row__gap {
    flex: none;
    inline-size: var(--border-width);
    block-size: var(--space-6);
    background: var(--color-border);
  }

  .kv-chip {
    flex: none;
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
    white-space: nowrap;
    cursor: pointer;
  }

  .kv-chip[aria-pressed='true'] {
    border-color: var(--color-interactive);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
  }

  .kv-chip:disabled {
    opacity: var(--opacity-50);
    cursor: default;
  }

  .kv-chip:focus-visible,
  .kv-more:focus-visible,
  .kv-topic-item:focus-visible,
  .kv-topic__link:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .kv-chip__name {
    max-inline-size: var(--space-48);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .kv-badge {
    display: grid;
    place-items: center;
    min-inline-size: var(--space-5);
    block-size: var(--space-5);
    border-radius: var(--radius-full);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
    font-size: var(--text-xs);
  }

  .kv-n {
    font-weight: var(--font-semibold);
    font-variant-numeric: tabular-nums;
  }

  .kv-dot {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--space-6);
    block-size: var(--space-6);
    overflow: clip;
    border-radius: var(--radius-full);
    background: color-mix(in oklab, var(--color-brand-primary) calc(var(--opacity-20) * 100%), var(--color-surface));
    color: var(--color-text);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
  }

  .kv-dot img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  /* ── The page and the side panel ─────────────────────────────────── */
  .kv-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-8);
    align-items: start;
  }

  /* One column that never grows past the page: a shelf's own min-content
     (its whole row of cards) would otherwise widen an auto track. */
  .kv-main {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-10);
    min-inline-size: 0;
  }

  .kv-panel {
    display: none;
  }

  /* From 1024 the action bar holds Topic and Filters (to 1279), then the
     side panel (prototype H, the owner's pick for 1024 to 1279). */
  @media (--breakpoint-lg) {
    .kv[data-tools] .kv-row {
      display: none;
    }
  }

  /* THE SIDE PANEL, from 1280: a full-height column against the page's
     right edge, behind a rule, on the page's surface (prototype H,
     kit/app.css `.ap-pane`). It spans the view's rows and sticks at the
     top, so it runs from the top of the window as you scroll. */
  @media (--breakpoint-xl) {
    .kv[data-tools] {
      grid-template-columns: minmax(0, 1fr) var(--container-drawer);
      column-gap: var(--space-8);
      max-inline-size: none;
      padding-inline-end: 0;
    }

    .kv[data-tools] .kv-body {
      display: contents;
    }

    .kv[data-tools] .kv-main {
      grid-column: 1;
    }

    .kv-panel {
      grid-column: 2;
      grid-row: 1 / span 2;
      align-self: start;
      position: sticky;
      inset-block-start: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      block-size: 100dvh;
      margin-block-start: calc(-1 * var(--_top));
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: var(--space-4) var(--space-3) var(--space-16);
      border-inline-start: var(--border-width) var(--border-style) var(--color-border);
      background: var(--color-surface);
    }

    .kv-panel .kv-part + .kv-part {
      padding-block-start: var(--space-4);
      border-block-start: var(--border-width) var(--border-style) var(--color-border);
    }
  }

  .kv-part {
    display: grid;
    gap: var(--space-3);
  }

  .kv-part__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .kv-part__h {
    margin: 0;
    color: var(--color-text);
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
  }

  .kv-part__n,
  .kv-part__sum {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .kv-topics {
    display: grid;
    gap: var(--space-0-5);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Past twelve topics, two columns: every one stays in view (round 5c). */
  .kv-topics[data-cols='2'] {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .kv-topics__wide {
    grid-column: 1 / -1;
  }

  .kv-topic-item {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    inline-size: 100%;
    min-block-size: var(--space-10);
    padding-inline: var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    text-align: start;
    cursor: pointer;
  }

  .kv-topic-item:hover:not(:disabled) {
    background: var(--color-surface-secondary);
  }

  /* The topic in view: the brand's tint and a bar at its edge. */
  .kv-topic-item[aria-current='true'] {
    background: color-mix(in oklab, var(--color-interactive) calc(var(--opacity-10) * 100%), transparent);
    box-shadow: inset var(--border-width-thick) 0 0 var(--color-interactive);
    color: var(--color-link);
  }

  .kv-topic-item .kv-dot {
    border-radius: var(--radius-sm);
  }

  .kv-topic-item:disabled {
    opacity: var(--opacity-50);
    cursor: default;
  }

  .kv-topic-item__name {
    flex: 1;
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* ── Grids, the pager, the empty and failed states ───────────────── */
  .kv-topic {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-3);
  }

  .kv-topic__name {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    line-height: var(--leading-tight);
    overflow-wrap: anywhere;
  }

  .kv-topic__link {
    color: inherit;
    text-decoration: none;
  }

  .kv-topic__link:hover {
    text-decoration: underline;
    text-underline-offset: var(--space-1);
  }

  .kv-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-6) var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  @media (--breakpoint-md) {
    .kv-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (--breakpoint-xl) {
    .kv-grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }

    .kv-grid[data-cover='audio'] {
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
  }

  /* A recording's cover is square (prototype H, kit/blocks.css
     `[data-cover='square']`): one kind to a grid, so one card size. */
  .kv-grid[data-cover='audio'] :global(.sc) {
    --card-cover-ratio: 1 / 1;
  }

  .kv-back {
    margin: 0;
  }

  .kv-more {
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

  .kv-pager {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
  }

  .kv-none {
    display: grid;
    justify-items: start;
    gap: var(--space-3);
  }

  .kv-empty,
  .kv-failed,
  .kv-failed p {
    margin: 0;
    color: var(--color-text-secondary);
  }

  /* A failure keeps the room a list would take: no shift when it is read again. */
  .kv-failed {
    display: grid;
    align-content: start;
    justify-items: start;
    gap: var(--space-3);
    min-block-size: var(--space-48);
    padding: var(--space-6);
    border-radius: var(--radius-lg);
    background: var(--color-surface-secondary);
  }
</style>
