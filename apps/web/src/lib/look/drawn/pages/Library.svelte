<!--
  @component Your library, in the drawn look. The same data, parts, filters and
  actions as `$lib/components/library/OrgLibraryView.svelte`, over the same
  `$lib/library/library-page.svelte`; only the drawing is its own.

  At the top is their own tree, with a ring for each thing they have finished.
  Under it the finding line, and then a part for each kind of thing that is
  theirs: a few of each, and the whole of one at its own address. Looked
  through, by words or by a choice, the whole library is one list with
  everything in it once.

  A part still being read stands as its own bones. One that could not be read
  says so, and is never "not here yet"; the tree then counts nothing.
-->
<script module lang="ts">
  import sheet from '../styles/library.css?url';

  export { sheet };
</script>

<script lang="ts">
  import type { SavedItem } from '@codex/access';
  import { tick } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { savePiece, unsavePiece } from '$lib/collections/saved';
  import type { SidebarPortal } from '$lib/components/layout/SidebarRail/sidebar-lists';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import type { PlayablePiece } from '$lib/components/player/global-player.svelte';
  import { toast } from '$lib/components/ui/Toast';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { continueActions } from '$lib/for-you/continue-actions';
  import { createLibraryPage, type LibraryOpened } from '$lib/library/library-page.svelte';
  import {
    GROUPED,
    LIB_ORDERS,
    LIB_PARTS,
    type LibPart,
    libHref,
    ORDER_WORD,
    WHEN_WORD,
    whenOf,
  } from '$lib/library/parts';
  import { placeSets } from '$lib/org-copy/place-sets';
  import { accessOf } from '$lib/org-copy/views/common';
  import { forYouPieceOf, newestOf } from '$lib/org-copy/views/for-you';
  import { selectContinueWatching } from '$lib/utils/continue-watching';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import { closedOf } from '../closed';
  import { closesUp } from '../filter/close-up.svelte';
  import FilterButton from '../filter/FilterButton.svelte';
  import Filters from '../filter/Filters.svelte';
  import FindField from '../filter/FindField.svelte';
  import { type ChoiceGroup, createFilter, type Taken } from '../filter/filter.svelte';
  import { wordsIn } from '../filter/find';
  import InTurn from '../filter/InTurn.svelte';
  import LongList from '../filter/LongList.svelte';
  import TakeOff from '../filter/TakeOff.svelte';
  import { createTyped } from '../filter/typed.svelte';
  import Bones from '../library/Bones.svelte';
  import PieceLine from '../library/PieceLine.svelte';
  import {
    behindOf,
    choicesIn,
    drawnParts,
    type Held,
    heldAs,
    kindOf,
    onceOf,
    saidOf,
    secondsOf,
    SHOWN,
    sift,
  } from '../library/shelf';
  import Tree from '../library/Tree.svelte';
  import { failedSays, KINDS, NOTHING, PART, PART_SAID, thingsOf, treeSays } from '../library/words';
  import CardMenu from '../parts/CardMenu.svelte';
  import type { ChoicesOf } from '../parts/choices';
  import Failed from '../parts/Failed.svelte';
  import Icon from '../parts/Icon.svelte';
  import ListItem from '../parts/ListItem.svelte';
  import PortalLine from '../parts/PortalLine.svelte';
  import { cardOf, choicesFor, opensTo, pieceHref } from '../piece';
  import { quietLast } from '../quiet';
  import { capital, howPiece, numberWord, whatIs } from '../say';

  // Whole, not taken apart: the page follows it as the load runs again.
  const props: LibraryOpened & {
    data: { org: { id: string; slug: string; name: string }; yourPortals?: Promise<SidebarPortal[] | null> };
  } = $props();
  const uid = $props.id();
  const org = $derived(props.data.org);

  // ── What is theirs ──────────────────────────────────────────────────
  /** Taken out of Saved here, just now: the line stays where it is, so it can be put back. */
  let letGo = $state.raw<ReadonlyMap<string, SavedItem>>(new Map());
  const withLetGo = (saved: readonly SavedItem[]): SavedItem[] => {
    const held = new Set(saved.map((row) => row.content.id));
    return [
      ...saved.map((row) => ({ ...row, savedAt: letGo.get(row.content.id)?.savedAt ?? row.savedAt })),
      ...[...letGo.values()].filter((row) => !held.has(row.content.id)),
    ];
  };

  const lib = createLibraryPage(props, {
    partsOf: (source) => drawnParts({ ...source, saved: withLetGo(source.saved) }),
  });
  const { parts, part, filters, has, failed, known } = $derived(lib);
  /** Still being read. (Not `waiting`: an `Awaits` has a snippet of that name.) */
  const reading = $derived(lib.waiting);

  const isSaved = $derived(new Set(lib.saved.map((row) => row.content.id)));
  /** Whether a line still counts: one just taken out of Saved stands there and does not. */
  const counts = (held: Held) => held.as !== 'saved' || isSaved.has(held.entry.id);
  const countIn = (list: readonly Held[]) => list.filter(counts).length;

  const behind = $derived(behindOf(lib.items, withLetGo(lib.saved)));
  /** When they finished each, and which ring it is: the first thing they ever finished is 0. */
  const rings = $derived(
    new Map(parts.finished.map((entry, i) => [entry.id, { when: entry.when, ring: parts.finished.length - 1 - i }]))
  );
  const begun = $derived(new Set(parts.progress.map((entry) => entry.id)));

  const once = $derived(onceOf(parts));
  const nothing = $derived(known.size === LIB_PARTS.length && once.length === 0 && parts.history.length === 0);

  // ── Looking through it ──────────────────────────────────────────────
  const typed = createTyped();
  const words = $derived(has ? typed.words.trim() : '');
  const tokens = $derived(wordsIn(words));
  const on = $derived(has ? (filters.kind ? 1 : 0) + (filters.topic ? 1 : 0) : 0);
  const through = $derived(has && (tokens.length > 0 || on > 0 || filters.ord !== 'recent'));

  const left = (list: readonly Held[]) => (through ? sift(list, tokens, filters, lib.topicName) : list);
  const of = $derived(new Map(LIB_PARTS.map((p) => [p, heldAs(parts, p)])));
  const listOf = (p: LibPart | null): readonly Held[] => (p ? (of.get(p) ?? []) : once);

  const shown = $derived(left(listOf(part)));
  const some = $derived(LIB_PARTS.filter((p) => parts[p].length > 0));
  const nav = $derived(
    LIB_PARTS.filter((p) => parts[p].length > 0 || p === part).map((p) => ({ part: p, count: countIn(left(listOf(p))) }))
  );
  const total = $derived(countIn(left(once)));

  // ── Addresses ───────────────────────────────────────────────────────
  const partHref = (to: LibPart | null) => typed.href(lib.partHref(to));
  const withFilters = (next: Partial<typeof filters>) =>
    typed.href(libHref(page.url, { filters: { ...filters, ...next } }));
  const bare = $derived(libHref(page.url, { filters: { ...filters, kind: null, topic: null } }));
  const withoutWords = (address: string) => {
    const url = new URL(address, page.url);
    url.searchParams.delete('q');
    return `${url.pathname}${url.search}`;
  };

  // ── The filter ──────────────────────────────────────────────────────
  const filter = createFilter('library');
  const groups = $derived.by((): ChoiceGroup[] => {
    const plain = { ...filters, kind: null, topic: null };
    const scope = sift(listOf(part), tokens, plain, lib.topicName);
    const { kinds, topics } = choicesIn(scope, filters, lib.topicOrder);
    const all: ChoiceGroup[] = [
      {
        key: 'kind',
        title: m.drawn_filter_kind(),
        choices: kinds.map(({ value, count, on }) => ({
          key: value,
          label: KINDS[value](),
          count,
          on,
          href: withFilters({ kind: on ? null : value }),
        })),
      },
      {
        key: 'topic',
        title: m.drawn_filter_topic(),
        stacked: true,
        most: 8,
        choices: topics.map(({ value, count, on }) => ({
          key: value,
          label: lib.topicName(value) ?? value,
          count,
          on,
          href: withFilters({ topic: on ? null : value }),
        })),
      },
      {
        key: 'ord',
        title: m.drawn_filter_order(),
        choices: LIB_ORDERS.map((value) => ({
          key: value,
          label: ORDER_WORD[value](part),
          count: null,
          on: filters.ord === value,
          href: withFilters({ ord: value }),
        })),
      },
    ];
    return all.filter((group) => group.choices.length > 0);
  });
  const taken = $derived.by((): Taken[] => {
    const out: Taken[] = [];
    if (words) out.push({ key: 'words', label: m.drawn_library_words({ words }), href: withoutWords(withFilters({})) });
    if (filters.kind) out.push({ key: 'kind', label: KINDS[filters.kind](), href: withFilters({ kind: null }) });
    if (filters.topic) {
      out.push({ key: 'topic', label: lib.topicName(filters.topic) ?? filters.topic, href: withFilters({ topic: null }) });
    }
    return has ? out : [];
  });

  /** "Saved: two films", "Everything", or that there is nothing for it. */
  const throughTitle = $derived.by(() => {
    if (shown.length === 0) {
      return words ? m.drawn_library_nothing_for({ words }) : m.drawn_library_nothing();
    }
    const things = tokens.length > 0 || on > 0 ? thingsOf(filters.kind, shown.length) : null;
    if (!things) return part ? PART[part]() : m.yl_everything();
    return part ? m.drawn_library_found_in({ part: PART[part](), things }) : capital(things);
  });

  // ── What a line can do ──────────────────────────────────────────────
  const { finish } = continueActions();

  const playable = (held: Held): PlayablePiece | null => {
    const row = behind.get(held.entry.id);
    if (!row || held.entry.paused || !opens(held)) return null;
    const kind = kindOf(row.content);
    if (kind === 'written') return null;
    const seconds = secondsOf(row.content);
    return {
      id: held.entry.id,
      kind,
      title: held.entry.title,
      href: held.entry.href,
      poster: held.entry.image,
      durationSeconds: seconds,
      line: whatIs(kind, seconds),
    };
  };

  // The space's own pieces, where they are here already: what a saved one
  // takes, and something to begin with. Nothing is asked for them.
  const sets = $derived(placeSets(org, props.data));
  const pieces = $derived((newestOf(sets.now('catalogue'), Number.POSITIVE_INFINITY) ?? []).map((piece) => forYouPieceOf(piece)));
  const access = $derived(accessOf(sets.now('standing')));
  const inCopy = $derived(new Map(pieces.map((piece) => [piece.id, piece])));

  /** Theirs to play: a row of their own says so; a saved one goes by what they hold. */
  function opens({ entry }: Held): boolean {
    if (behind.get(entry.id)?.item) return true;
    const piece = inCopy.get(entry.id);
    return !!piece && opensTo(piece, access);
  }
  function howOf({ entry }: Held): string | null {
    const piece = behind.get(entry.id)?.item ? undefined : inCopy.get(entry.id);
    return piece ? howPiece(piece, access) : null;
  }

  function choicesOf(held: Held): ChoicesOf | null {
    const row = behind.get(held.entry.id);
    if (!row) return null;
    const [underWay] = begun.has(held.entry.id) && row.item
      ? selectContinueWatching([{ ...row.item, progress: row.item.progress && { ...row.item.progress, dismissedAt: null } }])
      : [];
    return {
      kind: kindOf(row.content),
      href: held.entry.href,
      save: row.content,
      plays: playable(held),
      opens: !held.entry.paused && opens(held),
      length: secondsOf(row.content),
      onfinish: underWay ? () => finish(underWay) : undefined,
    };
  }

  function keep(held: Held) {
    const row = lib.saved.find((one) => one.content.id === held.entry.id);
    if (row) {
      if (!letGo.has(held.entry.id)) letGo = new Map([...letGo, [held.entry.id, row]]);
      unsavePiece(held.entry.id);
      toast.success(m.drawn_choice_unsaved());
      return;
    }
    const was = letGo.get(held.entry.id);
    if (!was) return;
    savePiece(was.content);
    toast.success(m.drawn_choice_saved());
  }

  // ── Nothing yet: something to begin with ────────────────────────────
  const BEGIN = 4;
  const open = $derived(nothing ? quietLast(pieces.filter((piece) => opensTo(piece, access))) : []);

  // ── The rings of their portals ──────────────────────────────────────
  /** Each portal's stages, by its course; null until they are read. */
  let stages = $state.raw<ReadonlyMap<string, SidebarPortal['stages']> | null>(null);
  $effect(() => {
    let live = true;
    const read = props.data.yourPortals ?? Promise.resolve(null);
    void read
      .catch(() => null)
      .then((list) => {
        if (live) stages = new Map(list?.map((portal) => [portal.id, portal.stages]));
      });
    return () => {
      live = false;
    };
  });
  const courses = $derived(new Map(lib.portals.ok ? lib.portals.value.map((one) => [one.course.id, one]) : []));
  /** With no stages known, one ring, inked as far as they are. */
  function ringsOf(id: string) {
    if (!stages) return null;
    const own = stages.get(id);
    if (own?.length) return own;
    const walked = courses.get(id)?.progress;
    return walked ? [{ done: walked.done, total: Math.max(1, walked.total) }] : [];
  }
  /**
   * Its line and where it leads. Closed to them for now, it says so: with how
   * it is had, and its own page, only where that may be offered. While a
   * payment on it is looked into it says that, and leads nowhere.
   */
  function portalOf({ id, line: say, href, paused }: Held['entry']): { say: string; href: string | null } {
    const row = courses.get(id);
    const closed = row
      ? closedOf(
          {
            open: row.open,
            disputeHold: row.disputeHold,
            pageId: id,
            courseId: id,
            priceCents: row.priceCents ?? null,
            includedInTierIds: row.includedInTierIds,
          },
          // With its price not said, nothing is said of how it is had.
          row.priceCents === undefined ? { ok: false } : access,
          buildJourneyUrl(page.url, { slug: row.course.slug, id: row.course.id }, { surface: 'sales' })
        )
      : null;
    if (paused) return { say: m.drawn_held(), href: null };
    if (!closed) return { say, href };
    const { offer } = closed;
    const how = offer?.how ? `. ${offer.how}` : '';
    return offer
      ? { say: `${say}. ${closed.short}${how}`, href: offer.href }
      : { say: `${say}. ${closed.say}`, href: null };
  }

  // ── Where they are ──────────────────────────────────────────────────
  let line = $state<HTMLElement | null>(null);
  let list = $state<HTMLElement>();
  let row = $state<HTMLElement>();

  /** Into a part from the list: its heading has the focus, at the top. */
  let into = false;
  const toHeading = () =>
    list?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  afterNavigate(({ from, to }) => {
    if (from?.url.search !== to?.url.search) letGo = new Map();
    asking = false;
    if (!into) return;
    into = false;
    void tick().then(toHeading);
  });

  // The part they are on is in sight on the line, once the parts are in.
  $effect(() => {
    void nav;
    const at = row?.querySelector<HTMLElement>('[aria-current]');
    if (!row || !at) return;
    const x = at.offsetLeft - row.offsetLeft;
    if (x < row.scrollLeft || x + at.offsetWidth > row.scrollLeft + row.clientWidth - 32) {
      row.scrollLeft = Math.max(0, x - row.clientWidth / 4);
    }
  });

  closesUp(
    () => list,
    () => `${part}|${filters.kind}|${filters.topic}|${filters.ord}`,
    () => typed.busy
  );

  claimBarTools(() => ({
    label: m.yl_parts_label(),
    jumps:
      nav.length > 0
        ? [
            { target: 'everything', label: m.drawn_library_all(), href: partHref(null), count: failed.length + reading.length > 0 ? undefined : total, replace: part !== null },
            ...nav.map(({ part: p, count }) => ({
              target: p,
              label: PART_SAID[p](),
              href: partHref(p),
              count,
              disabled: count === 0,
              replace: part !== null,
            })),
          ]
        : [],
    current: part ?? 'everything',
    searchLabel: m.yl_search(),
  }));

  // ── The tree ────────────────────────────────────────────────────────
  const finishedRead = $derived(lib.reads.get('finished'));
  const ringCount = $derived(finishedRead === 'ok' ? parts.finished.length : null);
  let near = $state<number | null>(null);

  // ── Clear your history: it asks first ───────────────────────────────
  let asking = $state(false);
  let clearBox = $state<HTMLElement>();
  async function ask(open: boolean) {
    asking = open;
    await tick();
    clearBox?.querySelector('button')?.focus();
  }
  async function clearIt() {
    asking = false;
    await lib.clearYourHistory(() => void tick().then(toHeading));
    if (!lib.clearFailed) toast.success(m.drawn_library_cleared());
  }

  const failedLine = $derived(failedSays(part ? failed.filter((p) => p === part) : failed));
  /** A stretch of time over the lines that share it, where a part is in its own order. */
  const stretch = $derived.by(() => {
    const now = Date.now();
    if (through) {
      const mixed = filters.ord === 'short' && shown.some((h) => h.entry.minutes) && shown.some((h) => !h.entry.minutes);
      return mixed ? (held: Held) => (held.entry.minutes ? null : m.drawn_library_no_length()) : undefined;
    }
    if (!part || !GROUPED.has(part)) return undefined;
    return (held: Held) => {
      const when = whenOf(held.entry.when, now);
      return when && WHEN_WORD[when]();
    };
  });
  const turn = $derived(shown.map(playable).filter((piece) => piece !== null));
  const clear = $derived(on > 0 ? typed.href(bare) : null);
