<!--
  @component Explore with nothing chosen, for a visitor: what is new, what is
  free once they join with the way in at its end, the portals, each kind, and
  a row for each topic. Each leads to the same page with that chosen.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { ForYouAccess, ForYouRead } from '$lib/for-you/types';
  import type { Piece, PieceType } from '$lib/kinds/filters';
  import * as m from '$paraglide/messages';
  import Row from '../parts/Row.svelte';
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
    about: Readonly<Record<string, string>>;
    addressOf: (chosen: Chosen) => string;
    org: { id: string; slug: string };
    access: ForYouRead<ForYouAccess>;
    signedIn: boolean;
    join: string;
    portals: Snippet;
  }

  const { rows, free, counts, about, addressOf, org, access, signedIn, join, portals }: Props = $props();

  const TITLE = { video: m.frame_kind_watch, audio: m.frame_kind_listen, written: m.frame_kind_read };
  const leadOf = ({ name, topic }: TopicWay) => [name && `${name}.`, topic.description].filter(Boolean).join(' ') || null;
</script>

{#snippet card(piece: Piece)}<VisitorCard {piece} {org} {access} {signedIn} />{/snippet}

{#if rows.fresh.length > 0}
  <Row title={m.drawn_explore_new()} items={rows.fresh} key={(piece) => piece.id}>
    {#snippet card(piece, i)}<VisitorCard {piece} {org} {access} {signedIn} eager={i < 4} />{/snippet}
  </Row>
{/if}

{#if rows.free.length > 0}
  <Row
    title={free === 1 ? m.drawn_explore_free_one() : m.drawn_explore_free_some({ count: capital(numberWord(free)) })}
    lead={m.drawn_explore_free_say()}
    link={free > rows.free.length ? { href: addressOf({ ...NOTHING, who: 'open' }), label: m.drawn_explore_row_all({ count: numberWord(free) }) } : null}
    items={rows.free}
    key={(piece) => piece.id}
    {card}
  >
    {#snippet after()}
      <div class="xv-join"><Join orgId={org.id} {signedIn} href={join} /><p>{m.drawn_visit_free()}</p></div>
    {/snippet}
  </Row>
{/if}

{@render portals()}

{#each KINDS.filter((kind) => rows.kinds[kind].length > 0) as kind (kind)}
  <Row
    title={TITLE[kind]()}
    link={{ href: addressOf({ ...NOTHING, kind }), label: capital(countOf(kind, counts[kind])) }}
    items={rows.kinds[kind]}
    key={(piece) => piece.id}
  >
    {#snippet card(piece)}<VisitorCard {piece} {org} {access} {signedIn} about={about[piece.id]} />{/snippet}
  </Row>
{/each}

{#each rows.topics as { way, pieces } (way.slug)}
  <Row
    title={way.head}
    lead={leadOf(way)}
    link={{
      href: addressOf({ ...NOTHING, topic: way.slug }),
      label: way.count > 1 ? m.drawn_explore_row_all({ count: numberWord(way.count) }) : m.drawn_explore_row_see(),
    }}
    items={pieces}
    key={(piece) => piece.id}
    {card}
  />
{/each}
