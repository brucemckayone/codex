<!--
  Your library, for anyone signed in. What it does is
  `$lib/library/library-page.svelte`; how it is drawn, OrgLibraryView.
-->
<script lang="ts">
  import { page } from '$app/state';
  import OrgLibraryView from '$lib/components/library/OrgLibraryView.svelte';
  import { PART_NAME, readLibPart } from '$lib/library/parts';
  import * as m from '$paraglide/messages';

  const { data } = $props();

  const part = $derived(readLibPart(page.url.searchParams));
</script>

<svelte:head>
  <title>{part ? PART_NAME[part]() : m.yl_title()} | {data.org.name}</title>
</svelte:head>

<OrgLibraryView {data} />
