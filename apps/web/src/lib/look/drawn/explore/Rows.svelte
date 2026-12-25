<!--
  @component Explore with nothing chosen: what is new, a row for each topic it
  leads with, the portals after the first two of those, and last what no topic
  holds, which would be on no row at all.
-->
<script lang="ts">
  import type { ForYouAccess, ForYouPortal, ForYouRead } from '$lib/for-you/types';
  import type { Piece } from '$lib/kinds/filters';
  import { LOOSE } from '$lib/kinds/view';
  import type { TopicPortal } from '$lib/topics/page';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import * as m from '$paraglide/messages';
  import Failed from '../parts/Failed.svelte';
  import Row from '../parts/Row.svelte';
  import Waiting from '../parts/Waiting.svelte';
  import { numberWord } from '../say';
  import type { Where } from './been';
  import { doorsOf } from './doors';
  import type { Rows, TopicWay } from './order';
  import { ROW } from './order';
  import PieceCard from './PieceCard.svelte';
  import PortalCard from './PortalCard.svelte';

  interface Props {
    rows: Rows;
    portals: ForYouRead<TopicPortal[]> | Promise<ForYouRead<TopicPortal[]>>;
    yours: ForYouRead<ForYouPortal[]> | Promise<ForYouRead<ForYouPortal[]>>;
    org: { id: string; slug: string };
    access: ForYouRead<ForYouAccess>;
    where: Where;
    again: () => void;
  }

  const { rows, portals, yours, org, access, where, again }: Props = $props();

  const before = $derived(rows.topics.slice(0, 2));
  const after = $derived(rows.topics.slice(2));
  const doors = $derived(
    portals instanceof Promise || yours instanceof Promise
      ? Promise.all([portals, yours])
      : ([portals, yours] as const)
  );
  const allOf = (count: number) =>
    count > 1 ? m.drawn_explore_row_all({ count: numberWord(count) }) : m.drawn_explore_row_see();
  /** "Healing. Hands-on work and rest.", where its large words are not its name. */
  const leadOf = ({ name, topic }: TopicWay) =>
    [name && `${name}.`, topic.description].filter(Boolean).join(' ') || null;
</script>

{#snippet card(piece: Piece)}<PieceCard {piece} {org} {access} {where} />{/snippet}

{#snippet topic({ way, pieces }: Rows['topics'][number])}
  <Row
    title={way.head}
    queue={way.name ?? way.head}
    lead={leadOf(way)}
    link={{ href: `/topics/${way.slug}`, label: allOf(way.count) }}
    items={pieces}
    key={(piece) => piece.id}
    {card}
  />
{/snippet}

{#if rows.fresh.length > 0}
  <Row title={m.drawn_explore_new()} link={{ href: '/new', label: m.drawn_explore_new_all() }} items={rows.fresh} key={(piece) => piece.id}>
    {#snippet card(piece, i)}<PieceCard {piece} {org} {access} {where} eager={i < 4} />{/snippet}
  </Row>
{/if}

{#each before as row (row.way.slug)}{@render topic(row)}{/each}

<Awaits value={doors}>
  {#snippet waiting()}<Waiting />{/snippet}
  {#snippet children([read, mine])}
    {@const items = read.ok ? doorsOf(read.value, mine, access) : []}
    {#if !read.ok}
      <Failed say={m.drawn_gates_failed()} onagain={again} />
    {:else if items.length > 0}
      <Row title={m.drawn_gates()} lead={m.drawn_gates_say()} link={{ href: '/portals', label: m.drawn_portals_every({ count: numberWord(read.value.length) }) }} {items} key={({ portal }) => portal.pageId}>
        {#snippet card(door)}<PortalCard {door} />{/snippet}
      </Row>
    {/if}
  {/snippet}
</Awaits>

{#each after as row (row.way.slug)}{@render topic(row)}{/each}

{#if rows.loose.length > 0}
  <Row
    title={rows.topics.length > 0 ? m.drawn_explore_also() : m.drawn_explore_everything()}
    lead={rows.topics.length > 0 ? m.drawn_explore_also_say() : null}
    link={rows.loose.length > ROW ? { href: `/explore?topic=${LOOSE}`, label: allOf(rows.loose.length) } : null}
    items={rows.loose.slice(0, ROW)}
    key={(piece) => piece.id}
    {card}
  />
{/if}
