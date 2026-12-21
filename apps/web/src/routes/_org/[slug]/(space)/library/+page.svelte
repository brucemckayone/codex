<!--
  @component OrgLibraryPage

  Your library, one page (Codex-4mxee.7.2; prototype H, kit/library.js,
  rounds L1 and L2: lib=parts, lrow=rows, lhist=part). A part for each kind
  of thing that is yours: In progress, Your portals, Saved, Bought, and
  History last. Each shows its first few as compact rows (a phone, three),
  and See all opens that part on its own page (`?part=`), its rows under a
  stretch of time where they are in their own order.

  WHERE THINGS ARE (as Watch's, round L2):
    - the parts: on a phone ONE pinned row (Filters at its start, then
      Everything and each part as chips); from 1024 wide the action bar's
      nav, with their counts. Opening a part from the whole adds a step to
      the history; moving between parts replaces it, so Back always returns
      to the whole library.
    - the filters (Kind, Topic, Order): the side panel from 1280, the bar's
      Filters from 1024, the phone's sheet. They apply to every part, stay
      while you move between parts, count what each choice would leave, and
      come only with six or more things. They live in the URL, so Search,
      opened here, looks "In your library" with the kind and topic you chose.

  DATA. What you started, bought and finished, and what you saved, are the
  browser's own stores (`libraryCollection`, `savedCollection`), drawn at
  once from this device; the library is read again only when this browser
  holds none or has sent playback since (`libraryNeedsRead`; a change made
  elsewhere moves its version, which the frame checks). Your portals and the
  topics' names come from the org's sets (Codex-4mxee.10.10: this place has
  no server load, so a move here asks nothing). A part whose read failed says so and
  keeps its place, never "Not here yet"; a part still being read holds a
  skeleton of its rows.

  A purchase or portal paused by an open payment dispute (Codex-2hxff.60)
  is dimmed and says so in its line (LibraryRow).

  CLEAR YOUR HISTORY is not here: History is your finished playback, which
  has no way to be hidden without a new column (reported, Codex-4mxee.7.2).
-->
<script lang="ts">
  import type { SavedItem } from '@codex/access';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import {
    clearHistory,
    type LibraryItem,
    libraryCollection,
    loadLibraryFromServer,
    useLiveQuery,
  } from '$lib/collections';
  import { libraryNeedsRead } from '$lib/collections/library';
  import { placeSets } from '$lib/org-copy/place-sets';
  import { libraryPageOf } from '$lib/org-copy/views/library';
  import { loadSavedFromServer, savedCollection } from '$lib/collections/saved';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import LibraryFilterGroups from '$lib/components/library/LibraryFilterGroups.svelte';
  import LibraryFilterSheet from '$lib/components/library/LibraryFilterSheet.svelte';
  import LibraryRow from '$lib/components/library/LibraryRow.svelte';
  import { ChevronLeftIcon, SlidersIcon } from '$lib/components/ui/Icon';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import {
    everyOf,
    GROUPED,
    headLine,
    LIB_PARTS,
    type LibEntry,
    type LibFilters,
    type LibPart,
    type LibWhen,
    libFiltersOn,
    libGroups,
    libHas,
    libHref,
    libraryParts,
    NO_LIB_FILTERS,
    notYetOf,
    PART_EMPTY,
    PART_NAME,
    PART_SEE_ALL_OVER,
    PART_SHORT,
    PART_SHOWN,
    partLine,
    passes,
    readLibFilters,
    readLibPart,
    refine,
    saidOf,
    thingsWord,
    WHEN_WORD,
    whenOf,
  } from '$lib/library/parts';
  import { buildContentUrl, buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';

  let { data } = $props();

  const orgId = $derived(data.org.id);
  // Your portals and the topics' names, from the org's sets.
  const fromSets = $derived(libraryPageOf(placeSets(data.org, data)));

  // ── The stores: drawn from this device at once, refreshed on mount ──────
  const libraryQuery = useLiveQuery((q) => q.from({ item: libraryCollection }), undefined, {
    ssrData: [] as LibraryItem[],
  });
  const savedQuery = useLiveQuery((q) => q.from({ saved: savedCollection }), undefined, {
    ssrData: [] as SavedItem[],
  });
  const items = $derived((libraryQuery.data ?? []) as LibraryItem[]);
  const saved = $derived((savedQuery.data ?? []) as SavedItem[]);

  type Read = 'loading' | 'ok' | 'failed';
  let libraryRead = $state<Read>('loading');
  let savedRead = $state<Read>('loading');

  /**
   * Read what is not yet read (on mount: the library only when its store
   * cannot be trusted yet, and Saved; a failed one, on Try again).
   */
  async function readStores() {
    if (libraryRead === 'loading' && !libraryNeedsRead()) libraryRead = 'ok';
    const library = libraryRead !== 'ok';
    const save = savedRead !== 'ok';
    if (library) libraryRead = 'loading';
    if (save) savedRead = 'loading';
    const [libraryOk, savedOk] = await Promise.all([
      library ? loadLibraryFromServer() : Promise.resolve(true),
      save ? loadSavedFromServer() : Promise.resolve(true),
    ]);
    libraryRead = libraryOk ? 'ok' : 'failed';
    savedRead = savedOk ? 'ok' : 'failed';
  }

  onMount(() => {
    void readStores();
  });

  // ── The parts ────────────────────────────────────────────────────────────
  const parts = $derived(
    libraryParts({
      orgId,
      items,
      saved,
      portals: fromSets.portals.ok ? fromSets.portals.value : [],
      links: {
        content: (content) => buildContentUrl(page.url, content),
        portal: (course) => buildJourneyUrl(page.url, course, { surface: 'dashboard' }),
      },
    })
  );

  const here = (list: readonly { content: { organizationId: string | null } }[]) =>
    list.some((row) => row.content.organizationId === orgId);

  /** A part is known once its read is in, or this device already holds some of it. */
  const readOf = (part: LibPart): Read =>
    part === 'portals'
      ? fromSets.portals.ok
        ? 'ok'
        : 'failed'
      : part === 'saved'
        ? savedRead === 'ok' || here(saved)
          ? 'ok'
          : savedRead
        : libraryRead === 'ok' || here(items)
          ? 'ok'
          : libraryRead;
  const reads = $derived(new Map(LIB_PARTS.map((part) => [part, readOf(part)])));
  const known = $derived(new Set(LIB_PARTS.filter((part) => reads.get(part) === 'ok')));
  const waiting = $derived(LIB_PARTS.filter((part) => reads.get(part) === 'loading'));
  const failed = $derived(LIB_PARTS.filter((part) => reads.get(part) === 'failed'));

  // ── Where you are: a part, and the filters (both in the URL) ────────────
  const part = $derived(readLibPart(page.url.searchParams));
  const filters = $derived(readLibFilters(page.url.searchParams));
  const has = $derived(libHas(parts));
  const on = $derived(has ? libFiltersOn(filters) : 0);
  const every = $derived(everyOf(parts));
  /** What the filters look through: the part you are on, or everything. */
  const scope = $derived(part ? parts[part] : every);
  const left = $derived(has ? scope.filter((entry) => passes(entry, filters)).length : scope.length);

  const topicNames = $derived(new Map(fromSets.topics.map((t) => [t.slug, t.name])));
  const topicOrder = $derived(fromSets.topics.map((t) => t.slug));
  const topicName = (slug: string): string | null => topicNames.get(slug) ?? null;
  const groups = $derived(libGroups(scope, filters, topicOrder));
  const said = $derived(saidOf(filters, topicName));

  /** The parts that hold something, with what each holds under the filters. */
  const navParts = $derived(
    LIB_PARTS.filter((p) => parts[p].length > 0).map(
      (p) => [p, has ? parts[p].filter((entry) => passes(entry, filters)).length : parts[p].length] as const
    )
  );
  const total = $derived(has ? every.filter((entry) => passes(entry, filters)).length : every.length);
  const partHref = (to: LibPart | null) => libHref(page.url, { part: to });

  function setFilters(next: LibFilters) {
    void goto(libHref(page.url, { filters: next }), {
      replaceState: true,
      noScroll: true,
      keepFocus: true,
    });
  }

  // ── The whole library ────────────────────────────────────────────────────
  const held = $derived(LIB_PARTS.filter((p) => parts[p].length > 0));
  const shown = $derived(
    held
      .map((p) => ({ part: p, all: parts[p], list: refine(parts[p], filters, has) }))
      .filter((s) => on === 0 || s.list.length > 0)
  );
  const sections = $derived(
    LIB_PARTS.flatMap((p) => {
      const s = shown.find((x) => x.part === p);
      if (s) return [{ key: p, part: p, wait: false, list: s.list }];
      return waiting.includes(p) && on === 0 ? [{ key: p, part: p, wait: true, list: [] as LibEntry[] }] : [];
    })
  );
  const gone = $derived(on ? [] : notYetOf(parts, known));
  const first = $derived(known.size === LIB_PARTS.length && held.length === 0);
  const line = $derived(
    part
      ? known.has(part)
        ? partLine(parts, part)
        : m.yl_loading()
      : waiting.length === 0
        ? headLine(parts)
        : m.yl_loading()
  );

  /** The failure, said once: the library's store, or the parts that failed. */
  const failedLine = $derived.by(() => {
    const own = part ? failed.filter((p) => p === part) : failed;
    if (own.length === 0) return null;
    if (own.some((p) => p !== 'portals' && p !== 'saved')) return m.yl_failed_all();
    const names = own.map((p) => PART_NAME[p]());
    const [a, b] = names;
    return m.yl_failed({ parts: b ? m.yl_and({ a: a ?? '', b }) : (a ?? '') });
  });

  async function retry() {
    if (failed.includes('portals')) {
      await goto(page.url, { invalidateAll: true, replaceState: true, noScroll: true, keepFocus: true });
    }
    if (failed.some((p) => p !== 'portals')) await readStores();
  }

  // ── Clear your history (H's foot of the History page; it does not ask) ──
  let clearing = $state(false);
  let clearFailed = $state(false);
  let title = $state<HTMLHeadingElement>();

  async function clearYourHistory() {
    if (clearing) return;
    clearing = true;
    clearFailed = false;
    // The store is stamped before the write leaves, so the rows, and this
    // button, go at once: the heading keeps the place, never the body.
    const done = clearHistory(orgId);
    title?.focus();
    const ok = await done;
    clearing = false;
    clearFailed = !ok;
  }

  // ── A part's own page: rows under a stretch of time ─────────────────────
  const partList = $derived(part ? refine(parts[part], filters, has) : []);
  const timed = $derived(
    part !== null && GROUPED.has(part) && filters.ord === 'recent'
  );
  const runs = $derived.by(() => {
    const now = Date.now();
    const out: { key: string; when: LibWhen | null; rows: LibEntry[] }[] = [];
    for (const entry of partList) {
      const when = timed ? whenOf(entry.when, now) : null;
      const last = out.at(-1);
      if (last && last.when === when) last.rows.push(entry);
      else out.push({ key: `${when ?? 'all'}-${out.length}`, when, rows: [entry] });
    }
    return out;
  });

  // ── The action bar, from 1024: the parts, then Filters below 1280 ───────
  let sheetOpen = $state(false);
  claimBarTools(() => ({
    label: m.yl_parts_label(),
    jumps:
      navParts.length > 0
        ? [
            {
              target: 'everything',
              label: m.yl_everything(),
              href: partHref(null),
              count: total,
              replace: part !== null,
            },
            ...navParts.map(([p, n]) => ({
              target: p,
              label: PART_SHORT[p](),
              href: partHref(p),
              count: n,
              disabled: n === 0,
              replace: part !== null,
            })),
          ]
        : [],
    current: part ?? 'everything',
    searchLabel: m.yl_search(),
    pane: has,
    actions: has
      ? [
          {
            id: 'filters',
            label: m.yl_filters(),
            ariaLabel: on ? m.yl_filters_on({ count: String(on) }) : m.yl_filters(),
            icon: 'filters' as const,
            count: on,
            open: sheetOpen,
            onclick: () => (sheetOpen = true),
          },
        ]
      : [],
  }));

  // The pinned row keeps the chosen chip in view, inside itself (a script
  // scroll of the row alone: it has no snap to fight it).
  let row = $state<HTMLElement | null>(null);
  $effect(() => {
    // Read the chips too: opened cold, a part's chip arrives with the library
    // read, after the first paint, and must still come into view (H's row).
    if (navParts.length === 0) return;
    const chip = row?.querySelector<HTMLElement>(`[data-part-chip="${part ?? ''}"]`);
    if (!row || !chip) return;
    const at = chip.offsetLeft - row.offsetLeft;
    if (at < row.scrollLeft || at + chip.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: Math.max(0, at - row.clientWidth / 4), behavior: 'auto' });
    }
  });

  const panelId = $props.id();

  // A client-only mark: hydrated, its handlers live (e2e waits for it).
  let ready = $state(false);
  $effect(() => {
    ready = true;
  });
