<!--
  @component The top of Explore: which way today, how much there is, and a
  stream for each of the topics it leads with. How much of a stream is inked
  is how much of that topic they have been through. The words are the page;
  the streams are drawn behind them once, from where the words stand.
-->
<script module lang="ts">
  /** They flow in once in a visit, then they are simply there. */
  let arrived = false;
</script>

<script lang="ts">
  import type { PieceType } from '$lib/kinds/filters';
  import * as m from '$paraglide/messages';
  import type { Bundle } from '../draw/bundle';
  import Streams from '../parts/Streams.svelte';
  import { capital, countOf, countPieces, numberWord } from '../say';
  import { topStreams } from './draw';
  import { KINDS, kindWords } from './groups';
  import { boxIn, isNarrow, isTight, markIn, redraws } from './measure';
  import type { TopicWay } from './order';
  import { whichWay } from './which-way.svelte';

  interface Props {
    /** The topics with a stream, and how much of each they have followed. */
    ways: readonly TopicWay[];
    share: readonly number[];
    /** How many topics there are. */
    topics: number;
    /** Every topic is on show under this. */
    listed: boolean;
    /** How many of each kind are here. */
    counts: Readonly<Record<PieceType, number>>;
    /** How many are open to them; null when that is not known. */
    open: number | null;
    /** For somebody who has not joined: a topic is a choice on this page, and what is open is free. */
    visitor?: { hrefOf: (slug: string) => string; topic: string | null; portals: number } | null;
    root?: HTMLElement | null;
  }

  let { ways, share, topics, listed, counts, open, visitor = null, root = $bindable(null) }: Props = $props();

  const way = whichWay();
  const total = $derived(KINDS.reduce((sum, kind) => sum + counts[kind], 0));
  const here = $derived(KINDS.filter((kind) => counts[kind] > 0));
  const kinds = $derived(new Intl.ListFormat('en-GB').format(here.map((kind) => kindWords(kind).toLocaleLowerCase('en-GB'))));
  const what = $derived.by(() => {
    const count = capital(numberWord(total));
    if (visitor && visitor.portals > 0) {
      return m.drawn_explore_say_with({ count, kinds, portals: countOf('portal', visitor.portals) });
    }
    return here.length === 1 ? capital(countOf(here[0] as PieceType, total)) : m.drawn_explore_say({ count, kinds });
  });
  const opens = $derived.by(() => {
    if (open === null) return '';
    const count = capital(numberWord(open));
    if (visitor) {
      if (open === 0) return '';
      if (open === total) return m.drawn_explore_free_every();
      return open === 1 ? m.drawn_explore_free_one() : m.drawn_explore_free_some({ count });
    }
    if (open === total) return m.drawn_explore_all_open();
    if (open === 0) return m.drawn_explore_none_open();
    return open === 1 ? m.drawn_explore_one_open() : m.drawn_explore_some_open({ count });
  });

  let say = $state<HTMLElement>();
  let list = $state<HTMLElement>();
  let drawn = $state.raw<{ width: number; height: number; streams: Bundle[] } | null>(null);
  let flows = $state(false);

  $effect(() => {
    if (!root || !say || !list || ways.length === 0) return;
    const [top, line, words, followed] = [root, say, list, share];
    flows = !arrived;
    arrived = true;
    return redraws(top, () => {
      const box = top.getBoundingClientRect();
      const at = boxIn(box);
      const phone = isNarrow();
      const width = Math.round(box.width);
      const height = Math.round(box.height);
      drawn = {
        width,
        height,
        streams: topStreams({
          width,
          height,
          words: [...words.querySelectorAll('.xp-t')].map(at),
          say: at(line),
          narrow: phone || isTight(top),
          source: phone ? markIn(box) : null,
          share: followed,
        }),
      };
    });
  });
</script>

<div class="xp-top" bind:this={root}>
  {#if drawn}
    <svg class="xp-s" class:flow={flows} viewBox="0 0 {drawn.width} {drawn.height}" aria-hidden="true">
      {#each drawn.streams as stream, i (i)}<g class="st" data-i={i}><Streams drawn={stream} /></g>{/each}
    </svg>
  {/if}
  <div class="dr-wrap">
    <header class="dr-top xp-h">
      <h1>{way.words}</h1>
      {#if total > 0}
        <p class="xp-say" bind:this={say}>
          {what}{#if topics > ways.length}, <a class="xp-tl" href={listed ? '/explore' : '/explore?topics=1'} aria-current={listed ? 'true' : undefined} data-sveltekit-noscroll data-sveltekit-keepfocus>{m.drawn_explore_in_topics({ count: numberWord(topics) })}</a>{/if}.
          {opens}
        </p>
      {/if}
    </header>
    {#if ways.length > 0}
      <nav aria-label={m.kind_topics()}>
        <ul class="xp-ts" style:--xp-n={Math.max(3, ways.length)} bind:this={list}>
          {#each ways as topic, i (topic.slug)}
            <li>
              <a
                class="xp-t"
                href={visitor ? visitor.hrefOf(topic.slug) : `/topics/${topic.slug}`}
                data-i={i}
                aria-current={visitor?.topic === topic.slug ? 'true' : undefined}
                data-sveltekit-noscroll={visitor ? '' : undefined}
              >
                <b data-travels="words:topic/{topic.slug}">{topic.head}</b>
                <span>{#if topic.name}{topic.name}&nbsp;<small>{topic.count}</small>{:else}{countPieces(topic.count)}{/if}</span>
              </a>
            </li>
          {/each}
        </ul>
      </nav>
    {/if}
  </div>
</div>
