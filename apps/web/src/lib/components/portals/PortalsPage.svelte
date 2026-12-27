<!--
  @component PortalsPage

  The Portals page (Codex-4mxee.10.4; prototype H, kit/app.js `viewOne` and
  `bodyOne` for `view=portal`), for someone inside:

  - Its heading: Portals, and how many ("5 portals."; anyone who is not a
    member hears how many are open to them).
  - H's chips: Open to me, For members, To buy, each only when some portal
    takes it. A chip on shows the portals it holds as rows, with a way to
    clear it.
  - Your portal: the portals you are in, each with its path (For you's part,
    without its link here, as this is where it leads).
  - More portals (All portals when none is yours): the org's others, at most
    three abreast with a wide cover, one under another on a phone.
  - The desktop's bar: one tap to the next practice of the portal you are
    walking (H's `sd-go`).

  The org's portals are awaited (the heading and the grid); your portals and
  what opens the cards stream in under a skeleton.
-->
<script lang="ts">
  import { page } from '$app/state';
  import ForYouHead from '$lib/components/for-you/ForYouHead.svelte';
  import ForYouPartSkeleton from '$lib/components/for-you/ForYouPartSkeleton.svelte';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import ForYouPortals from '$lib/components/for-you/ForYouPortals.svelte';
  import JourneyCard from '$lib/components/journeys/JourneyCard.svelte';
  import JourneyEntryCard from '$lib/components/journeys/JourneyEntryCard.svelte';
  import { journeyViewEntry } from '$lib/components/journeys/journey-entry-card';
  import { CheckIcon, LockIcon } from '$lib/components/ui/Icon';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import { portalCardWords } from '$lib/for-you/takes';
  import type { ForYouAccess, ForYouPortal, ForYouRead } from '$lib/for-you/types';
  import { yoursIds } from '$lib/for-you/yours';
  import type { JourneyCardView } from '$lib/page-builder';
  import {
    morePortals,
    nextPracticeOf,
    PORTAL_TAKES,
    type PortalTake,
    type PortalsPageData,
    openToYou,
    portalStateOf,
    takeCounts,
  } from '$lib/portals/page';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';

  /** What of this person's could not be read. */
  type Unread = 'yours' | 'access';
  interface Props {
    data: PortalsPageData;
    /** Asks for those alone. Without it Try again opens the page again. */
    onagain?: (unread: Unread[]) => void;
  }

  const { data, onagain }: Props = $props();

  const uid = $props.id();
  const moreId = `${uid}-more`;
  const resultsId = `${uid}-results`;

  const all = $derived(data.portals.ok ? data.portals.value : []);

  /** Your portals and what opens the cards, once both are read. */
  let yours = $state<ForYouRead<ForYouPortal[]> | null>(null);
  let access = $state<ForYouRead<ForYouAccess> | null>(null);
  $effect(() => {
    let gone = false;
    const reads = [data.yours, data.access] as const;
    void reads[0].then((read) => {
      if (!gone) yours = read;
    });
    void reads[1].then((read) => {
      if (!gone) access = read;
    });
    return () => {
      gone = true;
    };
  });

  // ── The heading's line and the chips (H `state`) ────────────────────
  /** Not before both are read: one that is theirs is never counted as one to buy. */
  const counts = $derived(access?.ok && yours?.ok ? takeCounts(all, access.value) : null);

  /** A member (or the team) is not told how many are open: all of theirs are. */
  function lineOf(count: number, open: number | null): string {
    if (open === null) {
      return count === 1 ? m.portals_page_line_one() : m.portals_page_line({ count: String(count) });
    }
    return count === 1
      ? m.portals_page_line_one_open({ open: String(open) })
      : m.portals_page_line_open({ count: String(count), open: String(open) });
  }
  const line = $derived.by(() => {
    const known = access?.ok ? access.value : null;
    const member = known ? known.team || known.tierId !== null : true;
    return lineOf(all.length, counts && !member ? openToYou(counts) : null);
  });

  const CHIP: Record<PortalTake, () => string> = {
    open: m.portals_page_open,
    member: m.portals_page_members,
    buy: m.portals_page_buy,
  };
  let chip = $state<PortalTake | null>(null);
  const chips = $derived(counts ? PORTAL_TAKES.filter((take) => counts[take] > 0) : []);
  const results = $derived.by(() => {
    const read = access;
    if (!chip || !read?.ok) return [];
    const known = read.value;
    return all.filter((portal) => portalStateOf(portal, known) === chip);
  });

  // ── The cards ───────────────────────────────────────────────────────
  const salesHref = (portal: JourneyCardView) =>
    buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface: 'sales' });
  const UNREAD = { ok: false } as const;
  const wordsOf = (portal: JourneyCardView) => portalCardWords(portal, access ?? UNREAD, yours ?? UNREAD);

  // ── What could not be read, and asking again ────────────────────────
  const unread = $derived.by(() => {
    const parts: Unread[] = [];
    if (yours?.ok === false) parts.push('yours');
    if (access?.ok === false) parts.push('access');
    return parts;
  });
  function again(event: MouseEvent) {
    if (!onagain) return;
    event.preventDefault();
    onagain(unread);
  }

  // ── The bar: one tap to the next practice ───────────────────────────
  const next = $derived(yours?.ok ? nextPracticeOf(yours.value) : null);
  // Search is named for the place, as H's (kit/side.js `SCOPE`): "Search
  // portals", with or without a next practice (the bar's group then holds
  // nothing, so it is not drawn: `barToolsHold`).
  claimBarTools(() => ({
    label: m.portals_page_title(),
    jumps: [],
    current: null,
    go: next ? { label: m.portals_page_next({ title: next.title }), href: next.href } : null,
    searchLabel: m.frame_search_portals(),
  }));
