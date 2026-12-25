<!--
  @component The portals somebody is in, with their rings: four, then all of
  them. They come after the page, so two pale rows hold their place.

  A portal's rings are one for each stage; where its stages are not known,
  there is one ring, inked as far as they are. A read that failed says so: it
  is never none.
-->
<script lang="ts">
  import { page } from '$app/state';
  import {
    SIDEBAR_PORTALS_SHOWN,
    type SidebarPortal,
  } from '$lib/components/layout/SidebarRail/sidebar-lists';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import Rings from '../parts/Rings.svelte';
  import PanelGroup from './PanelGroup.svelte';

  const { portals }: { portals: Promise<SidebarPortal[] | null> } = $props();

  /** The rings' width, as the prototype's. */
  const WIDTH = 44;

  const stagesOf = (portal: SidebarPortal) =>
    (portal.stages?.length ? portal.stages : [{ done: portal.done, total: portal.total }]).map(
      (stage) => ({ name: '', done: stage.done, total: stage.total })
    );
</script>

<Awaits value={portals}>
  {#snippet waiting()}
    <div class="dr-panel__wait" aria-hidden="true">
      {#each [0, 1] as row (row)}
        <span class="dr-panel__p"><Rings stages={[{ name: '', done: 0, total: 1 }]} width={WIDTH} /><i></i></span>
      {/each}
    </div>
  {/snippet}
  {#snippet children(list)}
    {#if !list}
      <PanelGroup group="portals" title={m.frame_your_portals()}>
        <p class="dr-panel__none" role="status">{m.for_you_portals_failed()}</p>
      </PanelGroup>
    {:else if list.length > 0}
      <PanelGroup group="portals" title={list.length > 1 ? m.frame_your_portals() : m.for_you_portal_title()}>
        <ul>
          {#each list.slice(0, SIDEBAR_PORTALS_SHOWN) as portal (portal.id)}
            <li>
              <a class="dr-panel__p" href={buildJourneyUrl(page.url, portal, { surface: 'dashboard' })}>
                <Rings stages={stagesOf(portal)} width={WIDTH} travels="drawing:portal/{portal.id}" />
                <span><b>{portal.title}</b>{portal.howFar}</span>
              </a>
            </li>
          {/each}
        </ul>
        {#if list.length > SIDEBAR_PORTALS_SHOWN}
          <a class="dr-panel__all ink-under" href="/portals">{m.drawn_portals_every({ count: list.length })}</a>
        {/if}
      </PanelGroup>
    {/if}
  {/snippet}
</Awaits>
