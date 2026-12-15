<!--
  You (Codex-4mxee.10.5), for someone inside; a visitor never reaches here
  (the load sends them to the org's address).
-->
<script lang="ts">
  import YouPage from '$lib/components/you/YouPage.svelte';
  import * as m from '$paraglide/messages';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>{m.you_page_title()} | {data.org.name}</title>
</svelte:head>

<YouPage {data} user={data.user} orgName={data.org.name} ownIcon={data.ownIcon} />
