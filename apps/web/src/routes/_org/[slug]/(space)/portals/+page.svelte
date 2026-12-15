<!--
  Portals (Codex-4mxee.10.4), for someone inside; a visitor never reaches
  here (the load sends them to the org's address).
-->
<script lang="ts">
  import PortalsPage from '$lib/components/portals/PortalsPage.svelte';
  import * as m from '$paraglide/messages';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>{m.portals_page_title()} | {data.org.name}</title>
</svelte:head>

<PortalsPage {data} />
