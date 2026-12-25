<!--
  Your library, for anyone signed in. What it does is
  `$lib/library/library-page.svelte`; how it is drawn, OrgLibraryView, or the
  org's look's own page over the same data (`$lib/look/pages`).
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

{#if data.drawn}
  <data.drawn.Page {data} />
{:else}
  <OrgLibraryView {data} />
{/if}
