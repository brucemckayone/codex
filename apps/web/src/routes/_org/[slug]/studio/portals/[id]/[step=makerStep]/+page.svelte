<!--
  One portal in the maker. Every step is this same page, so what is open, its
  undo and what is on its way stay from step to step. Another portal starts
  afresh.
-->
<script lang="ts">
  import { page } from '$app/state';
  import OpenedPortal from '$lib/components/studio/portal-maker/OpenedPortal.svelte';
  import type { MakerStep } from '$lib/portal-maker/row-words';

  const { data } = $props();
  const id = $derived(page.params.id as string);
</script>

{#key id}
  <OpenedPortal {id} org={data.org} step={page.params.step as MakerStep | 'see'} />
{/key}
