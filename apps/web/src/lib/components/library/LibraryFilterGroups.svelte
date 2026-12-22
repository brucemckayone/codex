<!--
  @component LibraryFilterGroups

  Your library's filters (Codex-4mxee.7.2; prototype H, kit/library.js
  `groups`, round L2): Kind, Topic and Order, as Watch's are, each a row of
  buttons with the count it would leave ("I really hate the drop-downs").
  Kind and Topic show only where there is a choice; Order's first word is
  the part's own ("Last played", "Last saved"). One tap acts: pressing the
  chosen one again turns it off.

  The same groups sit in the side panel (1280 and up) and the filter sheet;
  `id` keeps their labels apart. The look is the kind views' chips
  (KindFilterGroups), so the two read as one set of filters.
-->
<script lang="ts">
  import {
    KIND_MANY,
    type LibFilters,
    type LibGroups,
    type LibPart,
    ORDER_WORD,
  } from '$lib/library/parts';
  import * as m from '$paraglide/messages';

  interface Props {
    groups: LibGroups;
    filters: LibFilters;
    /** The part you are on, for Order's own word; null on the whole library. */
    part: LibPart | null;
    topicName: (slug: string) => string | null;
    onchange: (next: LibFilters) => void;
    id: string;
  }

  const { groups, filters, part, topicName, onchange, id }: Props = $props();
</script>

{#snippet chip(label: string, count: number | null, on: boolean, press: () => void)}
  <button
    type="button"
    class="lf__chip"
    aria-pressed={on}
    disabled={count === 0 && !on}
    onclick={press}
  >
    <span>{label}</span>
    {#if count !== null}<b class="lf__n">{count}</b>{/if}
  </button>
{/snippet}

<div class="lf">
  {#if groups.kind.length > 0}
    <div class="lf__group" role="group" aria-labelledby="{id}-kind">
      <p class="lf__label" id="{id}-kind">{m.yl_kind()}</p>
      <div class="lf__chips">
        {#each groups.kind as choice (choice.value ?? '')}
          {@render chip(choice.value ? KIND_MANY[choice.value]() : m.yl_kind_all(), choice.count, choice.pressed, () =>
            onchange({ ...filters, kind: choice.pressed && choice.value ? null : choice.value })
          )}
        {/each}
      </div>
    </div>
  {/if}
  {#if groups.topic.length > 0}
    <div class="lf__group" role="group" aria-labelledby="{id}-topic">
      <p class="lf__label" id="{id}-topic">{m.yl_topic()}</p>
      <div class="lf__chips">
        {#each groups.topic as choice (choice.value ?? '')}
          {@render chip(
            choice.value ? (topicName(choice.value) ?? choice.value) : m.yl_topic_all(),
            choice.count,
            choice.pressed,
            () => onchange({ ...filters, topic: choice.pressed && choice.value ? null : choice.value })
          )}
        {/each}
      </div>
    </div>
  {/if}
  <div class="lf__group" role="group" aria-labelledby="{id}-ord">
    <p class="lf__label" id="{id}-ord">{m.yl_order()}</p>
    <div class="lf__chips">
      {#each groups.ord as choice (choice.value)}
        {@render chip(ORDER_WORD[choice.value](part), null, choice.pressed, () =>
          onchange({ ...filters, ord: choice.value })
        )}
      {/each}
    </div>
  </div>
</div>

<style>
  .lf {
    display: grid;
    gap: var(--space-4);
  }

  .lf__group {
    display: grid;
    gap: var(--space-2);
  }

  .lf__label {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    color: var(--color-text-secondary);
  }

  .lf__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .lf__chip {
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

  .lf__chip:hover:not(:disabled) {
    background: var(--color-surface-secondary);
  }

  .lf__chip[aria-pressed='true'] {
    border-color: var(--color-interactive);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
  }

  .lf__chip:disabled {
    opacity: var(--opacity-50);
    cursor: default;
  }

  .lf__chip:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .lf__n {
    font-weight: var(--font-semibold);
    font-variant-numeric: tabular-nums;
  }

  @media (prefers-reduced-motion: reduce) {
    .lf__chip {
      transition: none;
    }
  }
</style>