</script>

<svelte:head>
  <title>{part ? PART_NAME[part]() : m.yl_title()} | {data.org.name}</title>
</svelte:head>

{#snippet partChip(to: LibPart | null, label: string, count: number)}
  {#if count === 0 && part !== to}
    <span class="lb-chip" aria-disabled="true" data-part-chip={to ?? ''}>
      <span>{label}</span><b class="lb-n">{count}</b>
    </span>
  {:else}
    <a
      class="lb-chip"
      href={partHref(to)}
      aria-current={part === to ? 'page' : undefined}
      data-part-chip={to ?? ''}
      data-sveltekit-replacestate={part !== null ? '' : undefined}
    >
      <span>{label}</span><b class="lb-n">{count}</b>
    </a>
  {/if}
{/snippet}

{#snippet clearButton(label: string)}
  <button type="button" class="lb-more" onclick={() => setFilters(NO_LIB_FILTERS)}>{label}</button>
{/snippet}

{#snippet sumLine(count: number, of: number)}
  <p class="lb-sum" aria-live="polite">
    {said
      ? m.yl_sum({ shown: String(count), things: thingsWord(of), said })
      : m.yl_sum_plain({ shown: String(count), things: thingsWord(of) })}
    {@render clearButton(m.yl_clear_filters())}
  </p>
{/snippet}

{#snippet noneLeft()}
  <p class="lb-empty">
    {said ? m.yl_none_left({ said }) : m.yl_none_left_plain()}
    {@render clearButton(m.yl_clear_filters())}
  </p>
{/snippet}

{#snippet waitRows(count: number)}
  <div class="lb-rows" aria-hidden="true">
    {#each { length: count }, i (i)}
      <Skeleton class="lb-skel" width="100%" height="100%" />
    {/each}
  </div>
{/snippet}

{#snippet failure(words: string)}
  <div class="lb-failed" role="status">
    <p>{words}</p>
    <button type="button" class="lb-retry" onclick={retry}>{m.yl_retry()}</button>
  </div>
{/snippet}

<div
  class="lb"
  data-library
  data-part={part ?? undefined}
  data-tools={has ? '' : undefined}
  data-ready={ready ? '' : undefined}
>
  <header class="lb-head">
    {#if part}
      <p class="lb-back">
        <a href={partHref(null)} data-sveltekit-replacestate
          ><ChevronLeftIcon size={16} />{m.yl_title()}</a
        >
      </p>
    {/if}
    <h1 class="lb-title" tabindex="-1" bind:this={title}>{part ? PART_NAME[part]() : m.yl_title()}</h1>
    <p class="lb-line">{line}</p>
  </header>

  {#if navParts.length > 0}
    <div class="lb-bar" data-library-bar>
      {#if has}
        <button
          type="button"
          class="lb-chip lb-chip--filters"
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          aria-label={on ? m.yl_filters_on({ count: String(on) }) : m.yl_filters()}
          onclick={() => (sheetOpen = true)}
        >
          <SlidersIcon size={16} />
          {#if on}<b class="lb-badge">{on}</b>{/if}
        </button>
      {/if}
      <nav class="lb-bar__chips" aria-label={m.yl_parts_label()} bind:this={row}>
        {@render partChip(null, m.yl_everything(), total)}
        {#each navParts as [p, n] (p)}
          {@render partChip(p, PART_SHORT[p](), n)}
        {/each}
      </nav>
    </div>
  {/if}

  <div class="lb-body">
    <div class="lb-main">
      {#if failedLine}
        {@render failure(failedLine)}
      {/if}

      {#if part}
        <!-- A part's own page. -->
        <section class="lb-part lb-part--page" data-library-part={part} aria-label={PART_NAME[part]()}>
          <Awaits value={reads.get(part) === 'loading' ? PENDING : true}>
          {#snippet waiting()}
            {@render waitRows(4)}
          {/snippet}
          {#snippet children()}
          {#if known.has(part) && parts[part].length === 0}
            <p class="lb-empty">{PART_EMPTY[part]()}</p>
          {:else if known.has(part)}
            {#if on && partList.length > 0}
              {@render sumLine(partList.length, parts[part].length)}
            {/if}
            {#if partList.length === 0}
              {@render noneLeft()}
            {:else}
              <div class="lb-rows">
                {#each runs as run (run.key)}
                  {#if run.when}
                    <p class="lb-when">{WHEN_WORD[run.when]()}</p>
                  {/if}
                  {#each run.rows as entry (entry.key)}
                    <LibraryRow {entry} />
                  {/each}
                {/each}
              </div>
            {/if}
            {#if part === 'history'}
              <p class="lb-foot">
                <button
                  type="button"
                  class="lb-more"
                  data-library-clear-history
                  disabled={clearing}
                  onclick={clearYourHistory}>{m.yl_clear_history()}</button
                >
              </p>
              {#if clearFailed}
                <p class="lb-empty" role="status">{m.yl_clear_history_failed()}</p>
              {/if}
            {/if}
          {/if}
          {/snippet}
          </Awaits>
        </section>
      {:else if first}
        <!-- Nothing at all: what will live here, and one way in. -->
        <section class="lb-first" aria-labelledby="{panelId}-first">
          <h2 class="lb-first__h" id="{panelId}-first">{m.yl_first_heading()}</h2>
          <p class="lb-first__line">{m.yl_first_line()}</p>
          <ul class="lb-first__list">
            {#each ['progress', 'saved', 'bought'] as const as p (p)}
              <li><b>{PART_NAME[p]()}</b><span>{PART_EMPTY[p]()}</span></li>
            {/each}
          </ul>
          <a class="lb-browse" href="/browse">{m.yl_first_browse({ org: data.org.name })}</a>
        </section>
      {:else}
        {#if on && shown.length > 0}
          {@render sumLine(total, every.length)}
        {:else if on}
          {@render sumLine(0, every.length)}
          {@render noneLeft()}
        {/if}
        {#each sections as s (s.key)}
          <section class="lb-part" data-library-part={s.part} aria-labelledby="{panelId}-{s.part}">
            <header class="lb-phead">
              <h2 class="lb-h" id="{panelId}-{s.part}">
                {PART_NAME[s.part]()}<Awaits value={s.wait ? PENDING : s.list.length} as="span">
                  {#snippet children(n)}{' '}<span class="lb-h__n">{n}</span>{/snippet}
                </Awaits>
              </h2>
              <Awaits value={s.wait ? PENDING : s.list.length}>
                {#snippet children(n)}
                  {#if n > PART_SEE_ALL_OVER}
                    <a class="lb-see" href={partHref(s.part)}>
                      {m.yl_see_all()}<span class="sr-only">: {PART_NAME[s.part]()}</span>
                    </a>
                  {/if}
                {/snippet}
              </Awaits>
            </header>
            <Awaits value={s.wait ? PENDING : s.list}>
              {#snippet waiting()}
                {@render waitRows(2)}
              {/snippet}
              {#snippet children(list)}
                <div class="lb-rows">
                  {#each list.slice(0, PART_SHOWN) as entry (entry.key)}
                    <LibraryRow {entry} />
                  {/each}
                </div>
              {/snippet}
            </Awaits>
          </section>
        {/each}
        {#if gone.length > 0}
          <p class="lb-notyet">
            <b>{m.yl_not_yet()}</b>
            {gone.map((p) => PART_NAME[p]()).join(', ')}.
            {gone.length === 1 && gone[0] ? PART_EMPTY[gone[0]]() : m.yl_not_yet_many()}
          </p>
        {/if}
      {/if}
    </div>

    {#if has}
      <aside class="lb-panel" data-library-panel aria-label={m.yl_filters()}>
        <section class="lb-pane" aria-labelledby="{panelId}-filters">
          <header class="lb-pane__head">
            <h2 class="lb-pane__h" id="{panelId}-filters">{m.yl_filters()}</h2>
            {#if on}
              {@render clearButton(m.yl_clear())}
            {/if}
          </header>
          <p class="lb-pane__sum" aria-live="polite">
            {on && left !== scope.length
              ? m.yl_of({ shown: String(left), things: thingsWord(scope.length) })
              : thingsWord(scope.length)}
          </p>
          <LibraryFilterGroups
            {groups}
            {filters}
            {part}
            {topicName}
            onchange={setFilters}
            id="{panelId}-pf"
          />
        </section>
      </aside>
    {/if}
  </div>
</div>

{#if has}
  <LibraryFilterSheet
    open={sheetOpen}
    onOpenChange={(next) => (sheetOpen = next)}
    {scope}
    {filters}
    {part}
    {topicOrder}
    {topicName}
    onchange={setFilters}
  />
{/if}

<style>
  /* The frame's page column, as For you and the kind views draw it. */
  .lb {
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
    .lb {
      --_top: var(--space-6);
      --_gutter: var(--space-4);
      padding-block-end: var(--space-12);
    }
  }

  .lb-head {
    display: grid;
    gap: var(--space-1);
  }

  .lb-title {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-weight: var(--font-semibold);
    font-size: var(--text-2xl);
    line-height: var(--leading-tight);
    letter-spacing: var(--tracking-tight);
  }

  .lb-title:focus {
    outline: none;
  }

  .lb-line {
    margin: 0;
    color: var(--color-text-secondary);
    text-wrap: pretty;
  }

  .lb-back {
    margin: 0;
    font-size: var(--text-sm);
  }

  /* H's way back: a chevron, no underline until hover (topics.css .tp-back). */
  .lb-back a {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding-block: var(--space-1);
    color: var(--color-link);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    text-decoration: none;
    text-underline-offset: var(--space-0-5);
  }

  .lb-back a:hover {
    text-decoration: underline;
  }

  .lb-see,
  .lb-more {
    color: var(--color-link);
    font: inherit;
    font-size: var(--text-sm);
    text-decoration: underline;
    text-underline-offset: var(--space-0-5);
  }

  .lb-more {
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  .lb-more:disabled {
    cursor: progress;
  }

  /* The foot of a part's page, a step below its rows (H's `.lb-foot`). */
  .lb-foot {
    margin: var(--space-4) 0 0;
  }

  .lb-back a:focus-visible,
  .lb-see:focus-visible,
  .lb-more:focus-visible,
  .lb-retry:focus-visible,
  .lb-browse:focus-visible,
  .lb-chip:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* Under 1280 wide, a part's page has the pinned bar's Everything (the
     phone's row, or the action bar from 1024) for the way back, as H. */
  @media (--below-xl) {
    .lb[data-part] .lb-back {
      display: none;
    }
  }

  /* ── The pinned row (the phone's frame, under 1024) ──────────────── */
  .lb-bar {
    position: sticky;
    inset-block-start: var(--frame-top-h, 0px);
    z-index: var(--z-sticky);
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-inline-size: 0;
    margin-inline: calc(-1 * var(--_gutter));
    padding: var(--space-2) var(--_gutter);
    border-block-end: var(--border-width) var(--border-style) var(--color-border);
    background: color-mix(in oklab, var(--color-background) 84%, transparent);
    -webkit-backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
  }

  @media (--breakpoint-lg) {
    .lb-bar {
      display: none;
    }
  }

  /* The chips slide inside the row; the page never scrolls sideways. */
  .lb-bar__chips {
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

  .lb-bar__chips::-webkit-scrollbar {
    display: none;
  }

  .lb-chip {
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
    text-decoration: none;
    cursor: pointer;
  }

  .lb-chip[aria-current='page'] {
    border-color: var(--color-interactive);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
  }

  .lb-chip[aria-disabled='true'] {
    opacity: var(--opacity-50);
    cursor: default;
  }

  .lb-chip--filters {
    padding-inline: var(--space-2);
  }

  .lb-badge {
    display: grid;
    place-items: center;
    min-inline-size: var(--space-5);
    block-size: var(--space-5);
    border-radius: var(--radius-full);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
    font-size: var(--text-xs);
  }

  .lb-n {
    font-weight: var(--font-semibold);
    font-variant-numeric: tabular-nums;
  }

  /* ── The page and the side panel ─────────────────────────────────── */
  .lb-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-8);
    align-items: start;
  }

  .lb-main {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-6);
    min-inline-size: 0;
    align-content: start;
  }

  .lb-panel {
    display: none;
  }

  /* THE SIDE PANEL, from 1280: a full-height column against the page's
     right edge, behind a rule (the kind views' panel; prototype H,
     kit/app.css `.ap-pane`). It spans the view's rows and sticks at the
     top, so it runs from the top of the window as you scroll. */
  @media (--breakpoint-xl) {
    .lb[data-tools] {
      grid-template-columns: minmax(0, 1fr) var(--container-drawer);
      column-gap: var(--space-8);
      /* Against the WINDOW's right edge, not the column's: past
         --container-max the capped column left a gap after the panel, and
         the action bar (ActionBar `[data-pane]`) places itself as if the
         panel were flush right. As KindView. */
      max-inline-size: none;
      padding-inline-end: 0;
    }

    .lb[data-tools] .lb-body {
      display: contents;
    }

    .lb[data-tools] .lb-head,
    .lb[data-tools] .lb-main {
      grid-column: 1;
    }

    .lb-panel {
      grid-column: 2;
      grid-row: 1 / span 3;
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
  }

  .lb-pane {
    display: grid;
    gap: var(--space-3);
  }

  .lb-pane__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .lb-pane__h {
    margin: 0;
    color: var(--color-text);
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
  }

  .lb-pane__sum {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  /* ── The parts ───────────────────────────────────────────────────── */
  .lb-part {
    display: grid;
    gap: var(--space-3);
    min-inline-size: 0;
  }

  /* A part's space before the next, and its head's before its rows, as H's
     (`.lb-part + .lb-part`, `.ap-head`). */
  .lb-part + .lb-part {
    margin-block-start: var(--space-8);
  }

  .lb-phead {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-4);
    margin-block-end: var(--space-3);
  }

  .lb-h {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-weight: var(--font-semibold);
    font-size: var(--text-lg);
    line-height: var(--leading-snug);
  }

  .lb-h__n {
    margin-inline-start: var(--space-1);
    color: var(--color-text-tertiary);
    font-family: var(--font-sans);
    font-size: var(--text-sm);
    font-weight: var(--font-normal);
    font-variant-numeric: tabular-nums;
  }

  .lb-rows {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-2);
  }

  @media (--breakpoint-sm) {
    .lb-rows {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--container-sm) / 2)), 1fr));
      column-gap: var(--space-4);
    }
  }

  /* On a phone the whole library shows three of each part; See all has the
     rest (its own page). */
  @media (--below-sm) {
    .lb-part:not(.lb-part--page) .lb-rows > :global(:nth-child(n + 4)) {
      display: none;
    }
  }

  .lb-rows > :global(.lb-skel) {
    block-size: calc(var(--tap-target-min) * 1.3 + 2 * var(--space-2));
    border-radius: var(--radius-md);
  }

  /* The time a group of rows shares, said once above them. */
  .lb-when {
    grid-column: 1 / -1;
    margin: var(--space-2) 0 0;
    color: var(--color-text-tertiary);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
  }

  .lb-when:first-child {
    margin-block-start: 0;
  }

  .lb-notyet,
  .lb-empty,
  .lb-sum {
    margin: 0;
    max-inline-size: 60ch;
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
    line-height: var(--leading-normal);
  }

  /* After the last part, the room a part leaves before the next (H's
     `.lb-notyet` margin, as `.lb-part + .lb-part`). */
  .lb-part + .lb-notyet {
    margin-block-start: var(--space-8);
  }

  .lb-notyet b {
    color: var(--color-text);
    font-weight: var(--font-semibold);
  }

  /* A read that failed keeps its place and says so (never "Not here yet"). */
  .lb-failed {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-4);
    padding: var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-secondary);
  }

  .lb-failed p {
    margin: 0;
    color: var(--color-text);
    font-size: var(--text-sm);
  }

  .lb-retry,
  .lb-browse {
    display: inline-flex;
    align-items: center;
    min-block-size: var(--tap-target-min);
    padding-inline: var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    text-decoration: none;
    cursor: pointer;
  }

  .lb-browse {
    border-color: var(--color-interactive);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
  }

  /* Nothing at all: what will live here, and one way in. */
  .lb-first {
    display: grid;
    justify-items: start;
    gap: var(--space-3);
    max-inline-size: var(--container-sm);
    padding: var(--space-6);
    border-radius: var(--radius-lg);
    background: var(--color-surface-secondary);
  }

  .lb-first__h {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    line-height: var(--leading-tight);
  }

  .lb-first__line {
    margin: 0;
    color: var(--color-text-secondary);
  }

  .lb-first__list {
    display: grid;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .lb-first__list li {
    display: grid;
    gap: var(--space-1);
  }

  .lb-first__list span {
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
  }
</style>
