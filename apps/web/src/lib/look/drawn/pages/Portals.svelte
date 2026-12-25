<!--
  @component Portals, in the drawn look. The same data, choices and rules as
  `$lib/components/portals/PortalsPage.svelte`; only the drawing is its own.

  Theirs first, as one group with its number and the sign for what is theirs:
  one as its dark band, more as the slider, the finished ones under it. Then
  the ones to go into, and each of those is a place of its own: its engraving
  large, its name, its own line, how it is had, and the way to its sales page.
  One line runs on down through all of them. With eight portals or more: a
  field, and who can open it.

  Three reads, and each answers for itself: the space's portals, theirs, and
  what opens each one. One that failed says so and never looks like none.
-->
<script module lang="ts">
  import sheet from '../styles/portals.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { page } from '$app/state';
  import { type PlaybackProgress, progressCollection, useLiveQuery } from '$lib/collections';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import { player } from '$lib/components/player/global-player.svelte';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import type { ForYouAccess, ForYouPortal, ForYouRead } from '$lib/for-you/types';
  import { wayBackOf } from '$lib/for-you/way-back';
  import type { JourneyCardView } from '$lib/page-builder';
  import type { PortalsPageData } from '$lib/portals/page';
  import { onScrollFrame } from '$lib/utils/on-scroll-frame';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import { closesUp } from '../filter/close-up.svelte';
  import type { Taken } from '../filter/filter.svelte';
  import LongList from '../filter/LongList.svelte';
  import TakeOff from '../filter/TakeOff.svelte';
  import { createTyped } from '../filter/typed.svelte';
  import Failed from '../parts/Failed.svelte';
  import Icon from '../parts/Icon.svelte';
  import PortalBand from '../parts/PortalBand.svelte';
  import PortalDeck from '../parts/PortalDeck.svelte';
  import PortalGate from '../parts/PortalGate.svelte';
  import Ask from '../portals/Ask.svelte';
  import {
    asked as askedFor,
    askedHref,
    askedOf,
    ENOUGH,
    isAsking,
    isClosed,
    type Mine,
    NOTHING_ASKED,
    nextAt,
    nextUp,
    places,
    theirs,
    toGoInto,
  } from '../portals/choose';
  import MineLine from '../portals/MineLine.svelte';
  import Through from '../portals/Through.svelte';
  import Waits from '../portals/Waits.svelte';
  import { howPortal } from '../say';

  const { data }: { data: PortalsPageData } = $props();
  const uid = $props.id();
  const mineId = `${uid}-mine`;
  const toId = `${uid}-to`;

  // ── What is read ────────────────────────────────────────────────────
  // Both settle to `{ ok }`, so neither rejects.
  let known = $state.raw<{ yours: ForYouRead<Mine[]>; access: ForYouRead<ForYouAccess> } | null>(null);
  $effect(() => {
    let gone = false;
    void Promise.all([data.yours, data.access]).then(([yours, access]) => {
      if (!gone) known = { yours, access };
    });
    return () => {
      gone = true;
    };
  });

  const all = $derived(data.portals.ok ? data.portals.value : []);
  const cards = $derived(known?.yours.ok ? known.yours.value : []);
  const ids = $derived(new Set(cards.map((card) => card.pageId)));
  const rest = $derived(known ? toGoInto(all, ids, known.access) : []);
  /** Until theirs is in, the space's own are all that is known. */
  const total = $derived(known ? cards.length + rest.length : all.length);
  const nothing = $derived(data.portals.ok && total === 0 && known?.yours.ok !== false);

  // This device's own progress: how far they are in the next practice.
  const progress = useLiveQuery((q) => q.from({ item: progressCollection }), undefined, {
    ssrData: [] as PlaybackProgress[],
  });
  const atOf = (card: ForYouPortal) => nextAt(card, (progress.data ?? []) as PlaybackProgress[]);

  // ── Addresses ───────────────────────────────────────────────────────
  const insideOf = (card: ForYouPortal) =>
    buildJourneyUrl(page.url, { slug: card.slug, id: card.pageId }, { surface: 'dashboard' });
  const salesOf = (portal: { slug: string; pageId: string }) =>
    buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface: 'sales' });
  /**
   * One that is closed to them now: its sales page, and how it is had, only
   * where nothing holds it back. Somebody whose payment is being looked into
   * has paid, and is asked for nothing.
   */
  const backOf = (card: ForYouPortal) => {
    const back = wayBackOf(card);
    if (!back) return null;
    const how = back.kind === 'offer' && known ? howPortal(card, known.access, new Set()).words : null;
    return { href: salesOf(card), how, held: back.kind === 'held' };
  };

  // ── From eight on: what is asked for ────────────────────────────────
  // What is typed shows at once; the address follows when they stop.
  const searchable = $derived(total >= ENOUGH);
  const typed = createTyped();
  const asked = $derived.by(() => {
    if (!searchable) return NOTHING_ASKED;
    const { who } = askedOf(page.url.searchParams);
    // What opens each one was not read: the choice stands aside, and is not said to be on.
    return { words: typed.words, who: known && !known.access.ok ? null : who };
  });
  const asking = $derived(isAsking(asked));

  const mineShown = $derived(known ? askedFor(cards, asked, known.access) : []);
  const restShown = $derived(known ? askedFor(rest, asked, known.access) : []);
  const counts = $derived.by(() => {
    const access = known?.access;
    if (!access?.ok) return null;
    const of = (who: typeof asked.who) => {
      const one = { words: asked.words, who };
      return askedFor(cards, one, access).length + askedFor(rest, one, access).length;
    };
    return { all: of(null), open: of('open'), keep: of('keep'), member: of('member') };
  });

  const WHO = { open: m.drawn_portals_who_open, keep: m.drawn_portals_who_keep, member: m.drawn_portals_who_member };
  const taken = $derived.by(() => {
    const on: Taken[] = [];
    if (asked.words.trim()) {
      on.push({
        key: 'q',
        label: m.drawn_portals_quoted({ words: asked.words.trim() }),
        href: askedHref({ ...asked, words: '' }),
      });
    }
    if (asked.who) on.push({ key: 'who', label: WHO[asked.who](), href: askedHref({ ...asked, who: null }) });
    return on;
  });
  let body = $state<HTMLElement>();
  const first = () => body?.querySelector<HTMLElement>('h3 a, h4 a, a.px');
  // A choice made is seen to change the list; words, as they are typed, are not.
  closesUp(
    () => body,
    () => `${asked.who ?? ''}|${asked.words.trim()}`,
    () => typed.busy
  );

  // ── What is on the page ─────────────────────────────────────────────
  const own = $derived(theirs(cards));
  const gates = $derived(asking ? { big: [], small: restShown } : places(rest));
  const mineTitle = $derived(cards.length > 1 ? m.for_you_portals_title() : m.for_you_portal_title());
  const toTitle = $derived(
    known && !known.yours.ok
      ? m.portals_page_all()
      : cards.length > 0
        ? m.drawn_portals_to_next()
        : m.drawn_portals_to()
  );
  /** Every portal there is, is theirs: said only when all of it was read. */
  const allTheirs = $derived(
    !asking && data.portals.ok && !data.atCap && cards.length > 0 && rest.length === 0 && !cards.some(isClosed)
  );
  let deck = $state<PortalDeck>();
  let deckAt = $state(0);

  // ── The bar at the foot ─────────────────────────────────────────────
  let half = $state<string | null>(null);
  $effect(() =>
    onScrollFrame(() => {
      const top = document.getElementById(toId)?.getBoundingClientRect().top;
      half = top !== undefined && top < window.innerHeight * 0.25 ? toId : mineId;
    })
  );
  const next = $derived(nextUp(cards, player.piece?.id ?? null));
  claimBarTools(() => ({
    label: m.portals_page_title(),
    jumps:
      mineShown.length > 0
        ? [
            { target: mineId, label: mineTitle, count: mineShown.length },
            ...(restShown.length > 0
              ? [{ target: toId, label: toTitle, count: data.atCap ? undefined : restShown.length }]
              : []),
          ]
        : [],
    current: half ?? mineId,
    go: next ? { label: m.portals_page_next({ title: next.title }), href: next.href } : null,
    searchLabel: m.frame_search_portals(),
  }));
