<!--
  @component ForYouPortals

  Your portal on For you (Org Home epic 5, Codex-4mxee.5.2; prototype H,
  kit/portal.js `inPart`, rounds 8b to 8d): the portals this person is in, and
  the next practice in each.

  - In one: one slim card (the app's own `JourneyContinueCard`), its portal
    named above it.
  - In two or more: a row of tabs (cover, name, how far) over a slider of
    their cards, one at a time; a tab and a swipe agree (the owner: "a
    feeling that both are being slid at once"). Tabs follow the ARIA tabs
    pattern: arrows move between them, the slider follows.

  Walking first, then not begun, then finished (`portalsInOrder`). A failed
  read keeps its box and says so quietly.
-->
<script lang="ts">
  import { page } from '$app/state';
  import JourneyContinueCard from '$lib/components/journeys/JourneyContinueCard.svelte';
  import { portalsInOrder, portalsTally } from '$lib/for-you/yours';
  import type { ForYouRead } from '$lib/for-you/types';
  import type { EnrolledJourneyCard } from '$lib/page-builder';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import ForYouHead from './ForYouHead.svelte';

  interface Props {
    read: ForYouRead<EnrolledJourneyCard[]>;
  }

  const { read }: Props = $props();

  const uid = $props.id();
  const headId = `${uid}-head`;

  const portals = $derived(read.ok ? portalsInOrder(read.value) : []);
  const tally = $derived(portalsTally(portals));
  const tallyWords = $derived(
    [
      tally.walking
        ? m.for_you_portals_in_progress({ count: String(tally.walking) })
        : null,
      tally.notStarted
        ? m.for_you_portals_not_started({ count: String(tally.notStarted) })
        : null,
      tally.finished
        ? m.for_you_portals_finished({ count: String(tally.finished) })
        : null,
    ]
      .filter(Boolean)
      .join(', ')
  );

  const allPortals = { href: '/explore#portals', label: m.for_you_portals_all() };

  /** How far, in words, for a tab and the single card's line. */
  function howFar(card: EnrolledJourneyCard): string {
    if (card.status === 'not-started') return m.for_you_portal_not_started();
    if (card.status === 'completed') return m.for_you_portal_finished();
    return m.for_you_portal_practices({
      done: String(card.completedPractices),
      total: String(card.totalPractices),
    });
  }

  const hrefOf = (card: EnrolledJourneyCard) =>
    buildJourneyUrl(
      page.url,
      { slug: card.slug, id: card.pageId },
      { surface: 'dashboard' }
    );

  const stateOf = (card: EnrolledJourneyCard) =>
    card.status === 'not-started'
      ? ('begin' as const)
      : card.status === 'completed'
        ? ('revisit' as const)
        : ('resume' as const);

  // ── Tabs over a slider (two or more) ────────────────────────────────
  let onId = $state<string | null>(null);
  const selected = $derived(
    portals.find((p) => p.pageId === onId)?.pageId ?? portals[0]?.pageId ?? null
  );
  let trackEl: HTMLDivElement | undefined = $state();
  const tabEls: Record<string, HTMLButtonElement | undefined> = $state({});
  const slideEls: Record<string, HTMLDivElement | undefined> = $state({});

  /** A tab chose: the slider goes there (at once, under reduced motion). */
  function choose(id: string, focus = false) {
    onId = id;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    slideEls[id]?.scrollIntoView({
      behavior: reduce ? 'auto' : 'smooth',
      block: 'nearest',
      inline: 'start',
    });
    if (focus) tabEls[id]?.focus();
  }

  function onTabKey(event: KeyboardEvent, index: number) {
    const last = portals.length - 1;
    const to =
      event.key === 'ArrowRight'
        ? index === last ? 0 : index + 1
        : event.key === 'ArrowLeft'
          ? index === 0 ? last : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (to === null) return;
    event.preventDefault();
    choose(portals[to].pageId, true);
  }

  // A swipe chose: the slide mostly in view is the selected tab.
  $effect(() => {
    const track = trackEl;
    if (!track || portals.length < 2) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.slide;
          if (entry.isIntersecting && id) onId = id;
        }
      },
      { root: track, threshold: 0.6 }
    );
    for (const el of Object.values(slideEls)) if (el) observer.observe(el);
    return () => observer.disconnect();
  });
</script>

