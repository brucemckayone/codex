<!--
  @component Explore with nothing chosen, for a visitor: what is new, what is
  free once they join with the way in at its end, then night over the portals
  and the films, and morning at the recordings; the reads, and a row for each
  topic. The pictures stand still, and the water has a place in every row
  (`.xv-r`, `styles/explore-visit.css`): between two of them, another two in
  the next.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import type { Piece, PieceType } from '$lib/kinds/filters';
  import * as m from '$paraglide/messages';
  import { capital, countOf, numberWord } from '../say';
  import Join from '../visit/Join.svelte';
  import { type Chosen, NOTHING } from './choose';
  import { KINDS } from './groups';
  import type { TopicWay } from './order';
  import VisitorCard from './VisitorCard.svelte';
  import type { VisitorRows } from './visitor';

  interface Props {
    rows: VisitorRows;
    /** How many are free, and how many of each kind there are. */
    free: number;
    counts: Readonly<Record<PieceType, number>>;
    /** How many streams there are: with enough of them, a row stands under them, one picture to each. */
    streams: number;
    about: Readonly<Record<string, string>>;
    addressOf: (chosen: Chosen) => string;
    org: { id: string; slug: string };
    access: ForYouRead<ForYouAccess>;
    signedIn: boolean;
    join: string;
    portals: Snippet;
    /** There are portals to show, or it is said that they were not read. */
    gates: boolean;
    /** Where it is dark. */
    night?: HTMLElement | null;
  }

  let { rows, free, counts, streams, about, addressOf, org, access, signedIn, join, portals, gates, night = $bindable(null) }: Props = $props();

  const TITLE = { video: m.frame_kind_watch, audio: m.frame_kind_listen, written: m.frame_kind_read };
  /** How wide each picture is shown, and which look its row has. */
  const HOW = {
    video: { row: 'xv-m', sizes: '(max-width: 43.75rem) 44vw, 21rem' },
    audio: { row: 'xv-l', sizes: '(max-width: 43.75rem) 5.6rem, 10.5rem' },
    written: { row: 'xv-b', sizes: '(max-width: 43.75rem) 44vw, 17rem' },
  } as const;
  const SMALL = '(max-width: 43.75rem) 44vw, 14rem';
  const under = $derived(streams >= 4 ? 'xv-r xv-s xv-u' : 'xv-r xv-s');
  const all = (href: string, count: number) => ({ href, label: m.drawn_explore_row_all({ count: numberWord(count) }) });
  /** On a phone fewer stand here, and the rest are a press away. */
  const FEW = 7;
</script>

{#snippet card(piece: Piece, sizes: string, eager = false)}<VisitorCard {piece} {org} {access} {signedIn} {sizes} {eager} />{/snippet}
{#snippet kindRow(kind: PieceType)}
  {#each rows.kinds[kind].length > 0 ? [HOW[kind]] : [] as how (kind)}
    <section class="xv-sh" aria-labelledby="xv-{kind}">
      <header class="xv-h">
        <h2 id="xv-{kind}">{TITLE[kind]()}</h2>
        <a class="ink-under" href={addressOf({ ...NOTHING, kind })}>{capital(countOf(kind, counts[kind]))}</a>
      </header>
      <ul class="xv-r {how.row}">
        {#each rows.kinds[kind] as piece (piece.id)}
          <li><VisitorCard {piece} {org} {access} {signedIn} about={kind === 'written' ? undefined : about[piece.id]} sizes={how.sizes} /></li>
        {/each}
      </ul>
    </section>
  {/each}
{/snippet}

{#if rows.fresh.length > 0}
  <section class="xv-sh xv-sh--new" aria-labelledby="xv-new">
    <header class="xv-h"><h2 id="xv-new">{m.drawn_explore_new()}</h2></header>
    <ul class="{under} xv-one" style:--xv-n={streams}>
      {#each rows.fresh.slice(0, streams >= 4 ? streams : undefined) as piece, i (piece.id)}<li>{@render card(piece, SMALL, i < 4)}</li>{/each}
    </ul>
  </section>
{/if}

{#if rows.free.length > 0}
  <section class="xv-sh xv-sh--free" aria-labelledby="xv-free">
    <header class="xv-h">
      <h2 id="xv-free">{free === 1 ? m.drawn_explore_free_one() : m.drawn_explore_free_some({ count: capital(numberWord(free)) })}</h2>
      <p>{m.drawn_explore_free_say()}</p>
    </header>
    <ul class={under} style:--xv-n={streams}>
      {#each rows.free as piece (piece.id)}<li>{@render card(piece, SMALL)}</li>{/each}
      <li class="xv-join"><Join orgId={org.id} {signedIn} href={join} /><p>{m.drawn_visit_free()}</p></li>
    </ul>
    {#each free > Math.min(FEW, rows.free.length) ? [all(addressOf({ ...NOTHING, who: 'open' }), free)] : [] as { href, label } (href)}
      <a class="xv-all ink-under" class:xv-all--phone={free === rows.free.length} {href}>{label}</a>
    {/each}
  </section>
{/if}

{#if gates || rows.kinds.video.length > 0}
  <div class="xv-night in-dark">
    <span class="xv-night__in" bind:this={night}></span>
    {@render portals()}
    {@render kindRow('video')}
  </div>
{/if}
{#each KINDS.filter((kind) => kind !== 'video') as kind (kind)}{@render kindRow(kind)}{/each}

{#each rows.topics as { way, pieces } (way.slug)}
  <section class="xv-sh" aria-labelledby="xv-t-{way.slug}">
    <ul class="xv-r xv-s xv-topic">
      <li class="xv-tp">
        <h2 id="xv-t-{way.slug}">{way.head}</h2>
        {#if way.name}<p class="xv-tp__n">{way.name}</p>{/if}
        {#if way.topic.description}<p>{way.topic.description}</p>{/if}
        <a class="ink-under" href={addressOf({ ...NOTHING, topic: way.slug })}>
          {way.count > 1 ? m.drawn_explore_row_all({ count: numberWord(way.count) }) : m.drawn_explore_row_see()}
        </a>
      </li>
      {#each pieces as piece (piece.id)}<li>{@render card(piece, SMALL)}</li>{/each}
    </ul>
  </section>
{/each}
