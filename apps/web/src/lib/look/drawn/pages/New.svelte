<!--
  @component New since you were last here, in the drawn look. The same list as
  `$lib/components/new-since/NewSincePage.svelte` (what came in since the
  visit this person's activity holds), drawn as one dated line: newest at the
  top, a heading for each day, then the place where they were, and what came
  before it.

  - Nothing new says so, and what came before is there.
  - Somebody new here, in a week when nothing came in, has the newest work.
  - A read that failed says so and can be asked again; it never looks like
    nothing new.

  How far they are in a piece is this browser's own rows, and what the server
  has under way where this browser holds it already: nothing is asked for.
-->
<script module lang="ts">
  import sheet from '../styles/new.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { page } from '$app/state';
  import { type PlaybackProgress, progressCollection, useLiveQuery } from '$lib/collections';
  import type { Piece } from '$lib/kinds/filters';
  import type { NewSincePageData } from '$lib/new-since/page';
  import { type FrameSets, placeSets } from '$lib/org-copy/place-sets';
  import { piecesOf } from '$lib/org-copy/views/common';
  import { forYouPieceOf } from '$lib/org-copy/views/for-you';
  import { orgWords } from '$lib/org-copy/words.svelte';
  import * as m from '$paraglide/messages';
  import { whereOf } from '../explore/been';
  import LongList from '../filter/LongList.svelte';
  import { arrivalsOf, dayOf } from '../new/arrivals';
  import CardMenu from '../parts/CardMenu.svelte';
  import Failed from '../parts/Failed.svelte';
  import Icon from '../parts/Icon.svelte';
  import ListItem from '../parts/ListItem.svelte';
  import { cardOf, choicesFor, pieceHref } from '../piece';
  import { howPiece, kindName } from '../say';

  interface Props {
    data: NewSincePageData;
    /** What the frame brought, for what came before. */
    frame: FrameSets;
    org: { id: string; slug: string };
  }

  const { data, frame, org }: Props = $props();
  const uid = $props.id();

  const now = $derived(new Date(data.now));
  const sets = $derived(placeSets(org, frame));
  const shown = $derived(
    data.newSince.ok ? arrivalsOf(data.newSince.value, piecesOf(sets.now('catalogue')), now) : null
  );

  // How far they are, and what they have finished.
  const progress = useLiveQuery((q) => q.from({ item: progressCollection }), undefined, {
    ssrData: [] as PlaybackProgress[],
  });
  const where = $derived.by(() => {
    const underWay = sets.now('activity')?.underWay;
    return whereOf(underWay?.ok ? underWay.value.items : [], (progress.data ?? []) as PlaybackProgress[]);
  });

  // What each is about, in its first sentence: never waited for, and kept in
  // this browser. One without a description has none, and no gap for one.
  const words = $derived(orgWords.of(org.id));
  $effect(() => orgWords.ask(org));
  // Its place is kept from the first HTML until the first question is over,
  // answered or not. Once: one that is asked again opens no gap again.
  let over = $state(false);
  $effect(() => {
    if (!orgWords.asking(org.id)) over = true;
  });
  const aboutOf = (piece: Piece) => (words ? (words.lines[piece.id] ?? '') : over ? '' : null);

  /** The day in a line's own words: a date is never broken in two. */
  const dayIn = (piece: Piece) => dayOf(piece.publishedAt, now)?.replaceAll(' ', '\u00a0') ?? null;

  const LARGE = '(max-width: 43.75rem) 88vw, 17rem';
  const SMALL = '(max-width: 43.75rem) 34vw, 17rem';
</script>

{#snippet one(piece: Piece, day: string | null, large?: boolean)}
  {@const row = forYouPieceOf(piece)}
  {@const { what, ...drawn } = cardOf(row)}
  {@const href = pieceHref(page.url, row, org.slug)}
  {@const left = where.left.get(piece.id)}
  {@const said = left ? m.drawn_kind_long({ kind: kindName(drawn.kind), time: left }) : what}
  <ListItem
    {...drawn}
    {href}
    about={large === undefined ? undefined : aboutOf(piece)}
    say={day ? m.drawn_new_day({ what: said, day }) : said}
    how={howPiece(row, data.access)}
    at={where.begun.get(piece.id) ?? null}
    done={where.finished.has(piece.id)}
    sizes={large === undefined ? '6rem' : large ? LARGE : SMALL}
    eager={large}
    class={large ? 'nw__big' : ''}
  >
    {#snippet menu()}<CardMenu title={piece.title} class="it__b" of={() => choicesFor(row, href, org, data.access)} />{/snippet}
  </ListItem>
{/snippet}

<div class="dr-page dr-new">
  <div class="dr-wrap nw">
    <header class="dr-top">
      <h1>{shown?.title ?? m.new_since_page_title()}</h1>
      {#if shown?.say}<p class="nw__say">{shown.say}</p>{/if}
    </header>

    {#each shown ? [shown] : [] as { came, large, capped, mark, before }, i (i)}
      {#if came.length > 0 || before.length > 0}
        <div class="nw__line">
          {#if came.length > 0}
            <div data-queue={m.new_since_page_title()}>
              <LongList items={came} key={({ id }) => id} heading={(piece) => dayOf(piece.publishedAt, now)} level={2} class="list nw__day">
                {#snippet line(piece)}{@render one(piece, null, large.has(piece.id))}{/snippet}
              </LongList>
            </div>
          {/if}
          {#if capped}<p class="nw__cap">{m.new_since_capped({ count: String(came.length) })}</p>{/if}
          {#if before.length > 0}
            <section aria-labelledby="{uid}-was" data-queue={mark}>
              <h2 class="fl-un nw__here" id="{uid}-was">{mark}</h2>
              <ul class="list nw__was">
                {#each before as piece (piece.id)}{@render one(piece, dayIn(piece))}{/each}
              </ul>
            </section>
          {/if}
        </div>
      {/if}
    {:else}
      <Failed say={m.drawn_new_unread()} />
    {/each}

    <p class="nw__back"><a class="ink-under" href="/"><Icon name="left" />{m.drawn_new_back()}</a></p>
  </div>
</div>
