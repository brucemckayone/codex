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
    Other topics  For you's topic tiles, to move across.

  On a desktop the action bar holds its jumps (the topic, Portals, Makers,
  Everything), the part you are in marked, and "Search <topic>".

  A failed read of its pieces keeps the page's top and says so in
  Everything's place; it never reads as an empty topic.
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { tick } from 'svelte';
  import Carousel from '$lib/components/carousel/Carousel.svelte';
  import ForYouTopics from '$lib/components/for-you/ForYouTopics.svelte';
  import JourneyCard from '$lib/components/journeys/JourneyCard.svelte';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import type { PieceType } from '$lib/kinds/filters';
  import type { TopicPageData } from '$lib/server/topic-page';
  import { MAKER_CAP, type Maker, mixOf, partsOf, type TopicPart } from '$lib/topics/page';
  import { applyFilterPatch } from '$lib/utils/filter-url';
  import { cappedSizes, getThumbnailUrl } from '$lib/utils/image';
  import { buildCreatorsUrl, buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import PieceCard from '../kinds/PieceCard.svelte';
  import TopicEverything from './TopicEverything.svelte';
  import TopicMast from './TopicMast.svelte';

  interface Props {
    data: TopicPageData;
    orgName: string;
    orgSlug: string;
  }

  const { data, orgName, orgSlug }: Props = $props();

  const pieces = $derived(data.read.ok ? data.read.pieces : []);
  const parts = $derived(
    partsOf({
      topic: data.topic,
      pieces,
      portals: data.portals,
      people: data.people,
      topics: data.topics,
      access: data.access,
    })
  );
  const portalCount = $derived((parts.portals.lead ? 1 : 0) + parts.portals.rest.length);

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
    jumps: parts.order.flatMap((part) => {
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
    const ids = parts.order.map(partId);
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
  const CARD = 'calc(var(--space-48) + var(--space-16))';
  const rowSizes = cappedSizes(82, '16rem');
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
    {#if parts.portals.lead}
      {@const lead = parts.portals.lead}
      <section class="tpg-part" id={partId('portals')} data-part="portals" aria-labelledby="{partId('portals')}-h">
        <h2 class="tpg-h" id="{partId('portals')}-h">{m.topic_go_deeper()}</h2>
        <div class="tpg-portals" data-more={parts.portals.rest.length ? '' : undefined}>
          <div class="tpg-lead">
            <JourneyCard journey={lead} href={portalHref(lead)} />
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

    {#if parts.picked.length > 0}
      <section class="tpg-part" id={partId('picked')} data-part="picked" aria-labelledby="{partId('picked')}-h">
        <h2 class="tpg-h" id="{partId('picked')}-h">{m.topic_picked({ org: orgName })}</h2>
        {#if parts.picked.length <= 3}
          <ul class="tpg-fit" style:--n={parts.picked.length}>
            {#each parts.picked as piece (piece.id)}
              <li>
                <PieceCard {piece} access={data.access} {orgSlug} sizes={cappedSizes(90, '36rem')} shape="16:9" />
              </li>
            {/each}
          </ul>
        {:else}
          <Carousel items={parts.picked} itemMinWidth={CARD} gap="var(--space-4)" showArrows ariaLabel={m.topic_picked({ org: orgName })}>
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
      <div id={partId('others')} data-part="others">
        <ForYouTopics read={{ ok: true, value: parts.others }} title={m.topic_others()} minimum={1} />
      </div>
    {/if}
  </div>
</article>

<style>
  .tpg {
    display: grid;
    min-inline-size: 0;
    padding-block-end: var(--space-16);
  }

  /* The frame's page column, as For you draws it. */
  .tpg-col {
    display: grid;
    gap: var(--space-12);
    inline-size: 100%;
    max-inline-size: var(--container-max);
    min-inline-size: 0;
    margin-inline: auto;
    padding-inline: var(--space-8);
  }

  @media (--below-md) {
    .tpg-col {
      gap: var(--space-10);
      padding-inline: var(--space-4);
    }
  }

  .tpg-part {
    display: grid;
    gap: var(--space-4);
    min-inline-size: 0;
    scroll-margin-block-start: var(--space-8);
  }

  .tpg-h {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    line-height: var(--leading-tight);
    overflow-wrap: anywhere;
  }

  .tpg-line {
    margin: 0;
    color: var(--color-text-secondary);
  }

  /* Go deeper: the featured portal big, the others as rows beside it. */
  .tpg-portals {
    display: grid;
    gap: var(--space-6);
  }

  @media (--breakpoint-lg) {
    .tpg-portals[data-more] {
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      align-items: start;
    }

    .tpg-portals:not([data-more]) .tpg-lead {
      max-inline-size: calc(var(--space-48) * 3);
    }
  }

  .tpg-rest {
    display: grid;
    gap: var(--space-3);
  }

  .tpg-rest__also {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    color: var(--color-text-secondary);
  }

  .tpg-rows {
    display: grid;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tpg-row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2);
    border-radius: var(--radius-lg);
    color: inherit;
    text-decoration: none;
  }

  .tpg-row:hover {
    background: var(--color-surface-secondary);
  }

  .tpg-row img,
  .tpg-row__blank {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--space-20);
    aspect-ratio: 16 / 10;
    border-radius: var(--radius-md);
    object-fit: cover;
    background: var(--color-surface-secondary);
    font-family: var(--font-heading);
  }

  .tpg-row__words {
    display: grid;
    min-inline-size: 0;
  }

  .tpg-row__words span {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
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