{#snippet slim(card: EnrolledJourneyCard)}
  <!-- The enrolled-portal read carries no next practice: the card names
       the portal itself, at its first stage. -->
  <JourneyContinueCard
    href={hrefOf(card)}
    title={card.title}
    contentType="video"
    stageName=""
    stageIndex={0}
    durationSeconds={null}
    percent={card.percent}
    state={stateOf(card)}
    coverImageUrl={card.coverImageUrl}
  />
{/snippet}

{#if !read.ok}
  <section class="fy-part" data-part="portals" data-state="failed">
    <p class="fy-part__quiet" role="status">{m.for_you_portals_failed()}</p>
  </section>
{:else if portals.length === 1}
  {@const card = portals[0]}
  <section class="fy-part" data-part="portals" aria-labelledby={headId}>
    <ForYouHead id={headId} title={m.for_you_portal_title()} link={allPortals} />
    <p class="fy-part__line">
      <a class="fy-portal__name" href={hrefOf(card)}>{card.title}</a>
      <span aria-hidden="true">·</span>
      {howFar(card)}
    </p>
    <div class="fy-portal">{@render slim(card)}</div>
  </section>
{:else if portals.length > 1}
  <section class="fy-part" data-part="portals" aria-labelledby={headId}>
    <ForYouHead
      id={headId}
      title={m.for_you_portals_title()}
      count={tallyWords}
      link={allPortals}
    />
    <div class="fy-tabs" role="tablist" aria-labelledby={headId}>
      {#each portals as card, index (card.pageId)}
        <button
          type="button"
          role="tab"
          class="fy-tab"
          id="{uid}-tab-{card.pageId}"
          aria-selected={card.pageId === selected}
          aria-controls="{uid}-slide-{card.pageId}"
          tabindex={card.pageId === selected ? 0 : -1}
          bind:this={tabEls[card.pageId]}
          onclick={() => choose(card.pageId)}
          onkeydown={(event) => onTabKey(event, index)}
        >
          {#if card.coverImageUrl}
            <img
              class="fy-tab__pic"
              src={getThumbnailUrl(card.coverImageUrl, 'sm')}
              alt=""
              loading="lazy"
            />
          {:else}
            <span class="fy-tab__pic" data-blank aria-hidden="true"></span>
          {/if}
          <span class="fy-tab__words">
            <span class="fy-tab__name">{card.title}</span>
            <span class="fy-tab__far">{howFar(card)}</span>
            <span class="fy-tab__track" aria-hidden="true">
              <span class="fy-tab__done" style:inline-size="{card.percent}%"></span>
            </span>
          </span>
        </button>
      {/each}
    </div>
    <div class="fy-deck" bind:this={trackEl}>
      {#each portals as card (card.pageId)}
        <div
          class="fy-slide"
          role="tabpanel"
          id="{uid}-slide-{card.pageId}"
          aria-labelledby="{uid}-tab-{card.pageId}"
          data-slide={card.pageId}
          inert={card.pageId !== selected}
          bind:this={slideEls[card.pageId]}
        >
          {@render slim(card)}
        </div>
      {/each}
    </div>
  </section>
{/if}

<style>
  .fy-part {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
    min-inline-size: 0;
  }

  .fy-part[data-state='failed'] {
    min-block-size: var(--space-32);
    align-content: center;
  }

  .fy-part__quiet,
  .fy-part__line {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .fy-part__line {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    margin-block-start: calc(-1 * var(--space-2));
  }

  .fy-portal__name {
    color: var(--color-text);
    font-weight: var(--font-medium);
    text-decoration: none;
    overflow-wrap: anywhere;
  }

  .fy-portal__name:hover {
    text-decoration: underline;
  }

  .fy-portal__name:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }

  .fy-portal,
  .fy-slide {
    min-inline-size: 0;
  }

  /* The tabs: one row, sideways when they do not fit. */
  .fy-tabs {
    display: flex;
    gap: var(--space-2);
    overflow-x: auto;
    scrollbar-width: none;
    padding-block: var(--space-0-5);
  }

  .fy-tab {
    display: grid;
    grid-template-columns: var(--space-12) minmax(0, 1fr);
    align-items: center;
    gap: var(--space-3);
    flex: 0 0 auto;
    inline-size: calc(var(--space-48) + var(--space-12));
    padding: var(--space-2);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
    transition:
      border-color var(--duration-fade) var(--ease-fade),
      background-color var(--duration-fade) var(--ease-fade);
  }

  .fy-tab[aria-selected='true'] {
    border-color: var(--color-interactive);
    background: var(--color-surface-secondary);
  }

  .fy-tab:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  .fy-tab__pic {
    inline-size: var(--space-12);
    block-size: var(--space-12);
    border-radius: var(--radius-md);
    object-fit: cover;
  }

  .fy-tab__pic[data-blank] {
    background: oklch(from var(--color-brand-primary) 0.6 calc(c * 0.6) h);
  }

  .fy-tab__words {
    display: grid;
    gap: var(--space-0-5);
    min-inline-size: 0;
  }

  .fy-tab__name {
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fy-tab__far {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .fy-tab__track {
    display: block;
    block-size: var(--space-1);
    border-radius: var(--radius-full);
    background: color-mix(in oklab, currentColor 16%, transparent);
    overflow: hidden;
  }

  .fy-tab__done {
    display: block;
    block-size: 100%;
    background: var(--color-interactive);
  }

  /* The slider: one card per view; the tabs choose, a swipe chooses too. */
  .fy-deck {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 100%;
    gap: var(--space-4);
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    overscroll-behavior-x: contain;
  }

  .fy-slide {
    scroll-snap-align: start;
  }
</style>
