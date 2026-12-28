<!--
  @component PortalList

  The studio's list of portals, and where a new one starts. Each row says the
  one thing its portal wants next.

  THREE ANSWERS, NEVER CONFUSED: still reading, could not be read, and read.
  "Make your first portal" is only ever said of a list that was read and is
  empty. What the portals earned comes in a request of its own, after the list,
  and when it fails the list stays and only the money is missing.

  @prop rows       The portals; null while they are being read
  @prop failed     Why they could not be read; null when they could
  @prop onagain    Read them again
  @prop earnings   What each earned in the last 30 days; null while unknown
  @prop moneyFailed  The earnings could not be read
  @prop filter     Which are shown
  @prop onfilter   Show others
-->
<script lang="ts">
  import type {
    PortalEarnings,
    PortalRow,
    PortalState,
  } from '@codex/shared-types';
  import { PlusIcon } from '$lib/components/ui/Icon';
  import { formatCleanPrice } from '$lib/page-builder/offer-paths';
  import { inOrder, longestOf, sumLine } from '$lib/portal-maker/row-words';
  import * as m from '$paraglide/messages';
  import PortalListRow from './PortalListRow.svelte';

  type Filter = PortalState | 'all';

  interface Props {
    rows: readonly PortalRow[] | null;
    failed?: string | null;
    onagain: () => void;
    earnings: readonly PortalEarnings[] | null;
    moneyFailed?: boolean;
    filter?: Filter;
    onfilter: (filter: Filter) => void;
    onfront: (row: PortalRow, on: boolean) => void;
  }

  const {
    rows,
    failed = null,
    onagain,
    earnings,
    moneyFailed = false,
    filter = 'all',
    onfilter,
    onfront,
  }: Props = $props();

  const LABELS: Record<Filter, () => string> = {
    all: () => m.portal_maker_list_all(),
    live: () => m.portal_maker_list_live(),
    draft: () => m.portal_maker_list_draft(),
    off: () => m.portal_maker_list_off(),
  };

  const all = $derived(rows ?? []);
  const counts = $derived({
    all: all.length,
    live: all.filter((row) => row.state === 'live').length,
    draft: all.filter((row) => row.state === 'draft').length,
    off: all.filter((row) => row.state === 'off').length,
  });
  const filters = $derived(
    (['all', 'live', 'draft', 'off'] as const).filter(
      (id) => id === 'all' || counts[id]
    )
  );
  // The last draft was published while only drafts were shown: show them all.
  const shownFilter = $derived(counts[filter] ? filter : 'all');
  const shown = $derived(
    inOrder(
      shownFilter === 'all' ? all : all.filter((row) => row.state === shownFilter)
    )
  );
  const longest = $derived(longestOf(all));

  const byPortal = $derived(
    earnings && new Map(earnings.map((one) => [one.id, one]))
  );
  const sum = $derived.by(() => {
    if (!rows) return '';
    const total = earnings?.reduce((pence, one) => pence + one.pence, 0);
    if (total === undefined) return sumLine(rows, undefined);
    return sumLine(rows, total ? formatCleanPrice(total) : null);
  });
</script>

