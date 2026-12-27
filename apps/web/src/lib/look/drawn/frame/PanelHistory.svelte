<!--
  @component History in the panel: what they finished here, newest first,
  from the library this browser keeps. The same reads and the same rules as
  today's (`SidebarRailHistory`): a browser with no library yet reads it once,
  nothing is said while that read is out, and one that failed says so.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import {
    type LibraryItem,
    libraryCollection,
    loadLibraryFromServer,
    useLiveQuery,
  } from '$lib/collections';
  import { historyLine, selectSidebarHistory } from '$lib/components/layout/SidebarRail/sidebar-lists';
  import { buildContentUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import PanelGroup from './PanelGroup.svelte';

  const { orgId }: { orgId: string } = $props();

  /** A short list: the whole of it is the Library's. */
  const SHOWN = 4;

  const library = useLiveQuery((q) => q.from({ item: libraryCollection }), undefined, {
    ssrData: [] as LibraryItem[],
  });
  const entries = $derived(selectSidebarHistory((library.data ?? []) as LibraryItem[], orgId, SHOWN));

  let firstRead = $state<'none' | 'reading' | 'failed'>('reading');

  onMount(() => {
    if ((libraryCollection?.state.size ?? 0) > 0) {
      firstRead = 'none';
      return;
    }
    void loadLibraryFromServer().then((ok) => {
      firstRead = ok ? 'none' : 'failed';
    });
  });
</script>

<PanelGroup group="history" title={m.frame_history()}>
  {#if entries.length > 0}
    <ol>
      {#each entries as entry (entry.id)}
        <li>
          <a class="dr-panel__l" href={buildContentUrl(page.url, entry)}><b>{entry.title}</b>{historyLine(entry.finishedAt)}</a>
        </li>
      {/each}
    </ol>
    <a class="dr-panel__all ink-under" href="/library?part=history">{m.frame_history_see_all()}</a>
  {:else if firstRead === 'failed'}
    <p class="dr-panel__none" role="status">{m.frame_history_failed()}</p>
  {:else if firstRead === 'none'}
    <p class="dr-panel__none">{m.frame_history_empty()}</p>
  {/if}
</PanelGroup>
