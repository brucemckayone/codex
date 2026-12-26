<!--
  @component Explore, for somebody who has not joined, in the drawn look. All
  there is was read once (`visitor.server.ts`), so what they choose is worked
  out here, with its counts, and the page is whole with no script. What is
  chosen is in the address, in the words today's page has for it.

  Nothing chosen: rows. Anything chosen, or typed: a list, with the portals
  that pass it too. At its end, the way in.
-->
<script module lang="ts">
  import sheet from '../styles/explore-visit.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import type { PieceType } from '$lib/kinds/filters';
  import { FEW } from '$lib/kinds/view';
  import type { ExploreShelves } from '$lib/org-copy/views/explore';
  import type { ForYouRead } from '$lib/for-you/types';
  import { reducedMotion } from '$lib/motion/view-transition';
  import { makersOf, type TopicPortal } from '$lib/topics/page';
  import * as m from '$paraglide/messages';
  import { BEEN_NOWHERE, leading, waysIn } from '../explore/order';
  import { type Chosen, narrowedBy, NOTHING, stays } from '../explore/choose';
  import { type Choosing, groupsOf, KINDS, kindsOf, kindWords, nameOf, portalsHere, takenOf } from '../explore/groups';
  import List from '../explore/List.svelte';
  import PortalCard from '../explore/PortalCard.svelte';
  import { toTheList } from '../explore/to-the-list.svelte';
  import {
    asksList,
    foundIn,
    holds,
    onceJoined,
    piecesIn,
    portalsFound,
    type MakerSays,
    readVisitor,
    saidOf,
    visitorAddress,
    visitorDoors,
    visitorRows,
  } from '../explore/visitor';
  import { visitorField } from '../explore/visitor-field.svelte';
  import VisitorCard from '../explore/VisitorCard.svelte';
  import VisitorMaker from '../explore/VisitorMaker.svelte';
  import VisitorFind from '../explore/VisitorFind.svelte';
  import VisitorRows from '../explore/VisitorRows.svelte';
  import VisitorTop from '../explore/VisitorTop.svelte';
  import { oncePainted } from '../land/after-paint';
  import type { Water } from '../water/start';
  import { closesUp } from '../filter/close-up.svelte';
  import { createFilter } from '../filter/filter.svelte';
  import Filters from '../filter/Filters.svelte';
  import { drawIn } from '../frame/draw-in.svelte';
  import Failed from '../parts/Failed.svelte';
  import { capital, countOf, numberWord } from '../say';
  import Join from '../visit/Join.svelte';
  import { doors as doorsTo } from '../visit/places';

  interface Props {
    shelves: ExploreShelves;
    portals: ForYouRead<TopicPortal[]>;
    about: Readonly<Record<string, string>>;
    makers: Readonly<Record<string, MakerSays>>;
    org: { id: string; slug: string; name: string };
    signedIn: boolean;
    /** The space sells one. */
    membership: boolean;
  }

  const { shelves, portals, about, makers, org, signedIn, membership }: Props = $props();

  // ── What there is ───────────────────────────────────────────────────
  const { people } = $derived(shelves);
  const all = $derived(piecesIn(shelves.kinds));
  const read = $derived(shelves.kinds.video.ok);
  const capped = $derived(shelves.kinds.video.ok && shelves.kinds.video.capped);
  const counts = $derived(
    Object.fromEntries(KINDS.map((kind) => [kind, all.filter((piece) => piece.contentType === kind).length])) as Record<PieceType, number>
  );
  const topics = $derived(shelves.topics.ok ? shelves.topics.value : []);
  const ways = $derived(waysIn(topics, all, capped));
  const lead = $derived(leading(ways, BEEN_NOWHERE));
  const access = $derived(shelves.access);
  /** "Free" is what opens once they have joined. */
  const joined = $derived(onceJoined(access));
  const isFree = $derived(stays({ ...NOTHING, who: 'open' }, { access: joined, topics }));
  const free = $derived(joined.ok ? all.filter(isFree) : []);

  // ── What is chosen ──────────────────────────────────────────────────
  const inAddress = $derived(readVisitor(page.url.searchParams, people));
  const field = visitorField(
    () => inAddress.q,
    (words) => visitorAddress({ ...inAddress, q: words }, people)
  );
  const chosen = $derived({ ...inAddress, q: field.words.trim() });
  const asList = $derived(asksList(chosen));
  const addressOf = (next: Chosen) => visitorAddress({ ...next, q: chosen.q }, people);
  const choosing: Choosing = $derived({
    chosen,
    pieces: chosen.q ? all.filter((piece) => holds(chosen.q, saidOf(piece, about, topics))) : all,
    all,
    ground: { access: joined, topics },
    topics: ways.map(({ slug, topic }) => ({ slug, name: topic.name })),
    // A maker is asked for by the name in their address.
    makers: makersOf(all, people).filter(({ name, username }) => name && username),
    org: org.name,
    visitor: true,
    address: addressOf,
  });
  const found = $derived(asList ? foundIn(shelves, about, chosen) : []);
  const gates = $derived(portals.ok ? portals.value : []);
  const gatesFound = $derived(asList ? portalsFound(gates, chosen) : gates);
  const doors = $derived(visitorDoors(gatesFound, access));
  const small = $derived(all.length <= 8);
  const sorts = $derived(read && (all.length >= FEW || asList));

  const words = $derived(chosen.q ? m.drawn_explore_find_for({ words: chosen.q }) : null);
  const name = $derived.by(() => {
    const rest = nameOf(choosing);
    if (!words) return rest;
    return rest === m.drawn_explore_everything() ? words : `${rest}, ${words}`;
  });
  const filter = createFilter('explore');
  /** Each once: what the line marks is not said again over the list. */
  const taken = $derived([
    ...(chosen.kind && !filter.wide
      ? [{ key: 'kind', label: kindWords(chosen.kind), href: addressOf({ ...chosen, kind: null }) }]
      : []),
    ...takenOf(choosing).filter(
      ({ key }) => !(key === 'who' && chosen.who === 'open') && !(key === 'ord' && chosen.ord === 'az' && filter.wide)
    ),
    ...(words ? [{ key: 'q', label: words, href: visitorAddress(inAddress.q ? { ...chosen, q: '' } : chosen, people) }] : []),
  ]);
  const groups = $derived.by(() => {
    if (!sorts) return [];
    const kinds = kindsOf(choosing);
    // On a wide window the kinds are in the line.
    return filter.wide || kinds.length < 2
      ? groupsOf(choosing)
      : [{ key: 'kind', title: m.drawn_filter_kind(), choices: kinds }, ...groupsOf(choosing)];
  });
  const on = $derived(narrowedBy(chosen).length + (chosen.kind && !filter.wide ? 1 : 0));
  /** The pieces, as the list's own line counts them; the portals where they are all that was found. */
  const what = $derived(
    asList && found.length === 0 && gatesFound.length > 0
      ? countOf('portal', gatesFound.length, { figures: true })
      : countOf(chosen.kind ?? 'thing', asList ? found.length : all.length, { figures: true })
  );
  const nothingFound = $derived(asList && found.length + gatesFound.length === 0);

  // ── Where the page stands ───────────────────────────────────────────
  let root = $state<HTMLElement | null>(null);
  let night = $state<HTMLElement | null>(null);
  /** No water can be drawn behind the page: the streams stand still at its top. */
  let still = $state(false);
  let water = $state.raw<Water | null>(null);
  onMount(() =>
    oncePainted(async (gone) => {
      try {
        const { startWater } = await import('../water/start');
        // They may have left while it was read.
        if (gone.aborted || !root) return undefined;
        water = startWater(root, {
          turned: () => lead.findIndex(({ slug }) => slug === chosen.topic),
          onstill: () => (still = true),
        });
      } catch (error) {
        still = true;
        throw error;
      }
      return water ?? undefined;
    })
  );
  // Something else is chosen: the water turns to it, and goes round what stands there now.
  $effect(() => {
    void page.url.search;
    water?.again();
  });
  let top = $state<HTMLElement | null>(null);
  let line = $state<HTMLElement | null>(null);
  let host = $state<HTMLElement | null>(null);
  let stuck = $state(false);
  closesUp(
    () => host,
    () => page.url.search,
    () => field.busy
  );
  toTheList({ top: () => top, chosen: () => asList, far: () => !!chosen.topic, sheet: () => filter.sheet });
  /** Seen as each comes and goes; `at` is the part of the window that counts. */
  const watch = (el: HTMLElement | null, tell: (entry: IntersectionObserverEntry) => void, at?: string) => {
    if (!el) return;
    const seen = new IntersectionObserver((entries) => entries.slice(-1).forEach(tell), at ? { rootMargin: at } : undefined);
    seen.observe(el);
    return () => seen.disconnect();
  };
  const gone = (entry: IntersectionObserverEntry) => !entry.isIntersecting && entry.boundingClientRect.top < 0;
  $effect(() => watch(top, (entry) => (stuck = gone(entry))));
  /** The night is behind the finding line. */
  let dark = $state(false);
  $effect(() => {
    if (!night) dark = false;
    return watch(night, (entry) => (dark = entry.isIntersecting), '-2% 0px -95% 0px');
  });
  // On a phone the line goes with the page, and a short one takes its place until the end is in sight.
  let past = $state(false);
  let ending = $state(false);
  let end = $state<HTMLElement | null>(null);
  $effect(() => watch(line, (entry) => (past = gone(entry))));
  $effect(() => watch(end, (entry) => (ending = entry.isIntersecting || gone(entry))));
  const back = () => {
    line?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    line?.querySelector<HTMLElement>('input')?.focus({ preventScroll: true });
  };

  /** Said as a list changes, and not as the page opens. */
  let told = $state('');
  let first = true;
  $effect(() => {
    const now = asList ? [`${name}: ${what}.`, found.length > 0 && portalsHere(gatesFound.length, found.length)].filter(Boolean).join(' ') : '';
    if (first) first = false;
    else told = now;
  });

  const way = $derived(doorsTo(page.url).join);
