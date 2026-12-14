<!--
  @component SidebarRailPortals

  Your portals, with how far you are (Codex-4mxee.4.2): the sidebar's list for
  someone inside, four, then "All N portals". Streamed from the org layout's
  load (`yourPortals`), so it has its own skeleton. Folded to icons, each
  portal is its cover with its bar of progress under it (the rail's container
  query in SidebarRail hides the words).

  Its head folds the list (prototype H, kit/side.js `sec`), remembered in
  this browser (`sidebar-groups.svelte.ts`). The names are ink, not the
  link colour: `__name`, never `__title`, which the brand's heading rule
  paints in --color-heading.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import SidebarRailGroupHead from './SidebarRailGroupHead.svelte';
  import { groupOpen, loadClosedGroups, setGroupOpen } from './sidebar-groups.svelte';
  import { SIDEBAR_PORTALS_SHOWN, type SidebarPortal } from './sidebar-lists';

  interface Props {
    portals: Promise<SidebarPortal[]>;
  }

  const { portals }: Props = $props();

  const open = $derived(groupOpen('portals'));
  onMount(loadClosedGroups);
</script>

{#await portals}
  <div class="rail-portals rail-portals--loading" aria-hidden="true">
    <span class="rail-portals__shimmer"></span>
    <span class="rail-portals__shimmer"></span>
  </div>
{:then list}
  {#if list.length > 0}
    <section class="rail-portals" aria-labelledby="rail-portals-head">
      <SidebarRailGroupHead
        id="rail-portals-head"
        controls="rail-portals-body"
        title={m.frame_your_portals()}
        {open}
        ontoggle={() => setGroupOpen('portals', !open)}
      />
      <div class="rail-portals__body" id="rail-portals-body" hidden={!open}>
      <ul class="rail-portals__list">
        {#each list.slice(0, SIDEBAR_PORTALS_SHOWN) as portal (portal.id)}
          <li>
            <a
              class="rail-portal"
              href={buildJourneyUrl(page.url, portal, { surface: 'dashboard' })}
              aria-label={`${portal.title}, ${m.frame_portal_progress({ percent: portal.percent })}`}
              style:--rail-portal-pct="{portal.percent}%"
            >
              {#if portal.coverImageUrl}
                <img class="rail-portal__cover" src={getThumbnailUrl(portal.coverImageUrl, 'sm')} alt="" loading="lazy" />
              {:else}
                <span class="rail-portal__cover rail-portal__cover--blank" aria-hidden="true"></span>
              {/if}
              <span class="rail-portal__words" aria-hidden="true">
                <span class="rail-portal__name">{portal.title}</span>
                <span class="rail-portal__far">{portal.howFar}</span>
                <span class="rail-portal__bar"></span>
              </span>
            </a>
          </li>
        {/each}
      </ul>
      {#if list.length > SIDEBAR_PORTALS_SHOWN}
        <!-- Every portal of yours: the library's shelf, until Portals has a
             page of its own (epic 6). -->
        <a class="rail-portals__all" href="/library">
          {m.frame_all_portals({ count: list.length })}
        </a>
      {/if}
      </div>
    </section>
  {/if}
{/await}

<style>
  .rail-portals {
    display: grid;
    gap: var(--space-1);
    margin: var(--space-2) var(--space-2) 0;
  }

  .rail-portals__body {
    display: grid;
    gap: var(--space-1);
  }

  .rail-portals__body[hidden] {
    display: none;
  }

  .rail-portals__list {
    display: grid;
    gap: var(--space-0-5);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .rail-portal {
    display: grid;
    grid-template-columns: var(--space-10) minmax(0, 1fr);
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1);
    border-radius: var(--radius-md);
    color: var(--color-text);
    text-decoration: none;
    transition: var(--transition-colors);
  }

  .rail-portal:hover {
    background-color: color-mix(in oklch, var(--color-interactive) 12%, transparent);
  }

  .rail-portal:focus-visible,
  .rail-portals__all:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--border-width-thick));
  }

  .rail-portal__cover {
    display: block;
    inline-size: var(--space-10);
    block-size: var(--space-10);
    max-inline-size: none;
    border-radius: var(--radius-sm);
    object-fit: cover;
    background: var(--color-surface-secondary);
  }

  .rail-portal__words {
    display: grid;
    gap: var(--space-1);
    min-inline-size: 0;
  }

  .rail-portal__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
  }

  /* "2 of 4 practices" under the name, as prototype H's row. */
  .rail-portal__far {
    margin-block-start: calc(-1 * var(--space-1));
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  /* How far you are: the brand's colour over a quiet track. */
  .rail-portal__bar {
    display: block;
    block-size: var(--space-1);
    border-radius: var(--radius-full);
    background:
      linear-gradient(var(--color-interactive) 0 0) left / var(--rail-portal-pct, 0%) 100% no-repeat,
      color-mix(in oklab, var(--color-text) 14%, transparent);
  }

  .rail-portals__all {
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-sm);
    color: var(--color-link);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    text-decoration: underline;
    text-underline-offset: var(--space-0-5);
  }

  .rail-portals--loading {
    margin-inline: var(--space-3);
  }

  .rail-portals__shimmer {
    display: block;
    block-size: var(--space-10);
    border-radius: var(--radius-md);
    background: var(--color-surface-secondary);
    animation: rail-portals-shimmer var(--duration-slowest) var(--ease-in-out) infinite alternate;
  }

  @keyframes rail-portals-shimmer {
    to {
      opacity: 0.5;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .rail-portals__shimmer {
      animation: none;
    }
  }
</style>
