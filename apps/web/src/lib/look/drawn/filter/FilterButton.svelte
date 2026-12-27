<!--
  @component The button of the filter, for the end of a page's finding line:
  three pen lines, its word, and how many are on.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import { flat, stroke } from '../draw/pen';
  import type { Filter } from './filter.svelte';

  interface Props {
    filter: Filter;
    /** How many narrow the list. */
    count: number;
    class?: string;
  }

  const { filter, count, class: name = '' }: Props = $props();

  const LINES = (
    [
      [3.4, 20.6, 6.4, 2],
      [6.6, 17.6, 12.1, 5],
      [9.6, 14.6, 17.7, 8],
    ] as const
  )
    .map(([from, to, y, seed]) =>
      stroke(flat([[from, y], [(from + to) / 2, y + 0.35], [to, y - 0.2]]), { w: 2, seed, swell: 0.4, taper: 0.12, every: 6 })
    )
    .join('');
</script>

<button
  class="fl-b {name}"
  type="button"
  data-filters
  aria-expanded={filter.wide ? filter.column : filter.sheet}
  aria-haspopup={filter.wide ? undefined : 'dialog'}
  aria-controls={filter.column ? `fl-${filter.name}` : undefined}
  aria-label={count > 0 ? m.yl_filters_on({ count: String(count) }) : undefined}
  onclick={filter.press}
>
  <svg class="ink-i" viewBox="0 0 24 24" aria-hidden="true"><path d={LINES} /></svg>
  <span class="ink-under">{m.yl_filters()}</span>
  {#if count > 0}<b>{count}</b>{/if}
</button>
