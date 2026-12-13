<!--
  The org's address (Org Home epic 5, decision 3; Codex-4mxee.5.1): For you
  for someone inside (follows, bought or a member), today's landing for
  everyone else until the Front (epic 12). The load picks; `view` says which.

  A keyed each-of-one, not an `{#if}`: with Svelte's async mode an `{#if}`
  child can re-render with the NEXT data before the block removes it (prod
  froze, #724). An auth change flips `view` (a sign-in in another tab
  invalidates `app:auth`), and the landing's child would then read For you's
  data, or the reverse. An each item keeps its own value until it is removed.
-->
<script lang="ts">
  import ForYou from '$lib/components/for-you/ForYou.svelte';
  import OrgLanding from './OrgLanding.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
</script>

{#each [data] as shown (shown.view)}
  {#if shown.view === 'for-you'}
    <ForYou data={shown} org={shown.org} user={shown.user} />
  {:else}
    <OrgLanding data={shown} />
  {/if}
{/each}
