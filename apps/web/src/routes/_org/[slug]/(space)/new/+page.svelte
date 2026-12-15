<!--
  New since you were last here (Codex-4mxee.10.5), for someone inside; a
  visitor never reaches here (the load sends them to the org's address).
-->
<script lang="ts">
  import NewSincePage from '$lib/components/new-since/NewSincePage.svelte';
  import * as m from '$paraglide/messages';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>{m.new_since_page_title()} | {data.org.name}</title>
</svelte:head>

<NewSincePage {data} orgSlug={data.org.slug} />
