<!--
  @component KindFilterSheet

  Browse's filter sheet (Codex-4mxee.6.1), under 1280 wide: Filters opens
  ONLY the filters (round 5c: "each control does one thing"), as buttons
  with counts, never dropdowns. A thin config over the shared FilterDrawer,
  as Explore's ExploreFilterDrawer is: a right-edge panel from 640 up, where
  each tap acts in place; a bottom sheet on a phone, staged, ending with
  "Show N videos" (Baymard), so the choice is seen before it is made.
-->
<script lang="ts">
  import { FilterDrawer } from '$lib/components/ui/FilterDrawer';
  import {
    type FilterContext,
    type Filters,
    filtersOn,
    NO_FILTERS,
    type Piece,
    refine,
  } from '$lib/kinds/filters';
  import * as m from '$paraglide/messages';
  import KindFilterGroups from './KindFilterGroups.svelte';

  interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    pieces: readonly Piece[];
    filters: Filters;
    ctx: FilterContext;
    onchange: (next: Filters) => void;
    /** "12 videos": what a count of this list is called. */
    countWord: (count: number) => string;
  }

  const { open, onOpenChange, pieces, filters, ctx, onchange, countWord }: Props = $props();

  const FACETS = ['who', 'len', 'ord'] as const;
  const id = $props.id();

  function applyLabel(staged: Filters): string {
    const n = refine(pieces, staged, ctx).length;
    return n > 0 ? m.kind_show_results({ what: countWord(n) }) : m.kind_none_match_short();
  }
</script>

<FilterDrawer
  {open}
  {onOpenChange}
  title={m.kind_filters()}
  {filters}
  sort=""
  defaultFilters={NO_FILTERS}
  defaultSort=""
  onFilterChange={onchange}
  onSortChange={() => {}}
  onClearAll={() => onchange(NO_FILTERS)}
  activeCount={filtersOn(filters)}
  {applyLabel}
  doneLabel={m.kind_done()}
  clearLabel={m.kind_clear()}
>
  {#snippet sections({ filters: view, setFilter })}
    <section class="filter-drawer__section">
      <KindFilterGroups
        {pieces}
        filters={view}
        {ctx}
        {id}
        onchange={(next) => {
          for (const facet of FACETS) {
            if (next[facet] !== view[facet]) setFilter(facet, next[facet]);
          }
        }}
      />
    </section>
  {/snippet}
</FilterDrawer>