<div class="portals">
  <header class="portals__head">
    <div>
      <h1>{m.portal_maker_list_title()}</h1>
      {#if all.length && sum}<p>{sum}</p>{/if}
      {#if moneyFailed && all.length}
        <p role="status">{m.portal_maker_list_money_failed()}</p>
      {/if}
    </div>
    {#if all.length}
      <a class="portals__new" href="/studio/portals/new">
        <PlusIcon size={18} />
        {m.portal_maker_list_new()}
      </a>
    {/if}
  </header>

  {#if failed}
    <div class="portals__say" role="alert">
      <h2>{m.portal_maker_list_failed()}</h2>
      <p>{failed}</p>
      <button type="button" class="portals__press" onclick={onagain}>
        {m.portal_maker_list_again()}
      </button>
    </div>
  {:else if !rows}
    <p class="sr-only" role="status">{m.portal_maker_list_reading()}</p>
    <div class="portals__waiting" aria-hidden="true">
      {#each [1, 2, 3] as i (i)}<span></span>{/each}
    </div>
  {:else if !rows.length}
    <div class="portals__say">
      <h2>{m.portal_maker_list_empty_title()}</h2>
      <p>{m.portal_maker_list_empty_body()}</p>
      <a class="portals__new" href="/studio/portals/new">
        <PlusIcon size={18} />
        {m.portal_maker_list_new()}
      </a>
    </div>
  {:else}
    <!-- "All" and one other are the same list twice. -->
    {#if all.length > 2 && filters.length > 2}
      <div class="portals__filter" role="group" aria-label={m.portal_maker_list_filter()}>
        {#each filters as id (id)}
          <button
            type="button"
            aria-pressed={id === shownFilter}
            onclick={() => onfilter(id)}
          >
            {LABELS[id]()} <span>{counts[id]}</span>
          </button>
        {/each}
      </div>
    {/if}
    <ol class="portals__rows">
      {#each shown as row (row.id)}
        <PortalListRow
          {row}
          {longest}
          earnings={byPortal ? (byPortal.get(row.id) ?? null) : undefined}
          {onfront}
        />
      {/each}
    </ol>
  {/if}
  <div class="portals__back">
    <p>{m.portal_maker_list_back()}</p>
    <a href="/studio/journeys">{m.portal_maker_list_back_go()}</a>
  </div>
</div>

<style>
  .portals {
    display: grid;
    gap: var(--space-5);
    width: 100%;
  }

  .portals__head {
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .portals__head h1 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    font-weight: var(--font-semibold);
    line-height: var(--leading-tight);
    color: var(--color-heading, var(--color-text));
  }

  .portals__head p {
    margin: var(--space-1) 0 0;
    max-width: var(--measure-lede);
    color: var(--color-text-secondary);
  }

  .portals__new,
  .portals__press {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--space-11);
    padding-inline: var(--space-4);
    border: 0;
    border-radius: var(--radius-button, var(--radius-md));
    background-color: var(--color-interactive);
    color: var(--color-on-interactive);
    font: inherit;
    font-weight: var(--font-semibold);
    text-decoration: none;
    cursor: pointer;
    transition: var(--transition-colors);
  }

  .portals__new:hover,
  .portals__press:hover {
    background-color: var(--color-interactive-hover);
    color: var(--color-on-interactive-hover);
  }

  .portals__back {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--space-4);
  }

  .portals__back p {
    margin: 0;
    max-width: none;
    color: var(--color-text-secondary);
  }

  .portals__back a {
    display: inline-flex;
    align-items: center;
    min-height: var(--space-11);
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .portals__filter {
    display: flex;
    gap: var(--space-5);
    overflow-x: auto;
    border-bottom: var(--border-width) var(--border-style) var(--color-border);
  }

  .portals__filter button {
    flex: none;
    min-height: var(--space-11);
    padding: 0;
    border: 0;
    border-bottom: var(--border-width-thick) solid transparent;
    background: none;
    color: var(--color-text-secondary);
    font: inherit;
    cursor: pointer;
  }

  .portals__filter button[aria-pressed='true'] {
    border-color: var(--color-text);
    color: var(--color-text);
    font-weight: var(--font-medium);
  }

  .portals__rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .portals__say {
    display: grid;
    justify-items: start;
    gap: var(--space-3);
    padding-block: var(--space-8);
  }

  .portals__say h2 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    color: var(--color-heading, var(--color-text));
  }

  .portals__say p {
    margin: 0;
    max-width: var(--measure-lede);
    color: var(--color-text-secondary);
  }

  .portals__waiting {
    display: grid;
    gap: var(--space-4);
  }

  .portals__waiting span {
    height: var(--space-20);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
    animation: portals-wait var(--duration-slower) var(--ease-default) infinite alternate;
  }

  @keyframes portals-wait {
    to {
      opacity: var(--opacity-50, 0.5);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .portals__waiting span {
      animation: none;
    }
  }

  .portals :is(a, button):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
