<!--
  @component For you, in the drawn look. The same data, choices and actions as
  `$lib/components/for-you/ForYou.svelte`; only the drawing is its own.

  Theirs first: the hour and where they stand, Carry on (or something to begin
  with), their portals, what is new. Then the org's: what it picked, its
  topics, the rest of the library, and the portals to go into next. Nothing is
  on the page twice. Every row has a shape of its own, so the page has an
  order you can see.

  What streams stands as its own waiting shape until it is in, and a read that
  failed says so: it never looks like "nothing here".
-->
<script module lang="ts">
  import sheet from '../styles/foryou.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import {
    type LibraryItem,
    libraryCollection,
    loadLibraryFromServer,
    type PlaybackProgress,
    progressCollection,
    useLiveQuery,
  } from '$lib/collections';
  import { libraryNeverRead } from '$lib/collections/library';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import PayLine from '$lib/components/membership/PayLine.svelte';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { continueActions } from '$lib/for-you/continue-actions';
  import { libraryRow, liveTopics } from '$lib/for-you/org';
  import type {
    ForYouAccess,
    ForYouContinue,
    ForYouData,
    ForYouNewSince,
    ForYouPiece,
    ForYouPortal,
    ForYouRead,
  } from '$lib/for-you/types';
  import {
    continueCount,
    continueShown,
    newSinceShown,
    portalsInOrder,
    portalsTally,
    sinceWords,
    yoursIds,
  } from '$lib/for-you/yours';
  import { finishedAt } from '$lib/library/history';
  import { newSinceTitle } from '$lib/new-since/page';
  import { getLibraryDisputeState } from '$lib/subscription/library-access';
  import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
  import { onScrollFrame } from '$lib/utils/on-scroll-frame';
  import { buildContentUrl, buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import { closedOf } from '../closed';
  import Card from '../parts/Card.svelte';
  import CardMenu from '../parts/CardMenu.svelte';
  import Failed from '../parts/Failed.svelte';
  import Head from '../parts/Head.svelte';
  import Icon from '../parts/Icon.svelte';
  import ListItem from '../parts/ListItem.svelte';
  import Photo from '../parts/Photo.svelte';
  import PickVerb from '../parts/PickVerb.svelte';
  import PlaceLine from '../parts/PlaceLine.svelte';
  import PortalBand from '../parts/PortalBand.svelte';
  import PortalDeck from '../parts/PortalDeck.svelte';
  import PortalGate from '../parts/PortalGate.svelte';
  import Row from '../parts/Row.svelte';
  import Waiting from '../parts/Waiting.svelte';
  import { cardOf, choicesFor, choicesUnderWay, pieceHref, playableUnderWay } from '../piece';
  import { quietLast } from '../quiet';
  import { capital, countPieces, farOf, howPiece, howPortal } from '../say';
  import Sky from '../sky/Sky.svelte';
  import {
    beginWith,
    CARRY_SHOWN,
    EXPLORE,
    GATES_SHOWN,
    gatesOf,
    isPicked,
    NEW_SHOWN,
    pickedPieces,
    TOPICS_SHOWN,
  } from './foryou';

  interface Props {
    data: ForYouData;
    org: { id: string; slug: string; name: string };
    user: { name: string | null } | null;
  }

  const { data, org, user }: Props = $props();
  const uid = $props.id();
  const mineId = `${uid}-mine`;
  const theirsId = `${uid}-theirs`;

  /** A first name, as a person says it. */
  const name = $derived(user?.name?.trim().split(/\s+/)[0] ?? '');
  const now = $derived(new Date(data.now));
  const { remove, finish } = continueActions({
    done: m.drawn_removed,
    failed: m.drawn_remove_failed,
    undoFailed: m.drawn_remove_undo_failed,
  });

  // This device's progress, live: Carry on's menu writes it first.
  const progress = useLiveQuery((q) => q.from({ item: progressCollection }), undefined, {
    ssrData: [] as PlaybackProgress[],
  });
  const local = $derived((progress.data ?? []) as PlaybackProgress[]);
  // What they finished in another browser is only in the library.
  const library = useLiveQuery((q) => q.from({ item: libraryCollection }), undefined, {
    ssrData: [] as LibraryItem[],
  });
  const finished = $derived(
    new Set([
      ...local.filter((row) => row.completed || row.practiceCompletedAt).map((row) => row.contentId),
      ...((library.data ?? []) as LibraryItem[])
        .filter((row) => finishedAt(row))
        .map((row) => row.content.id),
    ])
  );
  onMount(() => {
    if (libraryNeverRead()) void loadLibraryFromServer();
  });
  /** How far they are in a portal's next practice, for its rings. */
  const atOf = (card: ForYouPortal) => {
    const row = local.find((r) => r.contentId === card.path?.next?.contentId);
    return row && !row.completed && row.durationSeconds > 0
      ? Math.min(0.99, row.positionSeconds / row.durationSeconds)
      : 0;
  };

  // ── What is read together ───────────────────────────────────────────
  // Every streamed read settles to `{ ok }`, so none of these rejects.
  const carryReads = $derived(Promise.all([data.yours.continue, data.yours.access]));
  const newReads = $derived(
    Promise.all([data.yours.newSince, data.yours.continue, data.yours.portals, data.yours.access])
  );
  const gateReads = $derived(Promise.all([data.yours.portals, data.yours.access]));

  const underWay = (read: ForYouRead<ForYouContinue>) =>
    read.ok ? continueShown(read.value.items, local) : [];

  // ── Nothing is on the page twice ────────────────────────────────────
  type Reads = readonly [
    ForYouRead<ForYouNewSince>,
    ForYouRead<ForYouContinue>,
    ForYouRead<ForYouPortal[]>,
    ForYouData['yours']['access'] extends Promise<infer A> ? A : never,
  ];
  const picked = $derived(pickedPieces(data.fromOrg.picks));
  const pool = $derived([...picked, ...data.fromOrg.newest]);

  function begin(cont: ForYouRead<ForYouContinue>, access: Reads[3]): ForYouPiece[] {
    return cont.ok && underWay(cont).length === 0 ? beginWith(data.fromOrg.newest, access, finished) : [];
  }
  /** What Carry on, or what they could begin with, already shows. */
  function above(cont: ForYouRead<ForYouContinue>, access: Reads[3]): Set<string> {
    return new Set([...underWay(cont), ...begin(cont, access)].map((item) => item.id));
  }
  function arrived([since, cont, , access]: Reads): ForYouPiece[] {
    return newSinceShown(since, above(cont, access)).slice(0, NEW_SHOWN);
  }
  function pickedShown(reads: Reads): ForYouPiece[] {
    const out = above(reads[1], reads[3]);
    for (const piece of arrived(reads)) out.add(piece.id);
    return picked.filter((piece) => !out.has(piece.id));
  }
  function also(reads: Reads): ForYouPiece[] {
    const out = above(reads[1], reads[3]);
    for (const piece of arrived(reads)) out.add(piece.id);
    for (const piece of picked) out.add(piece.id);
    return quietLast(libraryRow(data.fromOrg.newest, out));
  }

  // ── Addresses ───────────────────────────────────────────────────────
  const hrefOf = (piece: ForYouPiece) => pieceHref(page.url, piece, org.slug);
  const hrefUnderWay = (item: ContinueWatchingItem) =>
    buildContentUrl(page.url, { slug: item.slug, id: item.id, organizationSlug: item.organizationSlug });
  const insideOf = (card: ForYouPortal) =>
    buildJourneyUrl(page.url, { slug: card.slug, id: card.pageId }, { surface: 'dashboard' });
  const salesOf = (portal: { slug: string; pageId: string }) =>
    buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface: 'sales' });

  // Their portals never wait for what opens things: only one that is closed
  // needs it, to say how it is had, and that joins when it is in.
  let opens = $state.raw<ForYouRead<ForYouAccess>>({ ok: false });
  $effect(() => {
    let live = true;
    void data.yours.access.then((read) => {
      if (live) opens = read;
    });
    return () => {
      live = false;
    };
  });
  const closed = (card: ForYouPortal) => closedOf(card, opens, salesOf(card));

  /** Held while a payment on it is looked into: it says so and does not play. */
  const isHeld = (item: ContinueWatchingItem) =>
    getLibraryDisputeState({
      accessType: item.accessType,
      organizationSlug: item.organizationSlug,
      purchaseDisputedAt: item.purchaseDisputedAt,
    }).kind === 'disputed';

  function tallyWords(cards: readonly ForYouPortal[]): string {
    const { walking, notStarted, finished: done } = portalsTally(cards);
    return [
      walking && m.for_you_portals_in_progress({ count: String(walking) }),
      notStarted && m.for_you_portals_not_started({ count: String(notStarted) }),
      done && m.for_you_portals_finished({ count: String(done) }),
    ]
      .filter(Boolean)
      .join(', ');
  }
  const day = (piece: ForYouPiece) => {
    const words = piece.publishedAt ? sinceWords(piece.publishedAt, now) : '';
    return words ? capital(words) : '';
  };

  // ── The bar at the foot: the two halves, and how many are new ────────
  let newCount = $state(0);
  $effect(() => {
    let live = true;
    void newReads.then((reads) => {
      if (!live) return;
      newCount = arrived(reads).length > 0 && reads[0].ok ? reads[0].value.total : 0;
    });
    return () => {
      live = false;
    };
  });
  let half = $state<string | null>(null);
  claimBarTools(() => ({
    label: m.for_you_jumps_label(),
    jumps: [
      { target: mineId, label: m.for_you_half_yours() },
      { target: theirsId, label: m.for_you_half_org({ org: org.name }) },
    ],
    current: half ?? mineId,
    more: newCount > 0 ? { href: '/new', label: m.for_you_new_count({ count: String(newCount) }) } : null,
    searchLabel: null,
  }));
  $effect(() =>
    onScrollFrame(() => {
      const top = document.getElementById(theirsId)?.getBoundingClientRect().top;
      half = top !== undefined && top < window.innerHeight * 0.25 ? theirsId : mineId;
    }, { laidOut: true })
  );

  let deck = $state<PortalDeck>();
  let deckAt = $state(0);
  let allTopics = $state(false);

  // ── The org's half, in a line ───────────────────────────────────────
  // Empty because it has none, and never because it was not read.
  const unread = $derived(data.fromOrg.unread);
  const nothing = $derived(
    pool.length === 0 && data.fromOrg.portals.length === 0 && !unread.pieces && !unread.portals
  );
  /** A small library: everything in it is above already, and nothing is left for here. */
  let allAbove = $state(false);
  $effect(() => {
    let live = true;
    void Promise.all([newReads, data.fromOrg.topics]).then(([reads, topics]) => {
      if (!live) return;
      allAbove =
        pool.length > 0 &&
        !unread.pieces &&
        !unread.portals &&
        reads.every((read) => read.ok) &&
        pickedShown(reads).length + also(reads).length === 0 &&
        topics.ok &&
        liveTopics(topics.value).length < 2 &&
        data.fromOrg.portals.every((portal) => yoursIds(reads[2]).has(portal.pageId));
    });
    return () => {
      live = false;
    };
  });
  const theirsLine = $derived(
    nothing
      ? m.drawn_empty()
      : allAbove
        ? m.drawn_all_here({ pieces: countPieces(pool.length) })
        : m.for_you_half_org_line({ org: org.name })
  );
