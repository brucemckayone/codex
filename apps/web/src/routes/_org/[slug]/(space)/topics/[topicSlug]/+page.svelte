<!--
  A topic's own page (Codex-4mxee.6.2), for someone inside.

  Keyed on the topic, as an each-of-one (never an `{#if}`: Svelte's async
  mode can re-render an `{#if}` child with the next page's data, #724):
  from one topic to another the page starts afresh.
-->
<script lang="ts">
  import TopicPage from '$lib/components/topics/TopicPage.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>{data.topic.name} | {data.org.name}</title>
</svelte:head>

{#each [data] as shown (shown.topic.slug)}
  <TopicPage data={shown} orgName={shown.org.name} orgSlug={shown.org.slug} />
{/each}