</script>

{#snippet gateRow()}
  {#if !portals.ok}
    <div id="portals"><Failed say={m.drawn_gates_failed()} /></div>
  {:else if doors.length > 0}
    <section class="xv-sh" id="portals" aria-labelledby="xv-gates">
      <header class="xv-h">
        <h2 id="xv-gates">{m.drawn_gates()}</h2>
        {#if !asList}<p>{m.drawn_gates_say()}</p>{/if}
      </header>
      <ul class="xv-r {asList ? 'xv-m' : 'xv-g'}">
        {#each doors as door (door.portal.pageId)}<li><PortalCard {door} on={asList ? 'page' : 'dark'} /></li>{/each}
      </ul>
    </section>
  {/if}
{/snippet}
{#snippet before()}
  {#each people.filter(({ id }) => id === chosen.by) as maker (maker.id)}<VisitorMaker {maker} says={makers[maker.id]} />{/each}
  {@render gateRow()}
{/snippet}
{#snippet card(piece: (typeof all)[number])}
  <VisitorCard {piece} {org} {access} {signedIn} sizes="(max-width: 43.75rem) 44vw, 17rem" />
{/snippet}

<div class="dr-page dr-explore xv" data-still={still ? '' : undefined} bind:this={root}>
  <div class="xv-sky" aria-hidden="true"><canvas class="xv-world"></canvas></div>
  <VisitorTop
    ways={lead}
    {counts}
    portals={gates.length}
    free={joined.ok ? free.length : null}
    topic={chosen.topic}
    hrefOf={(slug) => visitorAddress({ ...NOTHING, topic: slug }, people)}
    {still}
    bind:root={top}
  />
  {#if sorts}
    <VisitorFind
      of={choosing}
      {filter}
      count={on}
      words={field.words}
      ontype={field.type}
      onkeep={field.keep}
      first={() => host?.querySelector<HTMLElement>('.cd__a')}
      {stuck}
      {dark}
      bind:root={line}
    >
      {#snippet join()}<Join orgId={org.id} {signedIn} href={way} />{/snippet}
    </VisitorFind>
    <div class="xv-pin" class:in-dark={dark} hidden={!past || ending} {@attach drawIn.follow}>
      <button type="button" onclick={back}><span>{name} <small>{asList ? found.length || gatesFound.length : all.length}</small></span></button>
      <Join orgId={org.id} {signedIn} href={way} />
    </div>
  {/if}
  <div class="dr-wrap xp-b">
    <Filters
      {filter}
      {groups}
      clear={asList ? '/explore' : null}
      show={nothingFound ? m.drawn_explore_none_short() : m.kind_show_results({ what })}
      some={!nothingFound}
      {line}
    >
      <div class="xp-l" bind:this={host}>
        {#if !read}<Failed say={m.drawn_pieces_failed()} />{/if}
        {#if !shelves.topics.ok}<Failed say={m.drawn_topics_failed()} />{/if}
        {#if !read}
          <!-- The portals were: they stand, and nobody is told that nothing was found. -->
          {@render gateRow()}
        {:else if all.length === 0 && gates.length === 0 && portals.ok}
          <p class="xp-no">{m.drawn_empty()}</p>
        {:else if asList || small}
          <List
            of={choosing}
            {name}
            found={asList ? found : all}
            {taken}
            isOpen={isFree}
            {org}
            {access}
            where={{ ...BEEN_NOWHERE, left: new Map() }}
            capped={capped ? all.length : null}
            clear="/explore"
            {card}
            {before}
            others={portals.ok ? gatesFound.length : null}
          />
        {:else}
          <VisitorRows rows={visitorRows(all, lead, (piece) => joined.ok && isFree(piece))} free={free.length} {counts} streams={lead.length} gates={!portals.ok || doors.length > 0} {about} addressOf={(next) => visitorAddress(next, people)} {org} {access} {signedIn} join={way} portals={gateRow} bind:night />
        {/if}
      </div>
    </Filters>
  </div>

  <section class="dr-wrap xv-come" aria-labelledby="xv-come" bind:this={end}>
    <h2 id="xv-come">{m.drawn_explore_come()}</h2>
    <p>
      {free.length === 0
        ? m.drawn_front_free_say_some()
        : free.length === 1
          ? m.drawn_front_free_say_one()
          : m.drawn_front_free_say({ count: capital(numberWord(free.length)) })}
    </p>
    <div>
      <Join orgId={org.id} {signedIn} href={way} />
      {#if membership}<a href="/pricing">{m.topic_see_membership()}</a>{/if}
    </div>
    <p class="xv-no">{m.drawn_visit_free()}</p>
  </section>
</div>
<p class="hid" role="status">{told}</p>