</script>

<svelte:head><title>{m.for_you_page_title({ org: org.name })}</title></svelte:head>

{#snippet more(piece: ForYouPiece, access: Reads[3], look?: string)}
  <CardMenu title={piece.title} class={look} of={() => choicesFor(piece, hrefOf(piece), org, access)} />
{/snippet}

{#snippet pickedRow()}
  {#if picked.length > 0}
    <Awaits value={newReads}>
      {#snippet waiting()}<Waiting shape="picked" count={picked.length} />{/snippet}
      {#snippet children(reads)}
        {@const shown = pickedShown(reads)}
        {@const tall = shown.length > 2}
        {#if shown.length > 0}
          {@const own = isPicked(shown)}
          <Row class="fy-picked" title={own ? m.drawn_picked({ org: org.name }) : m.for_you_picked_newest({ org: org.name })} level={3} cols={tall ? 3 : 2} items={shown} key={(piece) => piece.id}>
            {#snippet card(piece)}
              {@const href = hrefOf(piece)}
              {@const drawn = cardOf(piece)}
              <Card {...drawn} what={own && !piece.featured ? m.drawn_new_what({ what: drawn.what }) : drawn.what} {href} level={4} shape={tall ? 'tall' : 'wide'} sizes="(max-width: 43.75rem) 74vw, 34rem" finished={finished.has(piece.id)}>
                {#snippet menu()}{@render more(piece, reads[3])}{/snippet}
              </Card>
              <PickVerb {piece} {href} access={reads[3]} />
            {/snippet}
          </Row>
        {/if}
      {/snippet}
    </Awaits>
  {/if}
{/snippet}

<div class="dr-page dr-foryou">
  <Sky {name} {now} />

  <div class="dr-wrap fy" id={mineId}>
    <Awaits value={data.yours.standing}>
      {#snippet waiting()}<p class="fy-place" aria-hidden="true">&nbsp;</p>{/snippet}
      {#snippet children(read)}
        {#if read.ok}<PlaceLine standing={read.value} orgName={org.name} />{:else}<p class="fy-place">&nbsp;</p>{/if}
        <PayLine
          orgId={org.id}
          where="foryou"
          memberDue={read.ok && read.value.kind === 'member' && read.value.due ? { name: read.value.tierName } : null}
        />
      {/snippet}
    </Awaits>

    <Awaits value={carryReads}>
      {#snippet waiting()}<Waiting shape="carry" />{/snippet}
      {#snippet children([cont, access])}
        {@const items = underWay(cont)}
        {#if !cont.ok}
          <Failed say={m.drawn_carry_failed()} />
        {:else if items.length > 0}
          {@const count = continueCount(cont.value.total, cont.value.items.length, items.length)}
          {@const more = count - Math.min(items.length, CARRY_SHOWN)}
          <Row
            title={m.drawn_carry_on()}
            count={count > 1 ? m.for_you_continue_count({ count: String(count) }) : null}
            link={{ href: '/library', label: m.for_you_your_library() }}
            items={items.slice(0, CARRY_SHOWN)}
            key={(item) => item.id}
            after={more > 0 ? rest : undefined}
          >
            {#snippet card(item, i)}
              {@const href = hrefUnderWay(item)}
              {@const far = farOf(item.progress, item.duration || null)}
              {@const held = isHeld(item)}
              <Card
                id={item.id}
                title={item.title}
                {href}
                image={item.thumbnail}
                kind={item.contentType}
                what=""
                at={far.at}
                carry={{ left: held ? m.drawn_held() : far.left, plays: held ? null : playableUnderWay(item, href) }}
                eager={i < 4}
              >
                {#snippet menu()}
                  <CardMenu
                    title={item.title}
                    of={() => ({ ...choicesUnderWay(item, href, org, !held), onfinish: () => finish(item), onremove: () => remove(item) })}
                  />
                {/snippet}
              </Card>
            {/snippet}
          </Row>
          {#snippet rest()}
            <a class="fy-rest" href="/library"><b>{m.drawn_rest({ count: String(more) })}</b><span class="ink-under">{m.drawn_rest_in()}</span></a>
          {/snippet}
        {:else}
          {@const first = begin(cont, access)}
          {#if first.length > 0}
            <Row title={first.length > 1 ? m.drawn_begin() : m.drawn_begin_here()} cols={3} items={first} key={(piece) => piece.id}>
              {#snippet card(piece)}
                <Card {...cardOf(piece)} href={hrefOf(piece)} eager sizes="(max-width: 43.75rem) 74vw, 23rem">
                  {#snippet menu()}{@render more(piece, access)}{/snippet}
                </Card>
              {/snippet}
            </Row>
          {/if}
        {/if}
      {/snippet}
    </Awaits>

    <Awaits value={data.yours.portals}>
      {#snippet waiting()}<Waiting shape="band" />{/snippet}
      {#snippet children(read)}
        {#if !read.ok}
          <Failed say={m.for_you_portals_failed()} />
        {:else if read.value.length > 0}
          {@const cards = portalsInOrder(read.value)}
          {@const only = cards.length === 1 ? cards[0] : null}
          <section class="fy-portal" aria-labelledby="{uid}-p">
            {#snippet arrows()}
              <span class="row__b">
                <button type="button" aria-label={m.drawn_portal_before()} aria-disabled={deckAt === 0} onclick={() => void deck?.go(deckAt - 1)}><Icon name="left" /></button>
                <button type="button" aria-label={m.drawn_portal_after()} aria-disabled={deckAt >= cards.length - 1} onclick={() => void deck?.go(deckAt + 1)}><Icon name="right" /></button>
              </span>
            {/snippet}
            <Head
              id="{uid}-p"
              title={only ? m.for_you_portal_title() : m.for_you_portals_title()}
              count={only ? null : tallyWords(cards)}
              link={{ href: '/portals', label: only ? m.for_you_portals_all() : m.drawn_portals_all({ count: String(cards.length) }) }}
              arrows={only ? undefined : arrows}
            />
            <!-- An each of one, never an {#if}: its child would be drawn once more
                 with the next page's null before it goes (async mode). -->
            {#each only ? [only] : [] as card (card.pageId)}
              <PortalBand {card} href={insideOf(card)} at={atOf(card)} closed={closed(card)} alone />
            {:else}
              <PortalDeck {cards} hrefOf={insideOf} {atOf} closedOf={closed} bind:index={deckAt} bind:this={deck} />
            {/each}
          </section>
        {/if}
      {/snippet}
    </Awaits>

    <Awaits value={newReads}>
      {#snippet waiting()}<Waiting shape="new" count={NEW_SHOWN} />{/snippet}
      {#snippet children(reads)}
        {@const [since, , , access] = reads}
        {@const shown = arrived(reads)}
        {#if !since.ok}
          <Failed say={m.drawn_new_failed()} />
        {:else if shown.length > 0}
          <section class="row fy-new" aria-labelledby="{uid}-n">
            <Head
              id="{uid}-n"
              title={newSinceTitle(since.value, now)}
              count={String(since.value.total)}
              link={{ href: '/new', label: since.value.total > shown.length ? m.drawn_new_count({ count: String(since.value.total) }) : m.drawn_new_all() }}
            />
            <ul class="list">
              {#each shown as piece (piece.id)}
                {@const { what, ...drawn } = cardOf(piece)}
                {@const when = day(piece)}
                <ListItem
                  {...drawn}
                  href={hrefOf(piece)}
                  say={when ? m.drawn_new_day({ what, day: when }) : what}
                  how={howPiece(piece, access)}
                  sizes="(max-width: 43.75rem) 8rem, 11rem"
                >
                  {#snippet menu()}{@render more(piece, access, 'it__b')}{/snippet}
                </ListItem>
              {/each}
            </ul>
          </section>
        {/if}
      {/snippet}
    </Awaits>
  </div>

  <section class="dr-wrap fy fy--theirs" id={theirsId} aria-labelledby="{uid}-o">
    <div class="fy-from">
      <i class="ink-rule" aria-hidden="true"></i>
      <h2 id="{uid}-o">{m.for_you_half_org({ org: org.name })}</h2>
      <p>{theirsLine}</p>
    </div>

    {#if unread.pieces}<Failed say={m.drawn_pieces_failed()} />{/if}
    {#if !data.fromOrg.pickedAtFoot}{@render pickedRow()}{/if}

    <Awaits value={data.fromOrg.topics}>
      {#snippet waiting()}<Waiting shape="topics" count={TOPICS_SHOWN} />{/snippet}
      {#snippet children(read)}
        {@const topics = read.ok ? liveTopics(read.value) : []}
        {#if !read.ok}
          <Failed say={m.drawn_topics_failed()} />
        {:else if topics.length > 1}
          <section class="row fy-topics" aria-labelledby="{uid}-t">
            <Head
              id="{uid}-t"
              level={3}
              title={m.drawn_topics()}
              link={{ href: EXPLORE, label: m.drawn_topics_explore() }}
              more={topics.length > TOPICS_SHOWN
                ? {
                    label: allTopics ? m.drawn_topics_fewer() : m.drawn_topics_all({ count: String(topics.length) }),
                    open: allTopics,
                    list: `${uid}-tl`,
                    press: () => (allTopics = !allTopics),
                  }
                : null}
            />
            <ul id="{uid}-tl">
              {#each allTopics ? topics : topics.slice(0, TOPICS_SHOWN) as topic (topic.id)}
                <li>
                  <a class="fy-t" href="/topics/{topic.slug}" data-topic-way={topic.slug}>
                    <Photo class="fy-t__p" src={topic.coverImageUrl} kind="written" sizes="6rem" travels="picture:topic/{topic.slug}" />
                    <span>
                      <b data-travels="words:topic/{topic.slug}">{topic.name}</b>
                      {#if topic.contentCount !== undefined}<small>{countPieces(topic.contentCount)}</small>{/if}
                    </span>
                  </a>
                </li>
              {/each}
            </ul>
          </section>
        {/if}
      {/snippet}
    </Awaits>

    <Awaits value={newReads}>
      {#snippet waiting()}<Waiting />{/snippet}
      {#snippet children(reads)}
        {@const shown = also(reads)}
        {#if shown.length > 0}
          <Row title={m.drawn_also()} level={3} link={{ href: EXPLORE, label: m.drawn_topics_explore() }} items={shown} key={(piece) => piece.id}>
            {#snippet card(piece)}
              <Card {...cardOf(piece)} href={hrefOf(piece)} level={4} how={howPiece(piece, reads[3])} finished={finished.has(piece.id)}>
                {#snippet menu()}{@render more(piece, reads[3])}{/snippet}
              </Card>
            {/snippet}
          </Row>
        {/if}
      {/snippet}
    </Awaits>

    {#if data.fromOrg.pickedAtFoot}{@render pickedRow()}{/if}

    {#if unread.portals}
      <Failed say={m.drawn_gates_failed()} />
    {:else if data.fromOrg.portals.length > 0}
      <Awaits value={gateReads}>
        {#snippet waiting()}<Waiting shape="gates" count={2} />{/snippet}
        {#snippet children([mine, access])}
          {@const yours = yoursIds(mine)}
          {@const gates = gatesOf(data.fromOrg.portals, data.fromOrg.picks, yours, (portal) => howPortal(portal, access, yours).open)}
          {@const shown = gates.slice(0, GATES_SHOWN)}
          {#if shown.length > 0}
            <section class="row fy-gates" aria-labelledby="{uid}-g">
              <Head
                id="{uid}-g"
                level={3}
                title={yours.size > 0 ? m.drawn_gates_next() : m.drawn_gates()}
                lead={m.drawn_gates_say()}
                link={{ href: '/portals', label: gates.length > shown.length && !data.fromOrg.portalsAtCap ? m.drawn_portals_all({ count: String(data.fromOrg.portals.length) }) : m.for_you_portals_all() }}
              />
              <ul>
                {#each shown as portal, i (portal.pageId)}
                  {@const has = howPortal(portal, access, yours)}
                  {@const big = i === 0 && shown.length % 2 === 1}
                  <li class={big ? 'fy-gate--big' : undefined}>
                    <!-- Theirs not read: it may be one they are in, or one a payment holds
                         back. Nobody is asked to begin it, and no price is said. -->
                    <PortalGate {portal} href={salesOf(portal)} open={has.open && mine.ok} how={mine.ok ? has.words : null} {big} level={4} />
                  </li>
                {/each}
              </ul>
            </section>
          {/if}
        {/snippet}
      </Awaits>
    {/if}
  </section>
</div>
