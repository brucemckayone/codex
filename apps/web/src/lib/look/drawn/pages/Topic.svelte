<!--
  @component A topic's own page, in the drawn look: one of Explore's streams,
  followed down. The same sets as today's page; only the drawing is its own.
  `../explore/TopicShown.svelte` is the page once they are in.
-->
<script module lang="ts">
  import sheet from '../styles/topic.css?url';

  export { sheet };
</script>

<script lang="ts">
  import type { TopicItem } from '$lib/components/topic/topic-card.types';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import type { ExploreData } from '$lib/org-copy/views/explore';
  import Waiting from '../parts/Waiting.svelte';
  import TopicShown from '../explore/TopicShown.svelte';

  interface Props {
    /** The load answers for a topic there is not, so this one is there. */
    topic: TopicItem;
    data: ExploreData;
    waiting: readonly string[];
    portalCount: number;
    org: { id: string; slug: string; name: string };
    again: () => void;
  }

  const { topic, data, waiting: underWayIds, portalCount, org, again }: Props = $props();
</script>

<div class="dr-page dr-topic">
  <Awaits value={data.shelves}>
    {#snippet waiting()}
      <div class="dr-wrap"><header class="dr-top"><h1>{topic.leadIn?.trim() || topic.name}</h1></header><Waiting /></div>
    {/snippet}
    {#snippet children(shelves)}
      <TopicShown {topic} {shelves} {data} waiting={underWayIds} {portalCount} {org} {again} />
    {/snippet}
  </Awaits>
</div>
