<!--
  @component LibraryFilterSheet

  Your library's filter sheet (Codex-4mxee.7.2), under 1280 wide, where the
  side panel is not: the phone's pinned row and the action bar's Filters
  (1024 to 1279) open it. A thin config over the shared FilterDrawer, as the
  kind views' KindFilterSheet is: a right-edge panel from 640 up, where each
  tap acts in place; a bottom sheet on a phone, staged, ending with "Show N
  things" (prototype H, `libSheetHtml`), so the choice is seen before it is
  made.
-->
<script lang="ts">
  import { FilterDrawer } from '$lib/components/ui/FilterDrawer';
  import {
    type LibEntry,
    type LibFilters,
    type LibPart,
    libFiltersOn,
    libGroups,
    NO_LIB_FILTERS,
    refine,
    thingsWord,
  } from '$lib/library/parts';
  import * as m from '$paraglide/messages';
  import LibraryFilterGroups from './LibraryFilterGroups.svelte';

  interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** What the filters look through: the part you are on, or everything. */
    scope: readonly LibEntry[];
    filters: LibFilters;
    part: LibPart | null;
    topicOrder: readonly string[];
    topicName: (slug: string) => string | null;
    onchange: (next: LibFilters) => void;
  }

  const { open, onOpenChange, scope, filters, part, topicOrder, topicName, onchange }: Props =
    $props();

  const id = $props.id();

  function applyLabel(staged: LibFilters): string {
    const n = refine(scope, staged, true).length;
    return n > 0 ? m.yl_show({ things: thingsWord(n) }) : m.yl_show_none();
  }
</script>

<FilterDrawer
  {open}
  {onOpenChange}
  title={m.yl_filters()}
  {filters}
  sort=""
  defaultFilters={NO_LIB_FILTERS}
  defaultSort=""
  onFilterChange={onchange}
  onSortChange={() => {}}
  onClearAll={() => onchange(NO_LIB_FILTERS)}
  activeCount={libFiltersOn(filters)}
  {applyLabel}
  doneLabel={m.yl_done()}
  clearLabel={m.yl_clear()}
>
  {#snippet sections({ filters: view, setFilter })}
    <section class="filter-drawer__section">
      <LibraryFilterGroups
        groups={libGroups(scope, view, topicOrder)}
        filters={view}
        {part}
        {topicName}
        {id}
        onchange={(next) => {
          if (next.kind !== view.kind) setFilter('kind', next.kind);
          if (next.topic !== view.topic) setFilter('topic', next.topic);
          if (next.ord !== view.ord) setFilter('ord', next.ord);
        }}
      />
    </section>
  {/snippet}
</FilterDrawer>
