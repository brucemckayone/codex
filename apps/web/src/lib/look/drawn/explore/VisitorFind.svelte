<!--
  @component A visitor's finding line: a field, what kind, what is free, in
  what order, and Filters. They have no bar at the foot and no dock, so the
  kinds are here; on a narrow window they are in the sheet.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import * as m from '$paraglide/messages';
  import type { Filter } from '../filter/filter.svelte';
  import FilterButton from '../filter/FilterButton.svelte';
  import FindField from '../filter/FindField.svelte';
  import { drawIn } from '../frame/draw-in.svelte';
  import type { Order } from './choose';
  import { addressIn, type Choosing, kindsOf, openCount, orderWords } from './groups';

  interface Props {
    of: Choosing;
    filter: Filter;
    /** How many are on. */
    count: number;
    words: string;
    ontype: (words: string) => void;
    onkeep: () => void;
    first: () => HTMLElement | null | undefined;
    stuck: boolean;
    /** The night is behind it. */
    dark: boolean;
    /** The way in, while this stays at the top. */
    join: Snippet;
    root?: HTMLElement | null;
  }

  let { of, filter, count, words, ontype, onkeep, first, stuck, dark, join, root = $bindable(null) }: Props = $props();

  const free = $derived(openCount(of));
  const isFree = $derived(of.chosen.who === 'open');
  const kinds = $derived(kindsOf(of));
  const QUICK: readonly Order[] = ['new', 'az'];
</script>

{#snippet way(href: string, label: string, on: boolean, n: number | null)}
  {#if n === 0 && !on}
    <span class="xp-0">{label} <small>0</small></span>
  {:else}
    <a class="ink-under" {href} aria-current={on ? 'true' : undefined} data-sveltekit-noscroll data-sveltekit-keepfocus>{label}{#if n !== null}{' '}<small>{n}</small>{/if}</a>
  {/if}
{/snippet}

<div class="xp-find xv-find" class:in-dark={stuck && dark} data-stuck={stuck ? '' : undefined} bind:this={root} {@attach drawIn.follow}>
  <div class="dr-wrap">
    <FindField value={words} label={m.drawn_explore_find()} oninput={ontype} {onkeep} {first} />
    <nav class="xp-c" aria-label={m.drawn_explore_choose()}>
      {#if kinds.length > 1}
        <span class="xv-k" role="group" aria-label={m.drawn_filter_kind()}>
          {#each kinds as kind (kind.key)}{@render way(kind.href, kind.label, kind.on, kind.count)}{/each}
        </span>
      {/if}
      {#if free !== null}{@render way(addressIn(of, { ...of.chosen, who: isFree ? null : 'open' }), m.drawn_explore_free(), isFree, free)}{/if}
      <span class="xp-or" role="group" aria-label={m.drawn_filter_order()}>
        {#each QUICK as ord (ord)}{@render way(addressIn(of, { ...of.chosen, ord }), orderWords(ord), of.chosen.ord === ord, null)}{/each}
      </span>
    </nav>
    <FilterButton {filter} {count} />
    <span class="xv-find__j">{@render join()}</span>
  </div>
</div>
