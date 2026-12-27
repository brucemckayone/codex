<!--
  @component The top of Explore for a visitor: which way tonight, either side
  of the water that comes down between the words, how much there is, and a way
  in for each topic with a stream beside it. The water is drawn behind all of
  it (`../water/start`); where it cannot be, the streams stand still here,
  from where the words are.
-->
<script lang="ts">
  import type { PieceType } from '$lib/kinds/filters';
  import * as m from '$paraglide/messages';
  import type { Bundle } from '../draw/bundle';
  import Mark from '../frame/Mark.svelte';
  import Streams from '../parts/Streams.svelte';
  import { capital, countOf, countPieces, numberWord } from '../say';
  import { topStreams } from './draw';
  import { KINDS, kindWords } from './groups';
  import { boxIn, isNarrow, markIn, redraws } from './measure';
  import type { TopicWay } from './order';
  import { whichWay } from './which-way.svelte';

  interface Props {
    /** The topics with a stream. */
    ways: readonly TopicWay[];
    counts: Readonly<Record<PieceType, number>>;
    portals: number;
    /** How many are free once they join; null when that is not known. */
    free: number | null;
    /** The one that is chosen. */
    topic: string | null;
    /** Null: no topic. */
    hrefOf: (slug: string | null) => string;
    /** No water is drawn: the streams stand still. */
    still: boolean;
    root?: HTMLElement | null;
  }

  let { ways, counts, portals, free, topic, hrefOf, still, root = $bindable(null) }: Props = $props();

  const way = whichWay();
  /** The last word stands by itself, on the other side of the water. */
  const halves = $derived(/^(.+)\s(\S+)$/.exec(way.words)?.slice(1) ?? [way.words]);
  const total = $derived(KINDS.reduce((sum, kind) => sum + counts[kind], 0));
  const what = $derived.by(() => {
    const here = KINDS.filter((kind) => counts[kind] > 0);
    const kinds = new Intl.ListFormat('en-GB').format(here.map((kind) => kindWords(kind).toLocaleLowerCase('en-GB')));
    const count = capital(numberWord(total));
    if (portals > 0) return m.drawn_explore_say_with({ count, kinds, portals: countOf('portal', portals) });
    return here.length === 1 ? capital(countOf(here[0] as PieceType, total)) : m.drawn_explore_say({ count, kinds });
  });
  const opens = $derived.by(() => {
    if (!free) return '';
    if (free === total) return m.drawn_explore_free_every();
    return free === 1 ? m.drawn_explore_free_one() : m.drawn_explore_free_some({ count: capital(numberWord(free)) });
  });

  let say = $state<HTMLElement>();
  let list = $state<HTMLElement>();
  let mark = $state<HTMLElement>();
  let drawn = $state.raw<{ width: number; height: number; streams: Bundle[] } | null>(null);

  $effect(() => {
    if (!still || !root || !say || !list) return;
    const [top, line, words, from] = [root, say, list, mark];
    return redraws(top, () => {
      const box = top.getBoundingClientRect();
      const at = boxIn(box);
      const narrow = isNarrow();
      const rises = from?.offsetWidth ? at(from) : null;
      drawn = {
        width: Math.round(box.width),
        height: Math.round(box.height),
        streams: topStreams({
          width: Math.round(box.width),
          height: Math.round(box.height),
          words: [...words.querySelectorAll('.xv-t b')].map(at),
          say: at(line),
          narrow,
          source: narrow ? markIn(box) : null,
          rises: rises && { x: (rises.l + rises.r) / 2, y: rises.b - 4, parts: at(line).b },
          share: ways.map(() => 0),
        }),
      };
    });
  });
</script>

<div class="xv-top" bind:this={root}>
  {#if still && drawn}
    <svg class="xp-s" viewBox="0 0 {drawn.width} {drawn.height}" aria-hidden="true">
      {#each drawn.streams as stream, i (i)}<g class="st" data-i={i}><Streams drawn={stream} /></g>{/each}
    </svg>
  {/if}
  <div class="dr-wrap">
    <span class="xv-mark" bind:this={mark}><Mark /></span>
    <h1>{#each halves as half, i (i)}{#if i}{' '}{/if}<span>{half}</span>{/each}</h1>
    {#if total > 0}<p class="xv-say" bind:this={say}>{what}. {opens}</p>{/if}
    {#if ways.length > 0}
      <nav aria-label={m.kind_topics()}>
        <ul class="xv-ts" style:--xv-n={ways.length} bind:this={list}>
          {#each ways as { slug, head, name, count, topic: { description } }, i (slug)}
            <li>
              <!-- Pressed again it goes off, as every choice does. -->
              <a class="xv-t" href={hrefOf(topic === slug ? null : slug)} data-i={i} aria-current={topic === slug ? 'true' : undefined} data-sveltekit-noscroll>
                <b>{head}</b>
                <span class="xv-t__n">{#if name}{name}&nbsp;<small>{count}</small>{:else}{countPieces(count)}{/if}</span>
                {#if description}<span class="xv-t__d">{description}</span>{/if}
              </a>
            </li>
          {/each}
        </ul>
      </nav>
    {/if}
  </div>
</div>
