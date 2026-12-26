<!--
  @component A topic, once the space's shelves are in: its stream, everything
  in it, and where it goes deeper. All of it is worked out from what the
  browser holds.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { type PlaybackProgress, progressCollection, useLiveQuery } from '$lib/collections';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import type { LinkedTopic, TopicItem } from '$lib/components/topic/topic-card.types';
  import type { ExploreData, ExploreShelves } from '$lib/org-copy/views/explore';
  import { makersOf, portalsIn } from '$lib/topics/page';
  import { onScrollFrame } from '$lib/utils/on-scroll-frame';
  import { buildCreatorsUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import Failed from '../parts/Failed.svelte';
  import Icon from '../parts/Icon.svelte';
  import { HOLDS_NOTHING } from '../piece';
  import { numberWord } from '../say';
  import ShareButton from '../share/ShareButton.svelte';
  import type { Shared } from '../share/shared';
  import { whereOf } from './been';
  import { readChosen, waysOf } from './choose';
  import Every from './Every.svelte';
  import Ground from './Ground.svelte';
  import { type Choosing, KINDS } from './groups';
  import { landed } from './landed.svelte';
  import { nearTo, waysIn } from './order';
  import Stream from './Stream.svelte';

  interface Props {
    topic: TopicItem;
    shelves: ExploreShelves;
    data: ExploreData;
    /** What is under way here, by id, before its rows are in. */
    waiting: readonly string[];
    /** How many portals are filed under it, before they are in. */
    portalCount: number;
    org: { id: string; slug: string; name: string };
    again: () => void;
  }

  const { topic, shelves, data, waiting, portalCount, org, again }: Props = $props();
  const uid = $props.id();

  const access = $derived(shelves.access);
  const unread = $derived(KINDS.filter((kind) => !shelves.kinds[kind].ok));
  const every = $derived(
    KINDS.flatMap((kind) => {
      const read = shelves.kinds[kind];
      return read.ok ? read.pieces : [];
    })
  );
  const topics = $derived(shelves.topics.ok ? shelves.topics.value : []);
  const ways = $derived(waysIn(topics, every));
  const pieces = $derived(every.filter((piece) => piece.categorySlugs.includes(topic.slug)));

  const progress = useLiveQuery((q) => q.from({ item: progressCollection }), undefined, {
    ssrData: [] as PlaybackProgress[],
  });
  const underWay = landed(() => data.underWay);
  const where = $derived(
    whereOf(
      underWay.now?.ok ? underWay.now.value : [],
      (progress.data ?? []) as PlaybackProgress[],
      underWay.now ? [] : waiting
    )
  );
  const isOpen = $derived.by(() => {
    const holds = access.ok ? access.value : HOLDS_NOTHING;
    const open = new Set(pieces.filter((piece) => waysOf(piece, holds)[0] === 'open').map(({ id }) => id));
    return ({ id }: { id: string }) => open.has(id);
  });

  const makers = $derived(makersOf(pieces, shelves.people));
  const only = $derived(makers.length === 1 ? makers[0] : null);
  const choosing: Choosing = $derived({
    chosen: readChosen(page.url.searchParams),
    pieces,
    ground: { access, topics },
    topics: [],
    makers,
    org: org.name,
    inTopic: topic.slug,
  });
  /** With four or fewer the stream is everything. */
  const listed = $derived(pieces.length > 4);

  /** What a membership would open, said to somebody who has none here. */
  const plan = $derived.by(() => {
    if (!access.ok || access.value.tierId !== null) return null;
    const holds = access.value;
    const shut = pieces.filter((piece) => !isOpen(piece));
    const count = shut.filter((piece) => waysOf(piece, holds).includes('member')).length;
    if (count === 0) return null;
    if (count === pieces.length) return m.topic_members_all();
    return count === shut.length ? m.topic_members_rest() : `${m.topic_some_for_members({ count: String(count) })}.`;
  });

  // ── Its portals, and theirs ─────────────────────────────────────────
  const doors = $derived(
    data.portals instanceof Promise || data.yours instanceof Promise
      ? Promise.all([data.portals, data.yours])
      : ([data.portals, data.yours] as const)
  );
  const portals = landed(() => data.portals);
  const goesDeeper = $derived(
    portals.now
      ? portals.now.ok && portalsIn(portals.now.value, topic.slug).lead !== null
      : portalCount > 0
  );
  const others = $derived(nearTo(ways, topic.slug));

  function shared(): Shared {
    // The picture a chat shows comes with the page as it was opened; no shelf has it.
    const opened = page.data.topic as LinkedTopic | null | undefined;
    return {
      kind: 'topic',
      title: topic.name,
      about: topic.description ?? null,
      url: new URL(`/topics/${topic.slug}`, page.url).href,
      space: org.name,
      picture: topic.coverImageUrl ?? null,
      share: opened?.slug === topic.slug ? opened.share : null,
      // With a shelf that could not be read nobody knows how many there are.
      pieces: unread.length === 0 ? pieces.length : 0,
    };
  }

  // ── The bar at the foot ─────────────────────────────────────────────
  const streamId = `${uid}-s`;
  const everyId = `${uid}-e`;
  const underId = `${uid}-u`;
  let at = $state(streamId);
  claimBarTools(() => ({
    label: m.topic_jumps_label(),
    jumps: listed
      ? [
          { target: streamId, label: m.drawn_topic_stream() },
          { target: everyId, label: m.drawn_topic_every(), count: pieces.length },
          ...(goesDeeper ? [{ target: underId, label: m.drawn_topic_deeper() }] : []),
        ]
      : [],
    current: at,
    searchLabel: m.topic_search({ topic: topic.name }),
  }));
  $effect(() =>
    onScrollFrame(() => {
      const past = (id: string) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < innerHeight * 0.4;
      at = past(underId) ? underId : past(everyId) ? everyId : streamId;
    })
  );

  const FAILED = {
    video: m.drawn_explore_films_failed,
    audio: m.drawn_explore_recordings_failed,
    written: m.drawn_explore_reads_failed,
  };
  const lead = $derived(topic.leadIn?.trim() || null);
</script>

{#snippet streams()}
  {#if others.length > 0}
    <nav class="tp-o" aria-labelledby="{uid}-o">
      <h2 id="{uid}-o">{others.length < ways.length - 1 ? m.drawn_topic_near() : m.drawn_topic_others()}</h2>
      <ul>
        {#each others as way (way.slug)}<li><a class="ink-under" href="/topics/{way.slug}">{way.head}</a></li>{/each}
        {#if others.length < ways.length - 1}
          <li><a class="ink-under" href="/explore?topics=1">{m.drawn_topics_all({ count: numberWord(ways.length) })}</a></li>
        {/if}
      </ul>
    </nav>
  {/if}
{/snippet}

<Stream id={streamId} title={lead ?? topic.name} name={lead ? topic.name : null} blurb={topic.description} slug={topic.slug} {pieces} {isOpen} {org} {access} {where}>
  {#snippet said()}
    {#if unread.length === KINDS.length}
      <Failed say={m.drawn_pieces_failed()} onagain={again} />
    {:else}
      {#each unread as kind (kind)}<Failed say={FAILED[kind]()} onagain={again} />{/each}
      {#if pieces.length === 0 && unread.length === 0}<p>{m.topic_nothing_yet()}</p>{/if}
    {/if}
    {#if plan}<p class="tp-p">{plan} <a href="/pricing">{m.topic_see_membership()}</a></p>{/if}
    {#if only}
      <p class="tp-p">
        {m.drawn_topic_by({ name: only.name })}
        {#if only.username}<a href={buildCreatorsUrl(page.url, `/${only.username}`)}>{m.topic_their_page()}</a>{/if}
      </p>
    {/if}
    <ShareButton class="tp-sh" {shared}><Icon name="share" /><span class="ink-under">{m.drawn_topic_share()}</span></ShareButton>
  {/snippet}

  {#if listed}<Every of={choosing} name={topic.name} {makers} {isOpen} {org} {access} {where} id={everyId} />{/if}

  {#snippet foot()}
    <Awaits value={doors}>
      {#snippet waiting()}
        {#if portalCount > 0}
          <section class="tp-u in-dark" aria-hidden="true">
            <div class="dr-wrap">
              <div class="tp-uw">
                <p>{m.drawn_topic_deeper()}</p>
                <h2><Skeleton words={16} /></h2>
                <p class="tp-ul"><Skeleton words={70} /></p>
                <p><Skeleton words={30} /></p>
              </div>
              {@render streams()}
            </div>
          </section>
        {:else}
          <section class="tp-e dr-wrap">{@render streams()}</section>
        {/if}
      {/snippet}
      {#snippet children([read, yours])}
        {@const theirs = new Set(yours.ok ? yours.value.map((portal) => portal.pageId) : [])}
        {@const here = read.ok ? portalsIn(read.value, topic.slug, theirs) : { lead: null, rest: [] }}
        {#each here.lead ? [here.lead] : [] as deeper (deeper.pageId)}
          <Ground lead={deeper} rest={here.rest} {yours} {access} id={underId}>{@render streams()}</Ground>
        {:else}
          <section class="tp-e dr-wrap">
            {#if !read.ok}<Failed say={m.drawn_gates_failed()} onagain={again} />{/if}
            {@render streams()}
          </section>
        {/each}
      {/snippet}
    </Awaits>
  {/snippet}
</Stream>
