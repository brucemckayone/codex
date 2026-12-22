<!--
  New since you were last here (Codex-4mxee.10.5), for someone inside; a
  visitor never reaches here (the load sends them to the org's address).

  Drawn from the org's sets (Codex-4mxee.10.10): the browser's copy once it
  has one, else the sets the frame brought (the server's first paint reads
  these). A refresh of the copy redraws the place in place.
-->
<script lang="ts">
  import { browser } from '$app/environment';
  import { followingStore } from '$lib/client/following.svelte';
  import NewSincePage from '$lib/components/new-since/NewSincePage.svelte';
  import { placeSets } from '$lib/org-copy/place-sets';
  import { newSincePageOf } from '$lib/org-copy/views/new-since';
  import * as m from '$paraglide/messages';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  // The page's words ("since last Thursday") read from the time it is drawn.
  const drawnAt = new Date();
  const view = $derived(
    newSincePageOf(
      placeSets(data.org, data),
      drawnAt,
      browser && followingStore.has(data.org.id) ? followingStore.get(data.org.id) : undefined
    )
  );
</script>

<svelte:head>
  <title>{m.new_since_page_title()} | {data.org.name}</title>
</svelte:head>

<NewSincePage data={view} orgSlug={data.org.slug} />