</script>

{#snippet many(n: number)}{#if n > 1}{' '}<small>{n}</small>{/if}{/snippet}

{#snippet line(card: Mine)}
  <li data-id={card.pageId}>
    <MineLine {card} href={insideOf(card)} at={atOf(card)} back={backOf(card)} level={asking ? 3 : 4} />
  </li>
{/snippet}

{#snippet gate(portal: JourneyCardView, big: boolean, i: number, level: 3 | 4)}
  {#if known}
    {@const has = howPortal(portal, known.access, ids)}
    <!-- Theirs not read: it may be one they are in, so nobody is asked to begin it. -->
    <PortalGate
      {portal}
      href={salesOf(portal)}
      open={has.open && known.yours.ok}
      bought={known.yours.ok && known.access.ok && known.access.value.bought.includes(portal.courseId)}
      how={has.words}
      {big}
      side={i % 2 ? 'r' : 'l'}
      {level}
    />
  {/if}
{/snippet}

{#snippet small(portal: JourneyCardView, i: number)}
  <li data-id={portal.pageId}>{@render gate(portal, false, i, asking ? 3 : 4)}</li>
{/snippet}

<div class="dr-page dr-portals">
  <header class="dr-wrap dr-top pp-top" class:pp-top--none={nothing} class:pp-top--many={searchable && cards.length > 1}>
    <div>
      <h1>{m.portals_page_title()}</h1>
      {#if !nothing}<p>{m.drawn_portals_say()}</p>{/if}
    </div>
    <i class="pp-knot" aria-hidden="true"></i>
  </header>

  <div class="dr-wrap pp">
    {#if searchable}<Ask {asked} {counts} ontype={typed.type} onkeep={typed.keep} {first} />{/if}
    <p class="hid" aria-live="polite">
      {#if asking && known}
        {mineShown.length + restShown.length === 1
          ? m.portals_page_results_one()
          : m.portals_page_results({ count: String(mineShown.length + restShown.length) })}
      {/if}
    </p>

    <div class="pp-b" bind:this={body}>
    <Awaits value={known ?? PENDING}>
      {#snippet waiting()}<Waits count={all.length} />{/snippet}
      {#snippet children(read)}
        {#if nothing}
          <div class="pp-none">
            <h2>{m.drawn_portals_none()}</h2>
            <p>{m.drawn_portals_none_say()}</p>
            <a class="dr-btn" href="/explore">{m.drawn_portals_none_see()}</a>
          </div>
        {:else}
          <TakeOff {taken} clear="/portals" after={() => document.querySelector<HTMLElement>('.pp-f a, .pp-f input')} />

          {#if !read.yours.ok}
            <Failed say={m.for_you_portals_failed()} />
          {:else if mineShown.length > 0}
            <section class="pp-mine" id={mineId} aria-labelledby="{uid}-y">
              <div class="pp-h">
                <h2 id="{uid}-y"><Icon name="yours" />{mineTitle}{@render many(mineShown.length)}</h2>
                {#if !asking && own.deck.length > 1}
                  <span class="row__b">
                    <button type="button" aria-label={m.drawn_portal_before()} aria-disabled={deckAt === 0} onclick={() => void deck?.go(deckAt - 1)}><Icon name="left" /></button>
                    <button type="button" aria-label={m.drawn_portal_after()} aria-disabled={deckAt >= own.deck.length - 1} onclick={() => void deck?.go(deckAt + 1)}><Icon name="right" /></button>
                  </span>
                {/if}
              </div>
              {#if asking}
                <LongList items={mineShown} key={(card) => card.pageId} {line} name="mine" class="pp-l" first={6} step={12} />
              {:else}
                <!-- An each of one, never an {#if}: its child would be drawn once
                     more with the next page's null before it goes (async mode). -->
                {#each own.deck.length === 1 ? own.deck : [] as card (card.pageId)}
                  <PortalBand {card} href={insideOf(card)} at={atOf(card)} back={backOf(card)} alone eager />
                {:else}
                  <PortalDeck cards={own.deck} hrefOf={insideOf} {atOf} {backOf} bind:index={deckAt} bind:this={deck} />
                {/each}
                {#if own.finished.length > 0}
                  <h3 class="pp-and">{m.for_you_portal_finished()}</h3>
                  <LongList items={own.finished} key={(card) => card.pageId} {line} name="finished" class="pp-l" first={4} step={12} />
                {/if}
              {/if}
            </section>
          {/if}

          {#if !data.portals.ok}
            <Failed say={m.drawn_gates_failed()} />
          {:else if restShown.length > 0}
            {#if mineShown.length > 0}<div class="pp-rule"><i class="ink-rule" aria-hidden="true"></i></div>{/if}
            <section class="pp-z" id={toId} aria-labelledby="{uid}-z">
              <h2 id="{uid}-z">{toTitle}{@render many(data.atCap ? 0 : restShown.length)}</h2>
              {#if !read.access.ok}<Failed say={m.drawn_portals_access_failed()} />{/if}
              {#if gates.big.length > 0}
                <ul class="pp-g">
                  {#each gates.big as portal, i (portal.pageId)}<li data-id={portal.pageId}>{@render gate(portal, true, i, 3)}</li>{/each}
                </ul>
                {#if gates.big.length > 1}<Through count={gates.big.length} />{/if}
              {/if}
              {#if gates.small.length > 0}
                {#if gates.big.length > 0}<h3 class="pp-and">{m.drawn_portals_and()}</h3>{/if}
                <LongList items={gates.small} key={(portal) => portal.pageId} line={small} name="small" class="pp-g2" first={6} step={6} />
              {/if}
            </section>
          {/if}

          {#if asking && data.portals.ok && read.yours.ok && mineShown.length + restShown.length === 0}
            <div class="ink-empty">
              <p class="ink-empty__t">{m.drawn_portals_nothing()}</p>
              <p>{m.drawn_portals_nothing_try()} <a href="/portals" data-sveltekit-noscroll>{m.drawn_portals_nothing_all()}</a>.</p>
            </div>
          {:else if allTheirs}
            <p class="pp-all">{all.length === 1 ? m.drawn_portals_all_yours_one() : m.drawn_portals_all_yours()}</p>
          {/if}
        {/if}
      {/snippet}
    </Awaits>
    </div>
  </div>
</div>
