<!--
  @component Explore, once its shelves are in. One page for everything and for
  each kind (`/explore`, `/watch`, `/listen`, `/read`): what is chosen is in
  the address, and everything here is worked out from what the browser holds,
  so a choice asks the server nothing.

  Nothing chosen: rows. A kind, or anything chosen: a list. `?topics=1`: every
  topic. Eight pieces or fewer: no rows and no filter, one stream with each of
  them hanging from it.
-->
<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { type PlaybackProgress, progressCollection, useLiveQuery } from '$lib/collections';
  import { KIND_SEARCH } from '$lib/components/layout/ActionBar/action-bar';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import type { PieceType } from '$lib/kinds/filters';
  import { FEW } from '$lib/kinds/view';
  import { reducedMotion } from '$lib/motion/view-transition';
  import type { ExploreData, ExploreShelves } from '$lib/org-copy/views/explore';
  import { makersOf } from '$lib/topics/page';
  import * as m from '$paraglide/messages';
  import { closesUp } from '../filter/close-up.svelte';
  import { createFilter } from '../filter/filter.svelte';
  import Filters from '../filter/Filters.svelte';
  import Failed from '../parts/Failed.svelte';
  import { HOLDS_NOTHING } from '../piece';
  import { countOf } from '../say';
  import { whereOf } from './been';
  import { addressOf, isList, isLoose, narrowedBy, readChosen, stays, waysOf, widened } from './choose';
  import Find from './Find.svelte';
  import { type Choosing, groupsOf, KINDS, nameOf, takenOf } from './groups';
  import { landed } from './landed.svelte';
  import List from './List.svelte';
  import { isNarrow } from './measure';
  import { followed, leading, rowsOf, waysIn } from './order';
  import Rows from './Rows.svelte';
  import Stream from './Stream.svelte';
  import Top from './Top.svelte';
  import Topics from './Topics.svelte';
  import { whichWay } from './which-way.svelte';

  interface Props {
    shelves: ExploreShelves;
    data: ExploreData;
    /** The kind whose place this is; null for everything. */
    kind: PieceType | null;
    org: { id: string; slug: string; name: string };
    again: () => void;
  }

  const { shelves, data, kind, org, again }: Props = $props();

  // ── What there is ───────────────────────────────────────────────────
  const unread = $derived(KINDS.filter((one) => !shelves.kinds[one].ok));
  const pieces = $derived(
    KINDS.flatMap((one) => {
      const read = shelves.kinds[one];
      return read.ok ? read.pieces : [];
    })
  );
  const counts = $derived(
    Object.fromEntries(
      KINDS.map((one) => {
        const read = shelves.kinds[one];
        return [one, read.ok ? read.pieces.length : 0];
      })
    ) as Record<PieceType, number>
  );
  const partly = $derived(
    KINDS.some((one) => {
      const read = shelves.kinds[one];
      return !read.ok || read.capped;
    })
  );
  const topics = $derived(shelves.topics.ok ? shelves.topics.value : []);
  const access = $derived(shelves.access);
  const ways = $derived(waysIn(topics, pieces, partly));

  // ── Where they are ──────────────────────────────────────────────────
  const progress = useLiveQuery((q) => q.from({ item: progressCollection }), undefined, {
    ssrData: [] as PlaybackProgress[],
  });
  const underWay = landed(() => data.underWay);
  const where = $derived(
    whereOf(underWay.now?.ok ? underWay.now.value : [], (progress.data ?? []) as PlaybackProgress[])
  );
  const isOpen = $derived.by(() => {
    const holds = access.ok ? access.value : HOLDS_NOTHING;
    const open = new Set(pieces.filter((piece) => waysOf(piece, holds)[0] === 'open').map(({ id }) => id));
    return ({ id }: { id: string }) => open.has(id);
  });
  const lead = $derived(leading(ways, where));

  // ── What is chosen ──────────────────────────────────────────────────
  const chosen = $derived(readChosen(page.url.searchParams, kind));
  const asList = $derived(isList(chosen));
  const asTopics = $derived(chosen.topics && !asList && ways.length > 0);
  const choosing: Choosing = $derived({
    chosen,
    pieces,
    ground: { access, topics },
    topics: ways.map(({ slug, topic }) => ({ slug, name: topic.name })),
    makers: makersOf(pieces, shelves.people).filter(({ name }) => name),
    org: org.name,
  });
  const found = $derived(asList ? pieces.filter(stays(chosen, choosing.ground)) : []);
  const taken = $derived(takenOf(choosing));
  const name = $derived(nameOf(choosing));
  /** What the finding line already marks is not said again over the list. */
  const over = $derived(
    taken.filter(
      ({ key }) => !(key === 'who' && chosen.who === 'open') && !(key === 'ord' && chosen.ord === 'az' && filter.wide)
    )
  );

  /** So little that one stream holds it all. */
  const small = $derived(pieces.length > 0 && pieces.length <= 8 && unread.length === 0 && !asList);
  /** Of this kind, before anything is chosen: with next to nothing there is nothing to sort. */
  const ofKind = $derived(kind ? counts[kind] : pieces.length);
  const sorts = $derived(ofKind >= FEW || taken.length > 0);
  const whole = $derived(kind ? shelves.kinds[kind] : null);
  const capped = $derived(whole?.ok && whole.capped ? whole.pieces.length : null);

  const filter = createFilter('explore');
  const groups = $derived(sorts ? groupsOf(choosing) : []);
  const what = $derived(countOf(kind ?? 'thing', asList ? found.length : pieces.length, { figures: true }));

  const FAILED = {
    video: m.drawn_explore_films_failed,
    audio: m.drawn_explore_recordings_failed,
    written: m.drawn_explore_reads_failed,
  };
  const EMPTY = { video: m.kind_empty_video, audio: m.kind_empty_audio, written: m.kind_empty_written };
  const SEARCH = {
    video: m.drawn_explore_search_films,
    audio: KIND_SEARCH.audio,
    written: m.drawn_explore_search_reads,
  };

  claimBarTools(() => ({
    label: m.frame_kinds(),
    jumps: [],
    current: null,
    searchLabel: kind
      ? SEARCH[kind]()
      : chosen.topic && ways.some(({ slug }) => slug === chosen.topic)
        ? m.topic_search({ topic: name })
        : null,
  }));

  // ── Where the page stands ───────────────────────────────────────────
  let top = $state<HTMLElement | null>(null);
  let line = $state<HTMLElement | null>(null);
  let host = $state<HTMLElement | null>(null);
  let stuck = $state(false);
  closesUp(
    () => host,
    () => page.url.pathname + page.url.search
  );

  $effect(() => {
    if (!top) return;
    const seen = new IntersectionObserver(([entry]) => {
      stuck = !!entry && !entry.isIntersecting && entry.boundingClientRect.top < 0;
    });
    seen.observe(top);
    return () => seen.disconnect();
  });

  /** What was chosen comes into sight: up to just under the bar on a phone. Never as Back is pressed, nor as the page is opened. */
  function toTheList() {
    if (!top) return;
    const narrow = isNarrow();
    const bar = narrow ? (document.querySelector<HTMLElement>('.dr-bar')?.offsetHeight ?? 0) : 0;
    const at = window.scrollY + top.getBoundingClientRect().bottom - bar;
    const under = (narrow || asTopics) && (asList || asTopics) && window.scrollY < at - 30;
    if (under) window.scrollTo({ top: at, behavior: reducedMotion() ? 'instant' : 'smooth' });
    else if (window.scrollY > at) window.scrollTo({ top: at, behavior: 'instant' });
  }
  let waits = false;
  afterNavigate(({ type }) => {
    if (type === 'enter' || type === 'popstate') return;
    // The page does not move under a sheet: it is there when the sheet goes.
    if (filter.sheet) waits = true;
    else toTheList();
  });
  $effect(() => {
    if (filter.sheet || !waits) return;
    waits = false;
    toTheList();
  });

  const way = whichWay();
  /** Said as a list changes, and not as the page opens. */
  let told = $state('');
  let first = true;
  $effect(() => {
    const words = asList ? `${name}: ${what}` : '';
    if (first) first = false;
    else told = words;
  });
