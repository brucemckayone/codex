<!--
  You (Codex-4mxee.10.5), for someone inside; a visitor never reaches here
  (the load sends them to the org's address).

  Drawn from the org's sets (Codex-4mxee.10.10): the browser's copy once it
  has one, else the sets the frame brought (the server's first paint reads
  these). A refresh of the copy redraws the place in place.
-->
<script lang="ts">
  import { browser } from '$app/environment';
  import { followingStore } from '$lib/client/following.svelte';
  import YouPage from '$lib/components/you/YouPage.svelte';
  import { placeSets } from '$lib/org-copy/place-sets';
  import { youPageOf } from '$lib/org-copy/views/you';
  import * as m from '$paraglide/messages';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  const sets = $derived(placeSets(data.org, data));
  const view = $derived(
    youPageOf(
      sets,
      browser && followingStore.has(data.org.id) ? followingStore.get(data.org.id) : undefined
    )
  );
</script>

<svelte:head>
  <title>{m.you_page_title()} | {data.org.name}</title>
</svelte:head>

{#if data.drawn}
  <data.drawn.Page data={view} {sets} user={data.user} orgName={data.org.name} ownIcon={view.ownIcon} />
{:else}
  <YouPage data={view} user={data.user} orgName={data.org.name} ownIcon={view.ownIcon} />
{/if}
