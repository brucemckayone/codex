<!--
  @component TopicPage

  A topic's own page, for someone inside (Org Home epic 6, Codex-4mxee.6.2;
  prototype H, kit/topic.js, rounds T1 and T2, decided 2026-11-29). Top to
  bottom, as `$lib/topics/page` orders it, each part leaving out what a part
  above it shows:
    its top       the cover and its words over the wash, and ONE next thing;
    Go deeper     its portals, the featured one big, the others under it;
    Picked        the org's featured pieces in it;
    New in it     the newest not shown above (a topic of more than eight);
    Who makes it  a tap narrows Everything to their work, in place;
    Everything    every piece in it, by kind, with Browse's filters;
    Other topics  the other topics as tall picture plates, to move across.

  On a desktop the action bar holds its jumps (the topic, Portals, Makers,
  Everything), the part you are in marked, and "Search <topic>".

  A failed read of its pieces keeps the page's top and says so in
  Everything's place; it never reads as an empty topic.

  Go deeper's portals STREAM on a first page (the owner, 2026-12-17: a
  topic's frame data stays at 24 kB): until they land, its box is drawn from
  their count, the section's own frame with bars in its words, and the facts
  and the jumps count them already. On a move the copy holds them.
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { tick } from 'svelte';
  import Carousel from '$lib/components/carousel/Carousel.svelte';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import LockIcon from '$lib/components/ui/Icon/LockIcon.svelte';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import type { PieceType } from '$lib/kinds/filters';
  import { portalCardWords } from '$lib/for-you/takes';
  import {
    MAKER_CAP,
    type Maker,
    mixOf,
    partsOf,
    type TopicPageData,
    type TopicPart,
    type TopicPortal,
  } from '$lib/topics/page';
  import { applyFilterPatch } from '$lib/utils/filter-url';
  import { formatPrice } from '$lib/utils/format';
  import { cappedSizes, getThumbnailUrl } from '$lib/utils/image';
  import { buildCreatorsUrl, buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import PieceCard from '../kinds/PieceCard.svelte';
  import TopicEverything from './TopicEverything.svelte';
  import TopicMast from './TopicMast.svelte';
  import TopicPlates from './TopicPlates.svelte';

  interface Props {
    data: TopicPageData;
    orgName: string;
    orgSlug: string;
  }

  const { data, orgName, orgSlug }: Props = $props();

  const pieces = $derived(data.read.ok ? data.read.pieces : []);

  // Held, or on their way (a first page streams them): Go deeper's portals,
  // and this person's own rows. Each is null until it lands; one that never
  // comes (a late failure) stays null, so its box stays.
  function onItsWay<T>(value: T | Promise<T | undefined>): value is Promise<T | undefined> {
    return typeof value === 'object' && value !== null && 'then' in value;
  }
  /** The value held, else the one landed, else null while it is on its way. */
  function landing<T>(read: () => T | Promise<T | undefined>) {
    let landed = $state<T | null>(null);
    $effect(() => {
      const value = read();
      landed = null;
      if (!onItsWay(value)) return;
      let gone = false;
      void value.then((came) => {
        if (!gone && came !== undefined) landed = came;
      });
      return () => {
        gone = true;
      };
    });
    return () => {
      const value = read();
      return onItsWay(value) ? landed : value;
    };
  }
  const portalsNow = landing(() => data.portals);
  const yoursNow = landing(() => data.yours);
  const underWayNow = landing(() => data.underWay);
  const portals = $derived(portalsNow());
  const yours = $derived(yoursNow());
  /** Go deeper on its way: its box, the facts and the jumps come from its count. */
  const portalsWait = $derived((portals === null || yours === null) && data.portalCount > 0);

  const parts = $derived(
    partsOf({
      topic: data.topic,
      pieces,
      portals: portals ?? [],
      people: data.people,
      topics: data.topics,
      access: data.access,
      underWay: underWayNow() ?? undefined,
      underWayIds: data.underWayIds,
      yours: yours ?? undefined,
    })
  );
  const portalCount = $derived(
    portalsWait ? data.portalCount : (parts.portals.lead ? 1 : 0) + parts.portals.rest.length
  );
  /** The parts in order; Go deeper in its place while it is on its way. */
  const order = $derived<TopicPart[]>(
    portalsWait ? ['top', 'portals', ...parts.order.filter((part) => part !== 'top' && part !== 'portals')] : parts.order
  );

  const COUNT: Record<PieceType, (n: number) => string> = {
    video: (n) => (n === 1 ? m.kind_count_video_one() : m.kind_count_video_other({ count: String(n) })),
    audio: (n) => (n === 1 ? m.kind_count_audio_one() : m.kind_count_audio_other({ count: String(n) })),
    written: (n) =>
      n === 1 ? m.kind_count_written_one() : m.kind_count_written_other({ count: String(n) }),
  };
  const pieceWord = (n: number) =>
    n === 1 ? m.for_you_topic_count_one() : m.for_you_topic_count_other({ count: String(n) });

  /** "9 pieces (5 videos, 4 articles) and 2 portals". */
  const facts = $derived.by(() => {
    if (!data.read.ok) return null;
    if (pieces.length === 0) return m.topic_nothing_yet();
    const mix = mixOf(pieces);
    const words = (['video', 'audio', 'written'] as const)
      .filter((kind) => mix[kind] > 0)
      .map((kind) => COUNT[kind](mix[kind]))
      .join(', ');
    const what = m.topic_facts_mix({ pieces: pieceWord(pieces.length), mix: words });
    if (portalCount === 0) return what;
    return m.topic_facts_portals({
      what,
      portals:
        portalCount === 1
          ? m.topic_portals_one()
          : m.topic_portals_other({ count: String(portalCount) }),
    });
  });

  // ── The parts' ids, and the action bar's jumps ──────────────────────
  const partId = (part: TopicPart) => `topic-part-${part}`;
  const JUMPS: Partial<Record<TopicPart, () => string>> = {
    portals: m.topic_jump_portals,
    makers: m.topic_jump_makers,
  };
  let current = $state<string | null>(null);
  claimBarTools(() => ({
    label: m.topic_jumps_label(),
    jumps: order.flatMap((part) => {
      if (part === 'top') return [{ target: partId('top'), label: data.topic.name }];
      if (part === 'all') {
        return [{ target: partId('all'), label: m.topic_jump_all({ count: String(pieces.length) }) }];
      }
      // Makers only when there is more than one to choose between.
      if (part === 'makers' && parts.makers.length < 2) return [];
      const word = JUMPS[part];
      return word ? [{ target: partId(part), label: word() }] : [];
    }),
    current,
    searchLabel: m.topic_search({ topic: data.topic.name }),
  }));

  // The part you are in: the last whose top has come up past where a jump
  // puts it. A handful of rectangles, on scroll.
  $effect(() => {
    const ids = order.map(partId);
    let frame = 0;
    const spy = () => {
      frame = 0;
      let at = ids[0] ?? null;
      for (const target of ids.slice(1)) {
        const el = document.getElementById(target);
        if (el && el.getBoundingClientRect().top < window.innerHeight * 0.25) at = target;
      }
      current = at;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(spy);
    };
    spy();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  });

  // ── Who makes it ────────────────────────────────────────────────────
  let allMakers = $state(false);
  const by = $derived(page.url.searchParams.get('by'));
  const instant = () =>
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** A maker's tap narrows Everything to their work, in place, and goes there. */
  async function pickMaker(maker: Maker) {
    const next = applyFilterPatch(new URL(page.url), { by: by === maker.id ? null : maker.id });
    await goto(next, { replaceState: true, noScroll: true, keepFocus: true });
    await tick();
    const all = document.getElementById(partId('all'));
    all?.scrollIntoView({ block: 'start', behavior: instant() ? 'auto' : 'smooth' });
    (all?.querySelector<HTMLElement>('[data-by-chip]') ?? all?.querySelector<HTMLElement>('h2'))?.focus({
      preventScroll: true,
    });
  }

  const initialOf = (name: string) => (Array.from(name.trim())[0] ?? '').toUpperCase();
  const makerCount = (n: number) =>
    n === 1 ? m.topic_maker_here_one() : m.topic_maker_here_other({ count: String(n) });
  const stagesWord = (n: number) =>
    n === 1 ? m.topic_stages_one() : m.topic_stages_other({ count: String(n) });
  const practicesWord = (n: number) =>
    n === 1 ? m.topic_practices_one() : m.topic_practices_other({ count: String(n) });
  const portalHref = (portal: { slug: string; pageId: string }) =>
    buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface: 'sales' });
  /** Inside the portal you are in: where Carry on goes. */
  const insideHref = (portal: { slug: string; pageId: string }) =>
    buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface: 'dashboard' });

  /** The pages of the portals you are in. */
  const yourPages = $derived(
    new Set(yours?.ok ? yours.value.map((card) => card.pageId) : [])
  );
  /**
   * A portal's words for this person, by the pieces' rules (Codex-4mxee.6):
   * never the price of what was bought or what the plan includes. With the
   * access unread, nothing: the page never guesses.
   */
  const portalWords = (portal: TopicPortal) =>
    data.access.ok ? portalCardWords(portal, data.access.value, yourPages) : null;
  /** A rail shares the width four ways (62% of a phone): prototype H's `--n: 4`. */
  const CARD = 'var(--tpg-four)';
  const rowSizes = cappedSizes(62, '18rem');
