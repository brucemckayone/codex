<!--
  A topic's own page (Codex-4mxee.6.2), for someone inside.

  Drawn from the org's sets (Codex-4mxee.10.10): the browser's copy once it
  has one, else the sets the frame brought (the server's first paint reads
  these). A refresh of the copy redraws the place in place. The load has
  already answered 404 for a topic the org does not have.

  Keyed on the topic, as an each-of-one (never an `{#if}`: Svelte's async
  mode can re-render an `{#if}` child with the next page's data, #724):
  from one topic to another the page starts afresh.
-->
<script lang="ts">
  import { browser } from '$app/environment';
  import { followingStore } from '$lib/client/following.svelte';
  import TopicPage from '$lib/components/topics/TopicPage.svelte';
  import { placeSets } from '$lib/org-copy/place-sets';
  import { topicPageOf } from '$lib/org-copy/views/topic';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const view = $derived(
    topicPageOf(
      placeSets(data.org, data),
      data.slug,
      browser && followingStore.has(data.org.id) ? followingStore.get(data.org.id) : undefined
    )
  );
  const shown = $derived(view ? [view] : []);
</script>

<svelte:head>
  {#if view}<title>{view.topic.name} | {data.org.name}</title>{/if}
</svelte:head>

{#each shown as topic (topic.topic.slug)}
  <TopicPage data={topic} orgName={data.org.name} orgSlug={data.org.slug} />
{/each}
