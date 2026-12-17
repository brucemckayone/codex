<!--
  The org's address (Org Home epic 5, decision 3; Codex-4mxee.5.1): For you
  for someone inside (follows, bought or a member), the Front for everyone
  else (epic 12, Codex-4mxee.12.1). The load picks; `view` says which.

  A keyed each-of-one, not an `{#if}`: with Svelte's async mode an `{#if}`
  child can re-render with the NEXT data before the block removes it (prod
  froze, #724). An auth change flips `view` (a sign-in in another tab
  invalidates `app:auth`, a follow from the Front itself), and the Front's
  child would then read For you's data, or the reverse. An each item keeps
  its own value until it is removed.
-->
<script lang="ts">
  import ForYou from '$lib/components/for-you/ForYou.svelte';
  import Front from '$lib/components/front/Front.svelte';
  import { frontPageOf } from '$lib/front/front-page';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
</script>

{#each [data] as shown (shown.view)}
  {#if shown.view === 'for-you'}
    <ForYou data={shown} org={shown.org} user={shown.user} />
  {:else}
    <Front front={frontPageOf(shown.org, shown)} />
  {/if}
{/each}
