<!--
  @component The finding line of Explore: what is about the list, and Filters.
  The kinds are in the bar at the foot and on the dock, and Search beside
  them, so neither is said here again.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import type { Filter } from '../filter/filter.svelte';
  import FilterButton from '../filter/FilterButton.svelte';
  import { addressOf, narrowedBy, type Order } from './choose';
  import { type Choosing, openCount, orderWords } from './groups';

  interface Props {
    of: Choosing;
    filter: Filter;
    /** The page has gone past the top of its list. */
    stuck: boolean;
    root?: HTMLElement | null;
  }

  let { of, filter, stuck, root = $bindable(null) }: Props = $props();

  const chosen = $derived(of.chosen);
  const open = $derived(openCount(of));
  const isOpen = $derived(chosen.who === 'open');
  const QUICK: readonly Order[] = ['new', 'az'];
</script>

<div class="xp-find" data-stuck={stuck ? '' : undefined} bind:this={root}>
  <div class="dr-wrap">
    <nav class="xp-c" aria-label={m.drawn_explore_choose()}>
      {#if open !== null}
        {#if open === 0 && !isOpen}
          <span class="xp-0">{m.drawn_explore_open()} <small>0</small></span>
        {:else}
          <a
            class="ink-under"
            href={addressOf({ ...chosen, topics: false, who: isOpen ? null : 'open' })}
            aria-current={isOpen ? 'true' : undefined}
            data-sveltekit-noscroll
            data-sveltekit-keepfocus
          >{m.drawn_explore_open()} <small>{open}</small></a>
        {/if}
      {/if}
      <span class="xp-or" role="group" aria-label={m.drawn_filter_order()}>
        {#each QUICK as ord (ord)}
          <a
            class="ink-under"
            href={addressOf({ ...chosen, topics: false, ord })}
            aria-current={chosen.ord === ord ? 'true' : undefined}
            data-sveltekit-noscroll
            data-sveltekit-keepfocus
          >{orderWords(ord)}</a>
        {/each}
      </span>
    </nav>
    <FilterButton {filter} count={narrowedBy(chosen).length} />
  </div>
</div>
