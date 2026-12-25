<!--
  @component Every topic, A to Z, when there are more than have a stream: each
  with a thread of its own, inked as far as they have followed it.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import Streams from '../parts/Streams.svelte';
  import type { Where } from './been';
  import { thread } from './draw';
  import { followed, STREAMS, type TopicWay } from './order';

  const { ways, where }: { ways: readonly TopicWay[]; where: Where } = $props();
  const uid = $props.id();

  const nameOf = (way: TopicWay) => way.name ?? way.head;
  const all = $derived(
    [...ways]
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'en-GB'))
      .map((way) => ({ way, share: followed(way.pieces, where) }))
  );
</script>

<section class="xp-r" aria-labelledby="{uid}-h">
  <header>
    <div>
      <h2 id="{uid}-h">{m.drawn_explore_topics()}</h2>
      {#if ways.length > STREAMS}
        <p>{all.some(({ share }) => share > 0) ? m.drawn_explore_topics_most() : m.drawn_explore_topics_hold()}</p>
      {/if}
    </div>
  </header>
  <ul class="xp-i">
    {#each all as { way, share }, i (way.slug)}
      <li>
        <a href="/topics/{way.slug}">
          <svg viewBox="0 0 26 84" aria-hidden="true"><Streams drawn={thread(share, i + 3)} /></svg>
          <span>
            <b data-travels="words:topic/{way.slug}">{nameOf(way)}</b> <small>{way.count}</small>
            {#if way.topic.description}<span>{way.topic.description}</span>{/if}
          </span>
        </a>
      </li>
    {/each}
  </ul>
</section>
