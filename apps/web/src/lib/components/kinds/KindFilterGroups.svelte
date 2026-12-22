<!--
  @component KindFilterGroups

  Browse's filters (Codex-4mxee.6.1; prototype H, kit/topics.js
  `filterGroups`, round 5c): Who can play it, Length and Order, each a row of
  buttons that carry the count they would leave ("I really hate the
  drop-downs"). A group shows only where there is a choice: no Who for
  someone with everything open, no Length where no piece has one. One tap
  acts: pressing the chosen one again turns it off.

  The same groups sit in the side panel (1280 and up), the filter sheet and a
  topic's Everything; `id` keeps their labels apart.
-->
<script lang="ts">
  import {
    type FilterContext,
    type Filters,
    LENGTH_SPLIT,
    type Len,
    lenChoices,
    type Ord,
    ordChoices,
    type Piece,
    type Who,
    whoChoices,
  } from '$lib/kinds/filters';
  import * as m from '$paraglide/messages';

  interface Props {
    /** Every piece the filters choose among (with no filter on). */
    pieces: readonly Piece[];
    filters: Filters;
    ctx: FilterContext;
    onchange: (next: Filters) => void;
    id: string;
  }

  const { pieces, filters, ctx, onchange, id }: Props = $props();

  const who = $derived(whoChoices(pieces, filters, ctx));
  const len = $derived(lenChoices(pieces, filters, ctx));
  const ord = $derived(ordChoices(pieces));
  const split = $derived(LENGTH_SPLIT[ctx.split]);

  const WHO_WORD: Record<Who, () => string> = {
    open: m.kind_who_open,
    member: m.kind_who_member,
    buy: m.kind_who_buy,
  };
  const ORD_WORD: Record<Ord, () => string> = {
    new: m.kind_ord_new,
    old: m.kind_ord_old,
    short: m.kind_ord_short,
  };
  const lenWord = (value: Len): string =>
    value === 'short'
      ? m.kind_len_short({ min: String(split[0]) })
      : value === 'mid'
        ? m.kind_len_mid({ from: String(split[0]), to: String(split[1]) })
        : m.kind_len_long({ min: String(split[1]) });
</script>

{#snippet chip(label: string, count: number | null, on: boolean, press: () => void)}
  <button
    type="button"
    class="kf__chip"
    aria-pressed={on}
    disabled={count === 0 && !on}
    onclick={press}
  >
    <span>{label}</span>
    {#if count !== null}<b class="kf__n">{count}</b>{/if}
  </button>
{/snippet}

<div class="kf">
  {#if who.length > 0}
    <div class="kf__group" role="group" aria-labelledby="{id}-who">
      <p class="kf__label" id="{id}-who">{m.kind_who()}</p>
      <div class="kf__chips">
        {#each who as choice (choice.value)}
          {@render chip(WHO_WORD[choice.value](), choice.count, filters.who === choice.value, () =>
            onchange({ ...filters, who: filters.who === choice.value ? null : choice.value })
          )}
        {/each}
      </div>
    </div>
  {/if}
  {#if len.length > 0}
    <div class="kf__group" role="group" aria-labelledby="{id}-len">
      <p class="kf__label" id="{id}-len">{m.kind_len()}</p>
      <div class="kf__chips">
        {#each len as choice (choice.value)}
          {@render chip(lenWord(choice.value), choice.count, filters.len === choice.value, () =>
            onchange({ ...filters, len: filters.len === choice.value ? null : choice.value })
          )}
        {/each}
      </div>
    </div>
  {/if}
  {#if ord.length > 1}
    <div class="kf__group" role="group" aria-labelledby="{id}-ord">
      <p class="kf__label" id="{id}-ord">{m.kind_ord()}</p>
      <div class="kf__chips">
        {#each ord as value (value)}
          {@render chip(ORD_WORD[value](), null, filters.ord === value, () =>
            onchange({ ...filters, ord: value })
          )}
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .kf {
    display: grid;
    gap: var(--space-4);
  }

  .kf__group {
    display: grid;
    gap: var(--space-2);
  }

  .kf__label {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    color: var(--color-text-secondary);
  }

  .kf__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .kf__chip {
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
    transition:
      background-color var(--duration-fast) var(--ease-out),
      border-color var(--duration-fast) var(--ease-out);
  }

  .kf__chip:hover:not(:disabled) {
    background: var(--color-surface-secondary);
  }

  .kf__chip[aria-pressed='true'] {
    border-color: var(--color-interactive);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
  }

  .kf__chip:disabled {
    opacity: var(--opacity-50);
    cursor: default;
  }

  .kf__chip:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .kf__n {
    font-weight: var(--font-semibold);
    font-variant-numeric: tabular-nums;
  }

  @media (prefers-reduced-motion: reduce) {
    .kf__chip {
      transition: none;
    }
  }
</style>
