<!--
  @component SidebarRailHistory

  History, in the sidebar of someone inside (Codex-4mxee.4.2): what Continue
  does not hold. What you finished at this org, newest first, five at most
  (`selectSidebarHistory`), from the library this browser keeps
  (`libraryCollection`). "See all" opens Your library's History, the same
  list in full (Codex-4mxee.7.2). Hidden while the sidebar is folded to icons
  (SidebarRail's container query).

  A browser that holds no library yet (a first visit on this device, a
  cleared store) reads it once: the version check only refreshes a library it
  already has, so History said "Nothing yet" to a member with a history
  (found by seeding the show viewer to prototype H's member). While that read
  is out, no empty line; a failed read says so, never "Nothing yet".

  Its head folds the list (prototype H, kit/side.js `sec`), remembered in
  this browser (`sidebar-groups.svelte.ts`). The names are ink, not the
  link colour (`__name`: the brand's heading rule paints any `__title`).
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
  import { getThumbnailUrl } from '$lib/utils/image';
  import { buildContentUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import SidebarRailGroupHead from './SidebarRailGroupHead.svelte';
  import { groupOpen, loadClosedGroups, setGroupOpen } from './sidebar-groups.svelte';
  import { historyLine, selectSidebarHistory } from './sidebar-lists';

  interface Props {
    orgId: string;
  }

  const { orgId }: Props = $props();

  const libraryQuery = useLiveQuery(
    (q) => q.from({ item: libraryCollection }),
    undefined,
    { ssrData: [] as LibraryItem[] }
  );
  const entries = $derived(
    selectSidebarHistory((libraryQuery.data ?? []) as LibraryItem[], orgId)
  );

  /** The first read's state, when this browser held no library. */
  let firstRead = $state<'none' | 'reading' | 'failed'>('none');

  const open = $derived(groupOpen('history'));

  onMount(() => {
    loadClosedGroups();
    if ((libraryCollection?.state.size ?? 0) > 0) return;
    firstRead = 'reading';
    void loadLibraryFromServer().then((ok) => {
      firstRead = ok ? 'none' : 'failed';
    });
  });
</script>

<section class="rail-history" aria-labelledby="rail-history-head">
  <SidebarRailGroupHead
    id="rail-history-head"
    controls="rail-history-body"
    title={m.frame_history()}
    {open}
    ontoggle={() => setGroupOpen('history', !open)}
  />
  <div class="rail-history__body" id="rail-history-body" hidden={!open}>
  {#if entries.length === 0 && firstRead === 'failed'}
    <p class="rail-history__empty" role="status">{m.frame_history_failed()}</p>
  {:else if entries.length === 0}
    {#if firstRead === 'none'}
      <p class="rail-history__empty">{m.frame_history_empty()}</p>
    {/if}
  {:else}
    <ol class="rail-history__list">
      {#each entries as entry (entry.id)}
        <li>
          <a class="rail-history__row" href={buildContentUrl(page.url, entry)}>
            {#if entry.thumbnailUrl}
              <img class="rail-history__pic" src={getThumbnailUrl(entry.thumbnailUrl, 'sm')} alt="" loading="lazy" />
            {:else}
              <span class="rail-history__pic" aria-hidden="true"></span>
            {/if}
            <span class="rail-history__words">
              <span class="rail-history__name">{entry.title}</span>
              <span class="rail-history__line">{historyLine(entry.finishedAt)}</span>
            </span>
          </a>
        </li>
      {/each}
    </ol>
    <a class="rail-history__all" href="/library?part=history">{m.frame_history_see_all()}</a>
  {/if}
  </div>
</section>

<style>
  .rail-history {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: var(--space-1);
    min-block-size: 0;
    margin: var(--space-2) var(--space-2) 0;
  }

  .rail-history__body {
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    gap: var(--space-1);
    min-block-size: 0;
  }

  .rail-history__body[hidden] {
    display: none;
  }

  /* A short window: History gives way and scrolls inside itself, so You and
     the theme stay in view at the foot. */
  .rail-history__list {
    display: grid;
    align-content: start;
    gap: var(--space-0-5);
    min-block-size: 0;
    margin: 0;
    padding: 0;
    list-style: none;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
  }

  .rail-history__row {
    display: grid;
    grid-template-columns: var(--space-8) minmax(0, 1fr);
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1);
    border-radius: var(--radius-md);
    color: var(--color-text);
    text-decoration: none;
    transition: var(--transition-colors);
  }

  .rail-history__row:hover {
    background-color: color-mix(in oklch, var(--color-interactive) 12%, transparent);
  }

  .rail-history__row:focus-visible,
  .rail-history__all:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--border-width-thick));
  }

  .rail-history__pic {
    display: block;
    inline-size: var(--space-8);
    block-size: var(--space-8);
    max-inline-size: none;
    border-radius: var(--radius-sm);
    object-fit: cover;
    background: var(--color-surface-secondary);
  }

  .rail-history__words {
    display: grid;
    min-inline-size: 0;
    line-height: var(--leading-tight);
  }

  .rail-history__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--text-sm);
  }

  .rail-history__line {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .rail-history__empty {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    white-space: normal;
  }

  .rail-history__all {
    padding: var(--space-1) var(--space-2);
    color: var(--color-link);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    text-decoration: underline;
    text-underline-offset: var(--space-0-5);
  }
</style>