</script>

<div class="portals">
  <header class="portals__head">
    <div class="portals__name">
      <h1 class="portals__title">{m.portals_page_title()}</h1>
      {#if data.portals.ok && all.length > 0}
        <p class="portals__line">{line}</p>
      {/if}
    </div>
    <div class="portals__chips" role="group" aria-label={m.portals_page_filters()}>
      {#each chips as take (take)}
        <button
          type="button"
          class="portals__chip"
          data-take={take}
          aria-pressed={chip === take}
          onclick={() => (chip = chip === take ? null : take)}
        >
          {#if take === 'member'}<LockIcon size={14} />{:else}<CheckIcon size={14} />{/if}
          {CHIP[take]()}
        </button>
      {/each}
    </div>
  </header>

  <div class="portals__body">
  {#if !data.portals.ok}
    <p class="portals__quiet" role="status">{m.portals_page_failed()}</p>
  {:else if all.length === 0}
    <p class="portals__quiet">{m.portals_page_none()}</p>
  {:else if chip}
    <!-- A chip on: its portals as rows (H's `oneResults`). -->
    <section class="portals__part" aria-labelledby={resultsId}>
      <p class="portals__count" id={resultsId} aria-live="polite">
        {results.length === 1
          ? m.portals_page_results_one()
          : m.portals_page_results({ count: String(results.length) })}
      </p>
      {#if results.length > 0}
        <ul class="portals__rows">
          {#each results as portal (portal.pageId)}
            <li>
              <JourneyEntryCard
                {...journeyViewEntry(portal, salesHref(portal), undefined, wordsOf(portal))}
                layout="row"
                featured={false}
              />
            </li>
          {/each}
        </ul>
      {:else}
        <p class="portals__quiet">{m.portals_page_nothing()}</p>
      {/if}
      <p><button type="button" class="portals__clear" onclick={() => (chip = null)}>{m.portals_page_clear()}</button></p>
    </section>
  {:else}
    <Awaits value={yours === null || access === null ? PENDING : yours}>
    {#snippet waiting()}
      <ForYouPartSkeleton cards={1} />
      <ForYouPartSkeleton shape="tile" cards={3} />
    {/snippet}
    {#snippet children(yours)}
    {@const mine = yoursIds(yours)}
    {@const rest = morePortals(all, mine)}
    {#if unread.length > 0}
      <div class="portals__unread" data-box={yours.ok ? undefined : ''}>
        <!-- A plain link, so it helps before any script has. -->
        <p class="portals__quiet" role="status">
          {yours.ok ? m.portals_page_access_failed() : m.for_you_portals_failed()}
          <a class="portals__clear" href={page.url.pathname} data-sveltekit-reload onclick={again}>{m.membership_try_again()}</a>
        </p>
      </div>
    {/if}
    {#if yours.ok}<ForYouPortals read={yours} allLink={false} />{/if}
    {#if rest.length > 0}
      <section class="portals__part" aria-labelledby={moreId}>
        <ForYouHead
          id={moreId}
          title={mine.size > 0 ? m.portals_page_more() : m.portals_page_all()}
        />
        <ul class="portals__grid" style:--n={Math.min(3, rest.length)}>
          {#each rest as portal (portal.pageId)}
            <li>
              <JourneyCard journey={portal} href={salesHref(portal)} words={wordsOf(portal)} />
            </li>
          {/each}
        </ul>
      </section>
    {/if}
    {/snippet}
    </Awaits>
  {/if}
  </div>
</div>

<style>
  /* The frame's page column, as For you's. */
  .portals {
    width: 100%;
    max-width: var(--container-max);
    margin-inline: auto;
    padding: var(--space-8) var(--space-8) var(--space-16);
    display: flex;
    flex-direction: column;
    /* H `ap-v`: the head, then the body. */
    gap: var(--space-6);
  }

  /* H `#viewBody`: its parts. */
  .portals__body {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    min-inline-size: 0;
  }

  @media (--below-md) {
    .portals {
      padding-inline: var(--space-4);
      padding-block-start: var(--space-6);
    }
  }

  /* The view's name and how many, then the chips (prototype H `ap-vhead`). */
  .portals__head {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .portals__name {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-1) var(--space-3);
  }

  .portals__title {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    line-height: var(--leading-tight);
  }

  .portals__line,
  .portals__count,
  .portals__quiet {
    margin: 0;
    color: var(--color-text-secondary);
  }

  .portals__line {
    font-size: var(--text-sm);
  }

  /* Your portals keep their place when they could not be read: the box For
     you gives them, so the grid under them does not move as it is known. */
  .portals__unread[data-box] {
    display: grid;
    align-content: center;
    min-block-size: var(--space-32);
  }

  /* Held open while what opens the cards is read, so the page does not jump. */
  .portals__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    min-block-size: var(--space-9);
  }

  /* H `ap-chip`: the brand's button corner; on, ink on the ground, with its mark. */
  .portals__chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
    flex: none;
    min-block-size: var(--space-9);
    padding: var(--space-1) var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-button);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    white-space: nowrap;
    cursor: pointer;
    transition: var(--transition-colors);
  }

  .portals__chip[aria-pressed='true'] {
    border-color: var(--color-text);
    background: var(--color-text);
    color: var(--color-background);
  }

  .portals__chip :global(svg) {
    display: none;
  }

  .portals__chip[aria-pressed='true'] :global(svg) {
    display: block;
  }

  .portals__chip:focus-visible,
  .portals__clear:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .portals__part {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-inline-size: 0;
  }

  /* At most three abreast, a wide cover (H `hp-fit`, data-cover="wide");
     one under another on a phone. */
  .portals__grid {
    --card-cover-ratio: 16 / 9;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  @media (--breakpoint-md) {
    .portals__grid {
      grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr));
    }
  }

  .portals__rows {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* H `ap-list[data-cols]`: two abreast, three on a wide screen. */
  @media (--breakpoint-md) {
    .portals__rows {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (--breakpoint-xl) {
    .portals__rows {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  .portals__clear {
    padding: 0;
    border: none;
    background: none;
    color: var(--color-interactive);
    font: inherit;
    text-decoration: underline;
    text-underline-offset: var(--space-0-5);
    cursor: pointer;
  }
</style>
