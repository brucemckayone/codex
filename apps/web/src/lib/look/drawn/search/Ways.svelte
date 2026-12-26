<!--
  @component Topics, as ways in and not as things found: each a thread of a
  stream and its words, no picture. `lead`: the one whose name was typed. It
  stands first and larger, with what the curator wrote of it.
-->
<script lang="ts">
  import { markParts } from '$lib/search/screen';
  import * as m from '$paraglide/messages';
  import { thread } from '../explore/draw';
  import Streams from '../parts/Streams.svelte';
  import { countPieces } from '../say';

  export interface Way {
    slug: string;
    /** What is said large, and its own name where the large words are not that. */
    head: string;
    name: string | null;
    count: number | null;
    say: string | null;
  }

  interface Props {
    ways: readonly Way[];
    tokens?: readonly string[];
    title?: string;
    /** There are more than stand here. */
    all?: number | null;
    lead?: boolean;
    /** The pen's rule over them: between what was found and the ways in. */
    rule?: boolean;
    onopen: () => void;
  }

  const { ways, tokens = [], title = '', all = null, lead = false, rule = false, onopen }: Props = $props();
  const uid = $props.id();
</script>

{#snippet marked(text: string)}{#each markParts(text, tokens) as part, i (i)}{#if part.mark}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}{/snippet}

<section
  class="sr__g sr__g--ways"
  data-rule={rule ? '' : undefined}
  data-lead={lead ? '' : undefined}
  aria-labelledby={title ? `${uid}-h` : undefined}
  aria-label={title ? undefined : m.drawn_search_topics()}
>
  {#if title}
    <header>
      <h2 id="{uid}-h">{title}</h2>
      {#if all}<a class="sr__all ink-under" href="/explore?topics=1" data-sr-nav onclick={onopen}>{m.drawn_topics_all({ count: String(all) })}</a>{/if}
    </header>
  {/if}
  <ul class="sr__ws">
    {#each ways as way, i (way.slug)}
      <li>
        <a class="sr__w" href="/topics/{encodeURIComponent(way.slug)}" data-topic-way={way.slug} data-sr-nav onclick={onopen}>
          <!-- A sign, and not how far they are: Explore says that. -->
          <svg viewBox="0 0 26 84" aria-hidden="true"><Streams drawn={thread(0, i + 3)} /></svg>
          <span>
            <b data-travels="words:topic/{way.slug}">{@render marked(way.head)}</b>
            <span class="sr__wn">{#if way.name}{@render marked(way.name)}<i>. </i>{/if}{#if way.count !== null}<small>{countPieces(way.count)}</small>{/if}</span>
            {#if lead && way.say}<span class="sr__p">{way.say}</span>{/if}
          </span>
        </a>
      </li>
    {/each}
  </ul>
</section>
