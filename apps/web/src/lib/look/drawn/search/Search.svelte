<!--
  @component Search, drawn: the whole screen on a phone, and the page's own
  place beside the panel on a computer. What it does is
  `$lib/search/search-screen.svelte` (the opening and closing, the keys, Back,
  the reads), the same as every other space's; here is how it looks, and three
  things of its own:

  - IT FINDS IN WHAT THE BROWSER HOLDS (`./find`), from the first letter, with
    what the server finds beside it. So a server that does not answer leaves
    what is here, and says what is missing.
  - WHAT IS TYPED IS IN THE ADDRESS (`./address`), after the `#`. Every choice
    is a link to such an address; pressed here, it is taken without going
    anywhere, for this is a layer over a page.
  - NOTHING IS CALLED POPULAR: nothing in the app counts what is opened.

  Its stylesheet comes with it (`./screen.ts`), and stands in the head for as
  long as it does.
-->
<script lang="ts">
  import { SEARCH_MIN_QUERY_LENGTH } from '@codex/validation/pure';
  import { MediaQuery } from 'svelte/reactivity';
  import { replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import type { EarlyPress } from '$lib/components/search/search-open';
  import type { SearchMotion } from '$lib/components/search/search-motion';
  import { orgCopy } from '$lib/org-copy/org-copy.svelte';
  import { orgWords } from '$lib/org-copy/words.svelte';
  import { filterGroups, LIST_PAGE, NO_SCOPE, passesScope, RECENT_SHOWN, type ScopeNames, type SearchHit, type SearchKind, scopeOn } from '$lib/search/screen';
  import { forYouPieceOf } from '$lib/org-copy/views/for-you';
  import { createSearch } from '$lib/search/search-screen.svelte';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import { saidOf } from '../explore/been';
  import { been } from '../explore/been.svelte';
  import { STREAMS, waysIn } from '../explore/order';
  import { onceJoined, visitorHow } from '../explore/visitor';
  import { carry } from '../filter/carry';
  import { closesUp } from '../filter/close-up.svelte';
  import { createFilter } from '../filter/filter.svelte';
  import FilterButton from '../filter/FilterButton.svelte';
  import Filters from '../filter/Filters.svelte';
  import { wordsIn } from '../filter/find';
  import TakeOff from '../filter/TakeOff.svelte';
  import type { IconName } from '../draw/icons';
  import Failed from '../parts/Failed.svelte';
  import Icon from '../parts/Icon.svelte';
  import { cardOf, choicesFor, HOLDS_NOTHING } from '../piece';
  import { isQuiet } from '../quiet';
  import { countPieces, howPiece, howPortal } from '../say';
  import { addressOf, soughtIn } from './address';
  import { soughtNow } from './at';
  import Bones from './Bones.svelte';
  import { choiceGroups, clearOf, kindWords, takenOf } from './choices';
  import { answersFeelings, topicForFeeling } from './feelings';
  import { find, heldHits, type Holds } from './find';
  import Row from './Row.svelte';
  import { SHEET } from './sheet';
  import Ways, { type Way } from './Ways.svelte';

  interface Props {
    open?: boolean;
    org: { id: string; slug: string; name: string };
    onleave?: () => void;
    early?: EarlyPress | null;
    motion?: SearchMotion;
    /** For somebody who has not joined: what is free is what opens once they do, and what each costs is said. */
    visitor?: boolean;
  }

  /** Nobody who has not joined is asked what they hold, signed in or not: as on Explore (`explore/visitor.server`). */
  const VISITS = { ok: true as const, value: HOLDS_NOTHING };

  let { open = $bindable(false), org, onleave, early = null, motion, visitor = false }: Props = $props();

  // ── What the browser holds of the space ──────────────────────────────
  const catalogue = $derived(orgCopy.sets(org.id)?.catalogue);
  const held = $derived(heldHits(catalogue));
  const heldTopics = $derived(catalogue?.topics?.ok ? catalogue.topics.value : []);
  const topicsAt = $derived(new Map(heldTopics.map((topic) => [topic.slug, topic])));
  /** Every word a topic goes by: its few large ones and its name. */
  const topicWords = (slug: string): string => {
    const topic = topicsAt.get(slug);
    return topic ? `${topic.leadIn ?? ''} ${topic.name}` : (search.names.topic(slug) ?? '');
  };

  /** A topic's name is here before the server says it. */
  const names: ScopeNames = {
    topic: (slug) => topicsAt.get(slug)?.name ?? search.names.topic(slug),
    maker: (id) => search.names.maker(id) ?? held.find((hit) => hit.maker?.id === id)?.maker?.name ?? null,
  };

  // ── What is in a portal, by name ─────────────────────────────────────
  // Its stages are on its card; its practices come apart, asked for once
  // somebody searches. Null: they are not here, so nothing is said of them.
  const insideWords = $derived(orgWords.of(org.id));
  $effect(() => {
    if (open) orgWords.ask(org);
  });
  const holds: Holds = ({ portal }) =>
    portal ? [...(portal.stageNames ?? []), ...(insideWords?.portals[portal.pageId] ?? [])] : [];

  const search = createSearch({
    get open() {
      return open;
    },
    set open(next) {
      open = next;
    },
    get org() {
      return org;
    },
    get motion() {
      return motion;
    },
    get early() {
      return early;
    },
    onleave: () => onleave?.(),
    get visitor() {
      return visitor;
    },
    find: ({ tokens, server, place }) => find({ tokens, server, place, held, topicWords, holds }),
    accessAs: (access) => (visitor ? onceJoined(VISITS) : access),
    asking: () => !insideWords && orgWords.asking(org.id),
    begins: () => soughtIn(soughtNow()),
    label: (scope) => m.search_in({ where: takenOf('', scope, names, visitor).map((one) => one.label).join(', ') }),
  });

  const typed = $derived(wordsIn(search.q));
  const words = $derived(search.q.trim());

  // ── Topics, as ways in ───────────────────────────────────────────────
  const ways = $derived.by<Way[]>(() => {
    const pieces = held.flatMap((hit) => (hit.piece ? [hit.piece] : []));
    if (heldTopics.length > 0 && pieces.length > 0) {
      return waysIn(heldTopics, pieces).map(({ slug, head, name, count, topic }) => ({
        slug,
        head,
        name,
        count,
        say: topic.description ?? null,
      }));
    }
    const started = search.started?.topics;
    return started?.ok ? started.value.map(({ slug, name, count }) => ({ slug, head: name, name: null, count, say: null })) : [];
  });
  /** All of them up to six; with more, the six that hold most, and the way to all. */
  const leadingWays = $derived.by(() => {
    if (ways.length <= STREAMS) return ways;
    const most = [...ways].sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, STREAMS);
    return ways.filter((way) => most.includes(way));
  });
  const begins = (text: string | null, token: string) => wordsIn(text ?? '').some((word) => word.startsWith(token));
  /** The topics the words found: by their own words first, then by what is written of them. */
  const foundWays = $derived.by(() => {
    if (search.tokens.length === 0) return [];
    const named = (way: Way) => search.tokens.every((token) => begins(way.head, token) || begins(way.name, token));
    const told = (way: Way) => search.tokens.every((token) => begins(`${way.head} ${way.name ?? ''} ${way.say ?? ''}`, token));
    const own = ways.filter(named);
    return [...own, ...ways.filter((way) => !own.includes(way) && told(way))].slice(0, STREAMS);
  });
  /** What was typed IS a topic: it stands first, before anything in it. */
  const leadWay = $derived.by(() => {
    const [first] = foundWays;
    if (!first || scopeOn(search.scope)) return null;
    const asTyped = search.tokens.join(' ');
    const whole = [first.head, first.name].some((name) => wordsIn(name ?? '').join(' ').startsWith(asTyped));
    return whole && !search.arranged.best ? first : null;
  });
  const restWays = $derived(foundWays.filter((way) => way !== leadWay));

  /** Three things in a topic, none of the quiet pictures before the others. */
  const nearestIn = (slug: string) => {
    const there = held.filter((hit) => hit.piece && hit.topics.includes(slug));
    const quiet = (hit: SearchHit) => !!hit.piece && isQuiet(hit.piece);
    return [...there.filter((hit) => !quiet(hit)), ...there.filter(quiet)].slice(0, 3);
  };
  /** Nothing answers: the topic nearest to a feeling, and three things in it. */
  const nearest = $derived.by(() => {
    const slug = topicForFeeling(typed, ways.map((way) => way.slug));
    const way = ways.find((one) => one.slug === slug);
    return way ? { way, hits: nearestIn(way.slug) } : null;
  });

  // ── The filter ───────────────────────────────────────────────────────
  const filter = createFilter('search');
  // Its sheet goes with Search. Back shuts Search on the same page, which Kit
  // does not call a move, so the filter never hears of it.
  $effect(() => {
    if (!open) filter.lower();
  });
  let line = $state<HTMLElement | null>(null);
  /** The smallest phones, and large text: no room for the whole question. */
  const narrow = new MediaQuery('(max-width: 23rem)', false);
  const asks = $derived.by(() => {
    if (answersFeelings(ways.map((way) => way.slug))) return narrow.current ? m.drawn_search_ask_short() : m.drawn_search_ask();
    return narrow.current ? m.drawn_search_ask_word_short() : m.drawn_search_ask_word();
  });
  /** One order from the start: the server's own, coming later, would move them under the pointer. */
  const topicOrder = $derived(heldTopics.length > 0 ? heldTopics.map((topic) => topic.slug) : search.topicOrder);
  const groups = $derived(
    choiceGroups(
      filterGroups(search.hits, search.scope, search.ctx, topicOrder, search.started?.who ?? null),
      words,
      search.scope,
      names,
      visitor
    )
  );
  const taken = $derived(takenOf(words, search.scope, names, visitor));
  const clear = $derived(clearOf(words, search.scope));
  /** The same words, wherever they are. */
  const everywhere = $derived(addressOf(words, NO_SCOPE));
  const inScope = $derived(search.hits.filter((hit) => passesScope(hit, search.scope, search.ctx)).length);

  const manyMakers = $derived(
    new Set(held.flatMap((hit) => (hit.maker ? [hit.maker.id] : []))).size > 1 ||
      (search.started?.makers.ok === true && search.started.makers.value.length > 1)
  );

  const access = $derived(visitor ? VISITS : (search.started?.access ?? { ok: false as const }));
  /** How a thing is had. */
  const howOf = ({ piece, portal }: SearchHit): string | null => {
    if (portal) return howPortal(portal, access, search.ctx.yours).words;
    if (!piece) return null;
    return visitor ? visitorHow(piece, access, !!page.data.user) : howPiece(piece, access);
  };

  /** What they have begun and finished here. Of a visitor nothing is known, and nothing is offered but the thing itself. */
  const mine = been(() => (visitor ? null : org.id));
  const farIn = ({ piece }: SearchHit) => (visitor || !piece ? null : saidOf(mine.where, cardOf(forYouPieceOf(piece))));
  const choicesIn = (hit: SearchHit) => {
    const { piece } = hit;
    return visitor || !piece ? null : () => choicesFor(forYouPieceOf(piece), search.hrefOf(hit), org, access);
  };

  const SIGN: Record<SearchKind, IconName> = { video: 'film', audio: 'recording', written: 'read', portal: 'portals' };
  /** Everything it could show is still on its way: neither here nor from the server. */
  const nothingYet = $derived(search.hits.length === 0 && search.waiting);
  /** Under the server's floor, and what is here, or what portals hold, was not read: nobody has looked there, so nothing is not said. */
  const unsure = $derived((!insideWords || held.length === 0) && words.length > 0 && words.length < SEARCH_MIN_QUERY_LENGTH && search.hits.length === 0);
  const unread = $derived(search.read.status === 'failed' && !search.waiting);
  const outside = $derived(search.arranged.outside);

  // ── The address ──────────────────────────────────────────────────────
  /** One of this screen's own addresses, pressed here: taken without going anywhere. In a new tab it opens as any link does. */
  function go(href: string) {
    const sought = soughtIn(href);
    if (sought) search.seek(sought.words, sought.scope);
  }

  // A choice is seen to be made: what goes fades, and the rest close up. Not a
  // letter typed: the list would never stand still.
  let list = $state<HTMLElement | null>(null);
  closesUp(
    () => list,
    () => addressOf('', search.scope)
  );

  const REST_MS = 350;
  const here = $derived(words || scopeOn(search.scope) ? addressOf(words, search.scope) : '');
  $effect(() => {
    // What was chosen in the sheet was written on the sheet's own step.
    if (!open || filter.sheet) return;
    const hash = here;
    // The address follows once the typing rests: a browser counts how often it is written.
    const timer = setTimeout(() => write(hash), REST_MS);
    return () => clearTimeout(timer);
  });
  /**
   * Written past the page's own `page.url`, which a change of this kind leaves
   * as it was: so it is the browser's address that is asked. The page's own
   * mark, if it has one, is not this screen's to take away.
   */
  function write(hash: string) {
    if (location.hash === hash || (!hash && !soughtIn(location.hash))) return;
    replaceState(`${location.pathname}${location.search}${hash}`, page.state);
  }
  /** Off to a page: the step it leaves behind says what was looked for, however fast it was typed. */
  function leave(then: () => void) {
    write(here);
    then();
  }
  const toTopic = () => leave(search.openTopic);
