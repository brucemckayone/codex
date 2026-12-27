<!--
  A topic's own page (Codex-4mxee.6.2), for someone inside.

  Drawn from the org's sets (Codex-4mxee.10.10): the browser's copy once it
  has one, else the sets the frame brought (the server's first paint reads
  these). A refresh of the copy redraws the place in place. The load has
  already answered 404 for a topic the org does not have.

  Keyed on the topic, as an each-of-one (never an `{#if}`: Svelte's async
  mode can re-render an `{#if}` child with the next page's data, #724):
  from one topic to another the page starts afresh.

  Where the org's look draws this page (`data.drawn`), it is drawn from the
  same sets.
-->
<script lang="ts">
  import { browser } from '$app/environment';
  import { followingStore } from '$lib/client/following.svelte';
  import TopicPage from '$lib/components/topics/TopicPage.svelte';
  import { orgCopy } from '$lib/org-copy/org-copy.svelte';
  import { placeSets } from '$lib/org-copy/place-sets';
  import { exploreOf } from '$lib/org-copy/views/explore';
  import { topicPageOf } from '$lib/org-copy/views/topic';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const sets = $derived(placeSets(data.org, data));
  const following = $derived(
    browser && followingStore.has(data.org.id) ? followingStore.get(data.org.id) : undefined
  );
  const view = $derived(topicPageOf(sets, data.slug, following));
  const shown = $derived(view ? [view] : []);
  const drawn = $derived(
    data.drawn && view
      ? [{ ...data.drawn, view, sets: exploreOf(sets, following) }]
      : []
  );
  const again = () => orgCopy.refresh({ id: data.org.id, slug: data.org.slug }, ['catalogue', 'standing']);
</script>

<svelte:head>
  {#if view}<title>{view.topic.name} | {data.org.name}</title>{/if}
</svelte:head>

{#each drawn as { Page, view: topic, sets: held } (topic.topic.slug)}
  <Page topic={topic.topic} data={held} waiting={topic.underWayIds} portalCount={topic.portalCount} org={data.org} {again} />
{:else}
  {#each shown as topic (topic.topic.slug)}
    <TopicPage data={topic} orgName={data.org.name} orgSlug={data.org.slug} />
  {/each}
{/each}
