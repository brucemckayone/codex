<!--
  Portals (Codex-4mxee.10.4), for someone inside; a visitor never reaches
  here (the load sends them to the org's address).

  Drawn from the org's sets (Codex-4mxee.10.10): the browser's copy once it
  has one, else the sets the frame brought (the server's first paint reads
  these). A refresh of the copy redraws the place in place.

  Where the org's look draws this page (`data.drawn`), it is given the same
  view of the same sets.
-->
<script lang="ts">
  import { browser } from '$app/environment';
  import { followingStore } from '$lib/client/following.svelte';
  import PortalsPage from '$lib/components/portals/PortalsPage.svelte';
  import { orgCopy } from '$lib/org-copy/org-copy.svelte';
  import { placeSets } from '$lib/org-copy/place-sets';
  import { portalsPageOf } from '$lib/org-copy/views/portals';
  import * as m from '$paraglide/messages';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  const view = $derived(
    portalsPageOf(
      placeSets(data.org, data),
      browser && followingStore.has(data.org.id) ? followingStore.get(data.org.id) : undefined
    )
  );
</script>

<svelte:head>
  <title>{m.portals_page_title()} | {data.org.name}</title>
</svelte:head>

{#if data.drawn}
  <data.drawn.Page data={view} />
{:else}
  <PortalsPage
    data={view}
    onagain={(unread) =>
      void orgCopy.refresh(
        { id: data.org.id, slug: data.org.slug },
        unread.map((part) => (part === 'yours' ? 'activity' : 'standing'))
      )}
  />
{/if}