</script>

<svelte:head><link rel="stylesheet" href={SHEET.href} /></svelte:head>
<svelte:window onkeydown={search.onKey} onclickcapture={search.notePress} onpointerdowncapture={search.notePress} />

{#snippet row(hit: SearchHit, best = false)}
  <Row {hit} href={search.hrefOf(hit)} tokens={search.tokens} {access} yours={search.ctx.yours} how={howOf(hit)} far={farIn(hit)} choices={choicesIn(hit)} {topicWords} {holds} makers={manyMakers} {best} level={best ? 2 : 3} onopen={(hit) => leave(() => search.openResult(hit))} />
{/snippet}

{#snippet group(kind: SearchKind, hits: readonly SearchHit[], all: number | null)}
  <section class="sr__g" aria-labelledby="sr-{kind}">
    <header>
      <h2 id="sr-{kind}"><Icon name={SIGN[kind]} />{kindWords(kind)}</h2>
      {#if all !== null}
        {@const allOf = addressOf(words, { ...search.scope, kind })}
        <a class="sr__all ink-under" href={allOf} data-sr-nav onclick={(event) => carry(event, allOf, go)}>{m.drawn_search_all_of({ count: String(all) })}<span class="hid"> {kindWords(kind).toLowerCase()}</span></a>
      {/if}
    </header>
    <ul class="list">{#each hits as hit (hit.key)}{@render row(hit)}{/each}</ul>
  </section>
{/snippet}

<!-- What was found, among where it looks. -->
{#snippet found()}
  {@const { best, groups: kinds, list } = search.arranged}
  {#each leadWay ? [leadWay] : [] as way (way.slug)}<Ways ways={[way]} tokens={search.tokens} lead onopen={toTopic} />{/each}
  {#if best}<ul class="list sr__best">{@render row(best, true)}</ul>{/if}
  {#if list}
    {#if list.shown.length > 0}
      <div class="sr__gs" data-one>
        <section class="sr__g" aria-label={search.scope.kind ? kindWords(search.scope.kind) : m.search_screen()}>
          <ul class="list">{#each list.shown as hit (hit.key)}{@render row(hit)}{/each}</ul>
          {#if list.total > list.shown.length}
            <p class="fl-m">
              <button type="button" data-sr-nav onclick={search.showMore}><span class="ink-under">{m.drawn_filter_more({ count: String(Math.min(LIST_PAGE, list.total - list.shown.length)) })}</span></button>
              <small>{m.drawn_filter_of({ shown: String(list.shown.length), total: String(list.total) })}</small>
            </p>
          {/if}
        </section>
      </div>
    {/if}
  {:else if kinds.length > 0}
    <div class="sr__gs" data-one={kinds.length === 1 ? '' : undefined}>
      {#each kinds as { kind, shown, total, more } (kind)}{@render group(kind, shown, more ? total : null)}{/each}
    </div>
  {/if}
{/snippet}

<div
  class="sr"
  bind:this={search.screen}
  hidden={!(open || search.visible)}
  role="dialog"
  aria-modal={search.wide && !visitor ? undefined : 'true'}
  aria-label={m.search_screen()}
  data-search-screen
  data-open={open ? '' : undefined}
>
  <div class="sr__in dr-wrap" bind:this={search.inner}>
    <form class="sr__top" data-bare={groups.length === 0 ? '' : undefined} role="search" action="#" onsubmit={search.onSubmit} bind:this={line}>
      <label for="sr-q"><Icon name="search" /><span class="hid">{m.search_screen()}</span></label>
      <input
        id="sr-q"
        bind:this={search.field}
        bind:value={search.q}
        type="search"
        name="q"
        enterkeyhint="search"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        maxlength={80}
        placeholder={asks}
        oninput={search.typed}
      />
      {#if search.q}<button type="button" class="ink-under" onclick={search.clearWords}>{m.drawn_search_clear()}</button>{/if}
      <FilterButton {filter} count={search.filtersOnCount} />
      <button type="button" class="ink-under" onclick={search.cancel}>{m.common_close()}</button>
    </form>

    {#snippet body()}
      <div data-sr-body aria-busy={search.waiting} bind:this={list}>
        {#if taken.length > 0}
          <TakeOff {taken} {go} clear={everywhere} after={() => search.field} />
          <p class="sr__else">
            <a href={everywhere} onclick={(event) => carry(event, everywhere, go)}>
              {outside.length === 0
                ? m.search_all({ org: org.name })
                : outside.length === 1
                  ? m.drawn_search_outside_one({ org: org.name })
                  : m.drawn_search_outside({ count: String(outside.length), org: org.name })}
            </a>
          </p>
        {/if}

        {#if search.showResults}
          {#each search.readAs ? [search.readAs] : [] as read (read)}
            <p class="sr__as">{m.drawn_search_read_as({ typed: words, as: read })}</p>
          {/each}
          {#if search.arranged.count > 0}
            {@render found()}
            {#if restWays.length > 0}<Ways ways={restWays} tokens={search.tokens} title={m.drawn_search_topics()} rule onopen={toTopic} />{/if}
          {:else if nothingYet}
            <Bones />
          {:else if unread && outside.length === 0}
            <div class="sr__none" role="alert"><p>{m.search_failed()}</p><p><button type="button" class="ink-under" onclick={search.readAgain}>{m.drawn_try_again()}</button></p></div>
          {:else if outside.length > 0}
            <!-- Nothing where it looks, but something elsewhere: said, and shown at once. -->
            <div class="sr__none">
              <p>{words ? m.drawn_search_none({ q: words }) : m.drawn_search_not()}</p>
              <p>{outside.length === 1 ? m.drawn_search_beyond_one({ org: org.name }) : m.drawn_search_beyond({ org: org.name, count: String(outside.length) })}</p>
            </div>
            <ul class="list sr__close">{#each outside.slice(0, search.wide ? 6 : 4) as hit (hit.key)}{@render row(hit)}{/each}</ul>
          {:else if !words}
            <div class="sr__none"><p>{m.drawn_search_not()}</p></div>
          {:else}
            <div class="sr__none">
              <p>{unsure ? m.drawn_search_go_on() : m.drawn_search_none({ q: words })}</p>
              {#if unsure}
                <!-- said whole -->
              {:else if words.length < SEARCH_MIN_QUERY_LENGTH}
                <p>{m.drawn_search_few({ q: words })}</p>
              {:else if !nearest && foundWays.length === 0 && ways.length > 0}
                <p>{m.drawn_search_other()}</p>
              {/if}
            </div>
            {#if foundWays.length > 0}
              <Ways ways={foundWays} tokens={search.tokens} title={m.drawn_search_topics()} onopen={toTopic} />
            {:else if nearest}
              <Ways ways={[nearest.way]} title={m.drawn_search_near()} onopen={toTopic} />
              <ul class="list sr__close">{#each nearest.hits as hit (hit.key)}{@render row(hit)}{/each}</ul>
            {:else if leadingWays.length > 0}
              <Ways ways={leadingWays} onopen={toTopic} />
            {/if}
          {/if}
          {#if search.hintMakers.length > 0 && manyMakers}
            <p class="sr__who">
              {#each search.hintMakers as [id, name] (id)}
                <button type="button" class="ink-under" data-sr-nav onclick={() => search.narrowTo('maker', id, true)}>{m.drawn_search_maker({ maker: name })}</button>
              {/each}
            </p>
          {/if}
          {#if unread && search.hits.length > 0}<Failed say={m.drawn_search_unread()} href="{page.url.pathname}{page.url.search}{here}" onagain={search.readAgain} />{/if}
        {:else}
          {#if search.recents.length > 0}
            <section class="sr__g sr__g--lately" aria-labelledby="sr-lately">
              <header>
                <h2 id="sr-lately">{m.drawn_search_lately()}</h2>
                <button type="button" class="sr__all ink-under" onclick={search.forgetRecents}>{m.drawn_search_forget_all()}</button>
              </header>
              <ul class="sr__qs">
                {#each search.recents.slice(0, RECENT_SHOWN) as recent, i (recent.q)}
                  <li>
                    <button type="button" class="sr__q" data-sr-nav data-sr-recent onclick={() => search.useRecent(recent)}>
                      <Icon name="search" /><span class="ink-under">{recent.q}</span>{#if recent.label}<small>{recent.label}</small>{/if}
                    </button>
                    <button type="button" class="sr__x" aria-label={m.drawn_search_forget({ q: recent.q })} onclick={() => search.forgetRecent(i)}><Icon name="close" /></button>
                  </li>
                {/each}
              </ul>
            </section>
          {/if}
          {#if leadingWays.length > 1}
            <Ways ways={leadingWays} title={m.drawn_search_topics()} all={ways.length > STREAMS ? ways.length : null} rule={search.recents.length > 0} onopen={toTopic} />
          {:else if ways.length === 0 && search.startFailed}
            <Failed say={m.drawn_topics_failed()} onagain={search.readStartAgain} />
          {:else if ways.length === 0 && !search.started}
            <Bones topics />
          {/if}
          {#if search.started?.makers.ok && search.started.makers.value.length > 1}
            <section class="sr__g sr__g--who" aria-labelledby="sr-who">
              <header><h2 id="sr-who">{m.search_made_by()}</h2></header>
              <p class="sr__who">
                {#each search.started.makers.value as maker (maker.id)}
                  <button type="button" data-sr-nav onclick={() => search.narrowTo('maker', maker.id, false)}><span class="ink-under">{maker.name}</span> <small>{countPieces(maker.count)}</small></button>
                {/each}
              </p>
            </section>
          {/if}
          {#each search.started?.ask ? [search.started.ask] : [] as ask (ask.kind)}
            <p class="sr__ask">
              {#if ask.kind === 'included'}
                {m.search_ask_included({ title: ask.title })}
                <a href={buildJourneyUrl(page.url, { slug: ask.slug, id: ask.slug, organizationSlug: org.slug })} onclick={() => leave(search.openPage)}>{m.search_ask_look_inside()}</a>
              {:else}
                {ask.count === 1 ? m.search_ask_members_one() : m.search_ask_members({ count: String(ask.count) })}
                <a href="/pricing" onclick={() => leave(search.openPage)}>{m.search_ask_membership()}</a>
              {/if}
            </p>
          {/each}
        {/if}
      </div>
    {/snippet}
    {#if groups.length > 0}
      <Filters {filter} {groups} {clear} {go} show={m.drawn_search_show({ count: String(inScope) })} some={inScope > 0} {line}>{@render body()}</Filters>
    {:else}
      {@render body()}
    {/if}
    <p class="hid" role="status">{unsure && !search.waiting && search.showResults ? m.drawn_search_go_on() : search.liveText}</p>
  </div>
</div>
