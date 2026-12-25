<!-- A page with a filter, for its test: its finding line, what is on, and a list. -->
<script lang="ts">
  import type { Go } from './carry';
  import FilterButton from './FilterButton.svelte';
  import Filters from './Filters.svelte';
  import { type ChoiceGroup, createFilter, type Taken } from './filter.svelte';
  import TakeOff from './TakeOff.svelte';

  interface Props {
    name: string;
    groups: readonly ChoiceGroup[];
    taken?: readonly Taken[];
    some?: boolean;
    replace?: boolean;
    go?: Go;
  }

  const { name, groups, taken = [], some = true, replace = false, go }: Props = $props();
  // svelte-ignore state_referenced_locally
  const filter = createFilter(name);
  let line = $state<HTMLElement | null>(null);
</script>

<div class="fl-line" bind:this={line}><FilterButton {filter} count={taken.length} /></div>
<Filters {filter} {groups} clear={taken.length ? '/library' : null} show="Show 5 films" {some} {replace} {line} {go}>
  <TakeOff {taken} clear="/library" {replace} {go} />
  <p>The list</p>
</Filters>
