<!--
  @component A list in the panel that can be closed: Your portals, History.
  What is closed is remembered in this browser by the app's own store
  (`sidebar-groups`), so both looks remember the same.
-->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import {
    groupOpen,
    loadClosedGroups,
    setGroupOpen,
    type SidebarGroup,
  } from '$lib/components/layout/SidebarRail/sidebar-groups.svelte';
  import Icon from '../parts/Icon.svelte';

  interface Props {
    group: SidebarGroup;
    title: string;
    children: Snippet;
  }

  const { group, title, children }: Props = $props();
  const uid = $props.id();
  const open = $derived(groupOpen(group));
  onMount(loadClosedGroups);
</script>

<section class="dr-panel__d" data-list={group} aria-labelledby="{uid}-h">
  <h2 class="dr-panel__h" id="{uid}-h">
    <button type="button" aria-expanded={open} aria-controls="{uid}-b" onclick={() => setGroupOpen(group, !open)}>
      {title}<Icon name="down" />
    </button>
  </h2>
  <div id="{uid}-b" hidden={!open}>{@render children()}</div>
</section>