</script>

{#snippet failures()}
  {#if unread.length === KINDS.length}
    <Failed say={m.drawn_pieces_failed()} onagain={again} />
  {:else}
    {#each unread as one (one)}<Failed say={FAILED[one]()} onagain={again} />{/each}
  {/if}
  {#if !shelves.topics.ok}<Failed say={m.drawn_topics_failed()} onagain={again} />{/if}
{/snippet}

{#if small && !asTopics}
  <Stream title={way.words} {pieces} {isOpen} {org} {access} {where}>
    {#snippet foot()}<section class="tp-e dr-wrap"><p>{m.drawn_explore_last()}</p></section>{/snippet}
  </Stream>
{:else}
  <Top
    ways={lead}
    share={lead.map((topic) => followed(topic.pieces, where))}
    topics={ways.length}
    listed={asTopics}
    {counts}
    open={access.ok ? pieces.filter(isOpen).length : null}
    bind:root={top}
  />
  {#if sorts}<Find of={choosing} {filter} {stuck} bind:root={line} />{/if}
  <div class="dr-wrap xp-b">
    <Filters
      {filter}
      {groups}
      clear={narrowedBy(chosen).length > 0 ? addressOf(widened(chosen)) : null}
      show={asList && found.length === 0 ? m.drawn_explore_none_short() : m.kind_show_results({ what })}
      some={!asList || found.length > 0}
      {line}
    >
      <div class="xp-l" bind:this={host}>
        {#if kind && !shelves.kinds[kind].ok}
          <section class="xp-r"><h2>{name}</h2><Failed say={FAILED[kind]()} onagain={again} /></section>
        {:else if kind && counts[kind] === 0}
          <section class="xp-r"><h2>{name}</h2><p class="xp-no">{EMPTY[kind]()}</p></section>
        {:else if asList}
          {#if !kind}{@render failures()}{/if}
          <List of={choosing} {name} {found} taken={over} {isOpen} {org} {access} {where} {capped} />
        {:else if asTopics}
          <Topics {ways} {where} />
        {:else}
          {@render failures()}
          {#if pieces.length > 0}
            {@const rows = rowsOf(pieces, lead, isOpen, where)}
            <Rows
              rows={{ ...rows, loose: rows.loose.filter((piece) => isLoose(piece, topics)) }}
              portals={data.portals}
              yours={data.yours}
              {org}
              {access}
              {where}
              {again}
            />
          {:else if unread.length === 0}
            <p class="xp-no">{m.drawn_empty()}</p>
          {/if}
        {/if}
      </div>
    </Filters>
  </div>
{/if}
<p class="hid" role="status">{told}</p>