</script>

{#snippet held(one: Held, level: 3 | 4 = 3, mixed = false)}
  {@const { entry, as } = one}
  {@const row = behind.get(entry.id)}
  {#if entry.kind === 'portal'}
    {@const its = portalOf(entry)}
    <PortalLine id={entry.id} title={entry.title} href={its.href} say={its.say} stages={ringsOf(entry.id)} {level} />
  {:else if row}
    {@const its = rings.get(entry.id)}
    {@const kind = kindOf(row.content)}
    <PieceLine
      id={entry.id}
      title={entry.title}
      href={entry.href}
      image={entry.image}
      {kind}
      said={saidOf(one, row, { begun: begun.has(entry.id), finished: its ? (its.when ?? entry.when) : null, mixed })}
      how={howOf(one)}
      plays={as === 'progress' ? playable(one) : null}
      {level}
      onnear={its ? (on) => (near = on ? its.ring : near === its.ring ? null : near) : undefined}
    >
      {#snippet tools()}
        <CardMenu
          title={entry.title}
          class={as === 'progress' ? 'lib__b' : as === 'saved' ? 'it__b lib__m' : 'it__b'}
          of={() => choicesOf(one) ?? { kind, href: entry.href, save: row.content, plays: null, opens: false, length: null }}
        />
        {#if as === 'saved'}
          <button class="lib__b" type="button" aria-pressed={isSaved.has(entry.id)} aria-label={m.drawn_library_saved_of({ title: entry.title })} onclick={() => keep(one)}>
            <Icon name={isSaved.has(entry.id) ? 'saved' : 'save'} />
          </button>
        {/if}
      {/snippet}
    </PieceLine>
  {/if}
{/snippet}

{#snippet way(to: LibPart | null, label: string, count: number | null)}
  {#if count === 0 && part !== to}
    <span class="lib__0">{label} <small>0</small></span>
  {:else}
    <a
      class="ink-under"
      href={partHref(to)}
      aria-current={part === to ? 'page' : undefined}
      data-sveltekit-noscroll
      data-sveltekit-keepfocus
      data-sveltekit-replacestate={part !== null ? '' : undefined}
    >{label}{#if count !== null}{' '}<small>{count}</small>{/if}</a>
  {/if}
{/snippet}

{#snippet none(title: string, say: string, go: { href: string; label: string } | null)}
  <div class="lib__none">
    <h2 tabindex="-1">{title}</h2>
    <p>{say}</p>
    {#if go}<a class="dr-btn" href={go.href}>{go.label}</a>{/if}
  </div>
{/snippet}

{#snippet further()}
  <!-- The frame's own Search, looking through everything (`search-open.ts`). -->
  <button class="lib__far" type="button" data-seek="panel" data-words={words || undefined}><Icon name="search" /><span>{m.drawn_library_further({ org: org.name })}</span></button>
{/snippet}

<div class="dr-page dr-library">
  <div class="dr-wrap lib">
    <header class="dr-top lib__top">
      <h1>{m.yl_title()}</h1>
      <p class="lib__say">
        <Awaits value={finishedRead === 'loading' ? PENDING : ringCount} as="span">
          {#snippet waiting()}<Skeleton words={62} />{/snippet}
          {#snippet children(count)}{count === null ? m.drawn_library_tree_unread() : treeSays(count, parts.finished[0]?.title)}{/snippet}
        </Awaits>
      </p>
      <div class="lib__tree"><Tree rings={ringCount} lit={near} /></div>
    </header>

    {#if !nothing || part}
      <div class="fl-line lib__line" data-has={has || reading.length > 0 ? '' : undefined} bind:this={line}>
        <Awaits value={reading.length > 0 && !has ? PENDING : has}>
          {#snippet waiting()}<div class="fl-q lib__wait" aria-hidden="true"><Skeleton width="11rem" /></div>{/snippet}
          {#snippet children(find)}
            {#if find}
              <FindField
                value={typed.words}
                label={m.yl_search()}
                oninput={typed.type}
                onkeep={typed.keep}
                first={() => list?.querySelector<HTMLElement>('.it__l')}
              />
            {/if}
          {/snippet}
        </Awaits>
        <nav class="lib__find" aria-label={m.yl_parts_label()} bind:this={row}>
          {@render way(null, m.drawn_library_all(), null)}
          {#each nav as { part: p, count } (p)}{@render way(p, PART_SAID[p](), count)}{/each}
        </nav>
        {#if has}<FilterButton {filter} count={on} />{/if}
      </div>
    {/if}

    <Filters
      {filter}
      {groups}
      {clear}
      {line}
      replace
      some={shown.length > 0}
      show={shown.length > 0 ? m.yl_show({ things: thingsOf(filters.kind, shown.length, true) }) : m.yl_show_none()}
    >
      <div class="lib__list" bind:this={list}>
        {#if failedLine}<Failed say={failedLine} onagain={() => void lib.retry()} />{/if}

        {#if nothing && !part}
          {@render none(m.drawn_library_empty(), m.yl_not_yet_many(), {
            href: '/explore?who=open',
            label: open.length > BEGIN ? m.drawn_library_open_count({ count: String(open.length) }) : m.drawn_library_open(),
          })}
          {#if open.length > 0}
            <section class="lib__part" aria-labelledby="{uid}-begin">
              <header class="lib__h"><h2 id="{uid}-begin">{m.drawn_library_begin()}</h2></header>
              <ul class="list">
                {#each open.slice(0, BEGIN) as piece (piece.id)}
                  {@const { what, ...drawn } = cardOf(piece)}
                  {@const href = pieceHref(page.url, piece, org.slug)}
                  <ListItem {...drawn} {href} say={what}>
                    {#snippet menu()}<CardMenu title={piece.title} class="it__b" of={() => choicesFor(piece, href, org, access)} />{/snippet}
                  </ListItem>
                {/each}
              </ul>
            </section>
          {/if}
        {:else if through}
          <section class="lib__part" data-library-part={part ?? 'everything'} data-queue={m.yl_title()} aria-labelledby="{uid}-found">
            <header class="lib__h">
              <h2 id="{uid}-found" tabindex="-1" aria-live="polite">{throughTitle}</h2>
              <InTurn pieces={turn} from={m.yl_title()} />
            </header>
            <TakeOff {taken} clear={withoutWords(bare)} replace after={() => line?.querySelector<HTMLElement>('[data-filters]')} />
            {#if shown.length > 0}
              <LongList items={shown} key={(one) => `${one.as}:${one.entry.key}`} name="found:{words}" heading={stretch}>
                {#snippet line(one)}{@render held(one, 3, part === null)}{/snippet}
              </LongList>
            {:else}
              <p class="lib__nil">{m.drawn_library_nothing_say()}</p>
            {/if}
            {#if words || shown.length === 0}{@render further()}{/if}
          </section>
        {:else if part}
          <Awaits value={reading.includes(part) ? PENDING : known.has(part)}>
            {#snippet waiting()}<Bones count={6} />{/snippet}
            {#snippet children(read)}
              {#each read && part ? [part] : [] as p (p)}
                {#if parts[p].length === 0}
                  {@const { title, say, go } = NOTHING[p]}
                  {@render none(title(), say(), go && { href: go.href, label: go.label() })}
                {:else}
                  <section class="lib__part" data-library-part={p} data-queue={PART[p]()} aria-labelledby="{uid}-{p}">
                    <header class="lib__h"><h2 id="{uid}-{p}" tabindex="-1">{PART[p]()}</h2></header>
                    <LongList items={listOf(p)} key={(one) => one.entry.key} name={p} heading={stretch}>
                      {#snippet line(one)}{@render held(one, stretch ? 4 : 3)}{/snippet}
                    </LongList>
                    {#if p === 'history'}
                      <div class="lib__clear" bind:this={clearBox}>
                        {#if asking}
                          <p>{m.drawn_library_clear_sure()}</p>
                          <div>
                            <button class="dr-btn" type="button" onclick={clearIt}>{m.drawn_library_clear_yes()}</button>
                            <button class="ink-under" type="button" onclick={() => void ask(false)}>{m.drawn_library_clear_no()}</button>
                          </div>
                        {:else}
                          <button class="ink-under" type="button" disabled={lib.clearing} data-library-clear-history onclick={() => void ask(true)}>{m.yl_clear_history()}</button>
                        {/if}
                        {#if lib.clearFailed}<p role="status">{m.yl_clear_history_failed()}</p>{/if}
                      </div>
                    {/if}
                  </section>
                {/if}
              {/each}
            {/snippet}
          </Awaits>
        {:else}
          {#each LIB_PARTS as p (p)}
            {@const all = listOf(p)}
            {#if reading.includes(p) && p !== 'history'}
              <Awaits value={PENDING}>
                {#snippet waiting()}<Bones count={p === 'progress' ? 4 : 2} />{/snippet}
                {#snippet children()}{/snippet}
              </Awaits>
            {:else if all.length > 0 && p !== 'history'}
              <!-- History says nothing Finished has not just said: here it is only its way in. -->
              <section class="lib__part" data-library-part={p} data-queue={PART[p]()} aria-labelledby="{uid}-{p}">
                <header class="lib__h">
                  <h2 id="{uid}-{p}">{PART[p]()}</h2>
                  {#if all.length > SHOWN[p]}
                    <a class="ink-under" href={partHref(p)} onclick={() => (into = true)}>{m.drawn_library_see_all({ count: numberWord(all.length) })}<span class="hid">{' '}{m.drawn_library_see_in({ part: PART[p]() })}</span></a>
                  {/if}
                </header>
                <ul class="list">
                  {#each all.slice(0, SHOWN[p]) as one (one.entry.key)}{@render held(one)}{/each}
                </ul>
              </section>
            {/if}
          {/each}
          {@const gone = LIB_PARTS.filter((p) => p !== 'history' && known.has(p) && !some.includes(p))}
          <!-- While a part is still being read, nothing is said to be missing. -->
          {#if gone.length > 0 && reading.length === 0}
            <p class="lib__not">
              {m.yl_not_yet()}
              {#each gone as p, i (p)}<a class="ink-under" href={partHref(p)} onclick={() => (into = true)}>{PART[p]()}</a>{i < gone.length - 1 ? ', ' : '.'}{/each}
            </p>
          {/if}
        {/if}
      </div>
    </Filters>
  </div>
</div>