</script>

{#snippet face(maker: Maker, big: boolean)}
  <span class="tpg-face" data-big={big ? '' : undefined} aria-hidden="true">
    {#if maker.avatarUrl}
      <img src={getThumbnailUrl(maker.avatarUrl, 'sm')} alt="" loading="lazy" decoding="async" />
    {:else}
      {initialOf(maker.name)}
    {/if}
  </span>
{/snippet}

<article class="tpg" data-topic-page={data.topic.slug}>
  <TopicMast
    topic={data.topic}
    {orgName}
    {orgSlug}
    {facts}
    next={parts.next}
    id={partId('top')}
  />

  <div class="tpg-col">
    <Awaits value={portalsWait ? PENDING : parts.portals.lead}>
    {#snippet children(lead)}
    {#if lead}
      <section class="tpg-part" id={partId('portals')} data-part="portals" aria-labelledby="{partId('portals')}-h">
        <h2 class="tpg-h" id="{partId('portals')}-h">{m.topic_go_deeper()}</h2>
        <div class="tpg-portals" data-more={parts.portals.rest.length ? '' : undefined}>
          <!-- The portal paired with it, wide (prototype H, kit/topic.js
               `portalsHtml`): its cover beside its words, and its way in. -->
          <div class="tpg-lead">
            <a class="tpg-lead__pic" href={portalHref(lead)} tabindex="-1" aria-hidden="true">
              {#if lead.coverImageUrl}
                <img
                  src={getThumbnailUrl(lead.coverImageUrl, 'lg')}
                  srcset="{getThumbnailUrl(lead.coverImageUrl, 'md')} 640w, {getThumbnailUrl(lead.coverImageUrl, 'lg')} 1280w"
                  sizes="(min-width: 48rem) 40rem, 100vw"
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              {:else}
                <span class="tpg-lead__mark">{initialOf(lead.title)}</span>
              {/if}
            </a>
            <div class="tpg-lead__words">
              <p class="tpg-lead__kicker">{m.topic_portal_for()}</p>
              <h3 class="tpg-lead__name">{lead.title}</h3>
              {#if lead.tagline}<p class="tpg-lead__desc">{lead.tagline}</p>{/if}
              <p class="tpg-lead__meta">
                {m.topic_portal_meta({ stages: stagesWord(lead.stageCount), practices: practicesWord(lead.practiceCount) })}
              </p>
              {#if parts.yourLead}
                <p class="tpg-lead__line tpg-lead__in">
                  {m.topic_you_are_in({
                    done: String(parts.yourLead.completedPractices),
                    total: String(parts.yourLead.totalPractices),
                  })}
                </p>
              {:else}
                {@const words = portalWords(lead)}
                {#if words}
                  <p class="tpg-lead__line">
                    {#if words.priceCents != null}<LockIcon size={12} />{formatPrice(words.priceCents)}{:else}{words.membershipLabel ?? words.accessLabel ?? ''}{/if}
                  </p>
                {/if}
              {/if}
              <p class="tpg-lead__acts">
                {#if parts.yourLead}
                  <a class="tpg-lead__go" href={insideHref(lead)}>{m.topic_carry_on()}</a>
                  <a class="tpg-lead__look" href={portalHref(lead)}>{m.card_cta_view_portal()}</a>
                {:else}
                  <a class="tpg-lead__go" href={portalHref(lead)}>{m.card_cta_view_portal()}</a>
                {/if}
              </p>
            </div>
          </div>
          {#if parts.portals.rest.length > 0}
            <div class="tpg-rest">
              <p class="tpg-rest__also">
                {parts.portals.rest.length === 1
                  ? m.topic_more_portals_one()
                  : m.topic_more_portals_other({ count: String(parts.portals.rest.length) })}
              </p>
              <ul class="tpg-rows">
                {#each parts.portals.rest as portal (portal.pageId)}
                  {@const words = portalWords(portal)}
                  <li>
                    <a class="tpg-row" href={portalHref(portal)}>
                      {#if portal.coverImageUrl}
                        <img src={getThumbnailUrl(portal.coverImageUrl, 'sm')} alt="" loading="lazy" decoding="async" />
                      {:else}
                        <span class="tpg-row__blank" aria-hidden="true">{initialOf(portal.title)}</span>
                      {/if}
                      <span class="tpg-row__words">
                        <b>{portal.title}</b>
                        <span>{m.topic_portal_meta({ stages: stagesWord(portal.stageCount), practices: practicesWord(portal.practiceCount) })}</span>
                        {#if yourPages.has(portal.pageId)}
                          <span class="tpg-row__state">{m.for_you_portal_title()}</span>
                        {:else if words}
                          <span class="tpg-row__state">
                            {#if words.priceCents != null}<LockIcon size={12} />{formatPrice(words.priceCents)}{:else}{words.membershipLabel ?? words.accessLabel ?? ''}{/if}
                          </span>
                        {/if}
                      </span>
                    </a>
                  </li>
                {/each}
              </ul>
            </div>
          {/if}
        </div>
      </section>
    {/if}
    {/snippet}
    {#snippet waiting()}
      <!-- Go deeper on its way: the section's own frame, its words as bars,
           so the page keeps its shape as the portals land. -->
      <section
        class="tpg-part"
        id={partId('portals')}
        data-part="portals"
        aria-labelledby="{partId('portals')}-h"
        aria-busy="true"
      >
        <h2 class="tpg-h" id="{partId('portals')}-h">{m.topic_go_deeper()}</h2>
        <div class="tpg-portals" data-more={data.portalCount > 1 ? '' : undefined} aria-hidden="true">
          <div class="tpg-lead">
            <Skeleton class="tpg-lead__pic" width={null} height={null} />
            <div class="tpg-lead__words">
              <p class="tpg-lead__kicker">{m.topic_portal_for()}</p>
              <div class="tpg-lead__name"><Skeleton width="60%" height="1lh" /></div>
              <div class="tpg-lead__desc tpg-lead__bars">
                <Skeleton width="100%" height="calc(var(--_lines) * 1lh)" />
              </div>
              <div class="tpg-lead__meta"><Skeleton width="45%" height="1lh" /></div>
              <div class="tpg-lead__line"><Skeleton width="30%" height="1lh" /></div>
              <div class="tpg-lead__acts"><Skeleton width="var(--space-32)" height="var(--space-10)" /></div>
            </div>
          </div>
          {#if data.portalCount > 1}
            <div class="tpg-rest">
              <p class="tpg-rest__also">
                {data.portalCount === 2
                  ? m.topic_more_portals_one()
                  : m.topic_more_portals_other({ count: String(data.portalCount - 1) })}
              </p>
              <ul class="tpg-rows">
                {#each { length: data.portalCount - 1 }, i (i)}
                  <li>
                    <div class="tpg-row">
                      <Skeleton class="tpg-row__blank" width={null} height={null} order={i} />
                      <div class="tpg-row__words">
                        <div class="tpg-row__bar-name"><Skeleton width="10rem" height="1lh" /></div>
                        <div class="tpg-row__bar-small"><Skeleton width="8rem" height="1lh" /></div>
                        <div class="tpg-row__bar-small"><Skeleton width="5rem" height="1lh" /></div>
                      </div>
                    </div>
                  </li>
                {/each}
              </ul>
            </div>
          {/if}
        </div>
      </section>
    {/snippet}
    </Awaits>

    {#if parts.picked.length > 0}
      <section class="tpg-part" id={partId('picked')} data-part="picked" aria-labelledby="{partId('picked')}-h">
        {#snippet pickedHeading()}
          <h2 class="tpg-h" id="{partId('picked')}-h">{m.topic_picked({ org: orgName })}</h2>
        {/snippet}
        {#if parts.picked.length <= 3}
          {@render pickedHeading()}
        {/if}
        {#if parts.picked.length === 1}
          <!-- One pick alone is the featured card, the page's width: a wide
               picture, not a tall one (prototype H, kit/topic.css `.tt-one`). -->
          <div class="tpg-one">
            {#each parts.picked as piece (piece.id)}
              <PieceCard {piece} access={data.access} {orgSlug} sizes={cappedSizes(90, '72rem')} featured />
            {/each}
          </div>
        {:else if parts.picked.length <= 3}
          <ul class="tpg-fit" style:--n={parts.picked.length}>
            {#each parts.picked as piece (piece.id)}
              <li>
                <PieceCard {piece} access={data.access} {orgSlug} sizes={cappedSizes(90, '36rem')} shape="16:9" />
              </li>
            {/each}
          </ul>
        {:else}
          <!-- A sliding row: its arrows sit in its head, never over a card. -->
          <Carousel items={parts.picked} itemMinWidth={CARD} gap="var(--space-4)" showArrows ariaLabel={m.topic_picked({ org: orgName })}>
            {#snippet head(arrows)}
              <header class="tpg-head">
                {@render pickedHeading()}
                {@render arrows?.()}
              </header>
            {/snippet}
            {#snippet renderItem(piece)}
              <PieceCard {piece} access={data.access} {orgSlug} sizes={rowSizes} shape="16:9" />
            {/snippet}
          </Carousel>
        {/if}
      </section>
    {/if}

    {#if parts.fresh.length > 0}
      <section class="tpg-part" id={partId('new')} data-part="new" aria-labelledby="{partId('new')}-h">
        <h2 class="tpg-h" id="{partId('new')}-h">{m.topic_new_in({ topic: data.topic.name })}</h2>
        <Carousel items={parts.fresh} itemMinWidth={CARD} gap="var(--space-4)" showArrows={false} ariaLabel={m.topic_new_in({ topic: data.topic.name })}>
          {#snippet renderItem(piece)}
            <PieceCard {piece} access={data.access} {orgSlug} sizes={rowSizes} shape="16:9" />
          {/snippet}
        </Carousel>
      </section>
    {/if}

    {#if parts.makers.length > 0}
      <section class="tpg-part" id={partId('makers')} data-part="makers" aria-labelledby="{partId('makers')}-h">
        <h2 class="tpg-h" id="{partId('makers')}-h">{m.topic_makers()}</h2>
        {#if parts.makers.length === 1}
          {#each parts.makers as maker (maker.id)}
          <div class="tpg-solo">
            {@render face(maker, true)}
            <div class="tpg-solo__words">
              <p class="tpg-solo__name">{maker.name}</p>
              <p class="tpg-solo__n">
                {maker.count === 1 ? m.topic_solo_one() : m.topic_solo_other({ count: String(maker.count) })}
              </p>
              {#if maker.username}
                <a class="tpg-more" href={buildCreatorsUrl(page.url, `/${maker.username}`)}>{m.topic_their_page()}</a>
              {/if}
            </div>
          </div>
          {/each}
        {:else}
          <p class="tpg-line">
            {m.topic_makers_line({ people: m.topic_people_other({ count: String(parts.makers.length) }) })}
          </p>
          <ul class="tpg-makers" id="{partId('makers')}-list">
            {#each parts.makers as maker, i (maker.id)}
              <li hidden={!allMakers && i >= MAKER_CAP}>
                <button type="button" class="tpg-maker" aria-pressed={by === maker.id} onclick={() => pickMaker(maker)}>
                  {@render face(maker, false)}
                  <span class="tpg-maker__words">
                    <b>{maker.name}</b>
                    <span>{makerCount(maker.count)}</span>
                  </span>
                </button>
              </li>
            {/each}
          </ul>
          {#if parts.makers.length > MAKER_CAP}
            <button
              type="button"
              class="tpg-more"
              aria-expanded={allMakers}
              aria-controls="{partId('makers')}-list"
              onclick={() => (allMakers = !allMakers)}
            >
              {allMakers ? m.topic_fewer_makers() : m.topic_all_makers({ count: String(parts.makers.length) })}
            </button>
          {/if}
        {/if}
      </section>
    {/if}

    {#if data.read.ok}
      <TopicEverything
        topicName={data.topic.name}
        {pieces}
        makers={parts.makers}
        access={data.access}
        {orgSlug}
        id={partId('all')}
      />
    {:else}
      <section class="tpg-part" id={partId('all')} data-part="all">
        <h2 class="tpg-h">{m.topic_everything({ topic: data.topic.name })}</h2>
        <p class="tpg-failed" role="status">{m.kind_failed()}</p>
      </section>
    {/if}

    {#if parts.others.length > 0}
      <TopicPlates topics={parts.others} title={m.topic_others()} id={partId('others')} />
    {/if}
  </div>
</article>

<style>
  .tpg {
    --tpg-four: 62%;

    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-inline-size: 0;
    padding-block-end: var(--space-16);
  }

  /* The frame's page column, as For you draws it. */
  .tpg-col {
    /* The gutter, which Everything's sideways row bleeds into. */
    --te-gutter: var(--space-8);

    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-8);
    inline-size: 100%;
    max-inline-size: var(--container-max);
    min-inline-size: 0;
    margin-inline: auto;
    padding-inline: var(--te-gutter);
  }

  @media (--below-md) {
    .tpg-col {
      --te-gutter: var(--space-4);
    }
  }

  @media (--breakpoint-md) {
    .tpg {
      --tpg-four: calc((100% - 3 * var(--space-4)) / 4);
    }
  }

  .tpg-part {
    /* A row whose head moved inside it keeps the part's spacing. */
    --carousel-head-gap: var(--space-3);

    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-3);
    min-inline-size: 0;
    scroll-margin-block-start: var(--space-8);
  }

  .tpg-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .tpg-h {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
    letter-spacing: var(--tracking-tight);
    line-height: var(--leading-snug);
    overflow-wrap: anywhere;
  }

  .tpg-line {
    margin: 0;
    color: var(--color-text-secondary);
  }

  /* Go deeper (prototype H, kit/topic.css `.tt-portals`): the portal paired
     with it wide, its cover beside its words on the page's surface; the
     others in it as small rows under it. */
  .tpg-portals {
    --_deep: oklch(from var(--color-brand-primary) 0.24 calc(c * 0.6) h);
    display: grid;
    gap: var(--space-4);
  }

  .tpg-lead {
    display: grid;
    overflow: clip;
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
  }

  .tpg-lead__pic,
  .tpg-lead > :global(.tpg-lead__pic) {
    position: relative;
    display: block;
    aspect-ratio: 16 / 9;
  }

  .tpg-lead__pic {
    background: var(--_deep);
  }

  .tpg-lead__pic img {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .tpg-lead__mark {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font-family: var(--font-heading);
    font-size: var(--text-5xl);
    color: color-mix(in oklab, var(--color-surface) 40%, transparent);
  }

  .tpg-lead__words {
    display: grid;
    align-content: center;
    gap: var(--space-2);
    padding: var(--space-5);
  }

  .tpg-lead__words > * {
    margin: 0;
  }

  .tpg-lead__kicker,
  .tpg-lead__meta {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .tpg-lead__name {
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    line-height: var(--leading-tight);
    text-wrap: balance;
  }

  .tpg-lead__desc {
    text-wrap: pretty;
  }

  .tpg-lead__line {
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
  }

  .tpg-lead__acts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-block-start: var(--space-2) !important;
  }

  /* You are in it: H's quiet second button beside Carry on. */
  .tpg-lead__look {
    display: inline-flex;
    align-items: center;
    min-block-size: var(--space-10);
    padding-inline: var(--space-4);
    border-radius: var(--radius-md);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    color: var(--color-text);
    text-decoration: none;
  }

  .tpg-lead__look:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .tpg-lead__in {
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  .tpg-lead__go {
    display: inline-flex;
    align-items: center;
    min-block-size: var(--space-10);
    padding-inline: var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-interactive);
    color: var(--color-text-on-brand);
    font-weight: var(--font-semibold);
    text-decoration: none;
  }

  @media (--breakpoint-md) {
    .tpg-lead {
      grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
    }

    .tpg-lead__pic,
    .tpg-lead > :global(.tpg-lead__pic) {
      aspect-ratio: auto;
      min-block-size: 18rem;
    }

    .tpg-lead__words {
      padding: var(--space-8);
    }

    .tpg-lead__name {
      font-size: var(--text-3xl);
    }
  }

  .tpg-rest {
    display: grid;
    gap: var(--space-2);
  }

  .tpg-rest__also {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text-secondary);
  }

  .tpg-rows {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tpg-row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: inherit;
    text-decoration: none;
  }

  .tpg-row:hover {
    border-color: var(--color-border-strong);
  }

  /* A waiting row's picture is a shape (Awaits): its box, the shape's colour. */
  .tpg-row > :global(.tpg-row__blank) {
    flex: none;
    inline-size: var(--space-20);
    aspect-ratio: 4 / 3;
    border-radius: var(--radius-sm);
  }

  .tpg-row img,
  .tpg-row__blank {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--space-20);
    aspect-ratio: 4 / 3;
    border-radius: var(--radius-sm);
    object-fit: cover;
    background: var(--_deep);
    color: color-mix(in oklab, var(--color-surface) 40%, transparent);
    font-family: var(--font-heading);
  }

  .tpg-row__words {
    display: grid;
    gap: var(--space-0-5);
    min-inline-size: 0;
  }

  .tpg-row__words b {
    font-family: var(--font-heading);
    font-weight: var(--heading-weight, var(--font-semibold));
    line-height: var(--leading-snug);
  }

  .tpg-row__words span {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  /* What it takes: a price behind its lock, or that it is included. */
  /* Go deeper on its way: each bar one line of the words it stands for. A
     portal's line wraps to three lines on a phone, two on a wider page (the
     show org's six, measured 2026-12-17). */
  .tpg-lead__bars {
    --_lines: 3;
  }

  @media (--breakpoint-md) {
    .tpg-lead__bars {
      --_lines: 2;
    }
  }

  /* Go deeper on its way: each bar one line of the words it stands for. */
  .tpg-row__bar-name {
    line-height: var(--leading-snug);
  }

  .tpg-row__bar-small {
    font-size: var(--text-sm);
  }

  .tpg-row__words .tpg-row__state {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    color: var(--color-text);
  }

  /* One pick: the featured card, a wide picture (5:2 from 768). */
  .tpg-one :global(.sc[data-layout='featured']) {
    --card-cover-ratio: 16 / 9;
  }

  @media (--breakpoint-md) {
    .tpg-one :global(.sc[data-layout='featured']) {
      --card-cover-ratio: 5 / 2;
    }
  }

  /* Picked: a few share the row, however many there are. */
  .tpg-fit {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  @media (--below-md) {
    .tpg-fit {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* Who makes it. */
  .tpg-makers {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(calc(var(--space-48) + var(--space-8)), 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tpg-maker {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    inline-size: 100%;
    min-block-size: var(--space-16);
    padding: var(--space-2) var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .tpg-maker[aria-pressed='true'] {
    border-color: var(--color-interactive);
    background: var(--color-interactive-subtle);
  }

  .tpg-maker__words {
    display: grid;
    min-inline-size: 0;
  }

  .tpg-maker__words b {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tpg-maker__words span {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .tpg-face {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--space-11);
    block-size: var(--space-11);
    overflow: clip;
    border-radius: var(--radius-full);
    background: color-mix(
      in oklab,
      var(--color-brand-primary) calc(var(--opacity-20) * 100%),
      var(--color-surface)
    );
    font-family: var(--font-heading);
    font-weight: var(--font-semibold);
  }

  .tpg-face[data-big] {
    inline-size: var(--space-20);
    block-size: var(--space-20);
    font-size: var(--text-2xl);
  }

  .tpg-face img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .tpg-solo {
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }

  .tpg-solo__words {
    display: grid;
    gap: var(--space-1);
    justify-items: start;
  }

  .tpg-solo__name {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-xl);
  }

  .tpg-solo__n {
    margin: 0;
    color: var(--color-text-secondary);
  }

  .tpg-more {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    min-block-size: var(--space-11);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    text-decoration: none;
    cursor: pointer;
  }

  .tpg-row:focus-visible,
  .tpg-lead__go:focus-visible,
  .tpg-maker:focus-visible,
  .tpg-more:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  /* A failure keeps the room a list would take. */
  .tpg-failed {
    min-block-size: var(--space-48);
    margin: 0;
    padding: var(--space-6);
    border-radius: var(--radius-lg);
    background: var(--color-surface-secondary);
    color: var(--color-text-secondary);
  }
</style>
