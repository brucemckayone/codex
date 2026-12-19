<!--
  @component ForYou

  For you: the Home's first page, for someone inside (Org Home epic 5,
  Codex-4mxee.5). The org's address draws it in place of the landing for
  anyone who follows, bought or is a member (`+page.svelte`).

  Two halves, in this order in the page (so a keyboard and a screen reader
  meet them in it too; prototype H, round 8 "halves", decided 2026-11-28):
  - THEIRS first: the welcome, Continue (or Start here), Your portal, New
    since. Each streams under its own skeleton.
  - THEN THE ORG'S: Picked, Explore by topic, Also in the library, Portals to
    start, under "From <org>".

  Continue reads this device's progress store live, so Remove from Continue
  and Mark as finished take the card away at once (and bring it back if the
  server refuses).
-->
<script lang="ts">
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { untrack } from 'svelte';
  import {
    type PlaybackProgress,
    progressCollection,
    useLiveQuery,
  } from '$lib/collections';
  import {
    type ForYouPick,
    libraryRow,
    pickId,
    pickedLeavesOut,
    picksShown,
    portalsToStart,
  } from '$lib/for-you/org';
  import { pickWords, portalCardWords } from '$lib/for-you/takes';
  import type {
    ForYouContinue,
    ForYouData,
    ForYouNewSince as NewSinceRead,
    ForYouRead,
  } from '$lib/for-you/types';
  import {
    continueShown,
    newSinceShown,
    startHereShows,
  } from '$lib/for-you/yours';
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import type { EnrolledJourneyCard } from '$lib/page-builder';
  import * as m from '$paraglide/messages';
  import ForYouContinuePart from './ForYouContinue.svelte';
  import ForYouLibrary from './ForYouLibrary.svelte';
  import ForYouNewSince from './ForYouNewSince.svelte';
  import ForYouPartSkeleton from './ForYouPartSkeleton.svelte';
  import ForYouPicked from './ForYouPicked.svelte';
  import ForYouPortals from './ForYouPortals.svelte';
  import ForYouStartPortals from './ForYouStartPortals.svelte';
  import ForYouTopics from './ForYouTopics.svelte';
  import PayLine from '$lib/components/membership/PayLine.svelte';
  import ForYouWelcome from './ForYouWelcome.svelte';

  interface Props {
    /** The load's For you branch. */
    data: ForYouData;
    org: { id: string; slug: string; name: string };
    user: { name: string | null } | null;
    /**
     * Drawn at a press while the router reads the page (Codex-4mxee.10.18
     * step 4, `HeldPage`): it takes no part in the frame, so the bar, the
     * window's title and the half you are in stay the page's own.
     */
    held?: boolean;
  }

  const { data, org, user, held = false }: Props = $props();

  /** The welcome says a first name, as a person says it. */
  const firstName = $derived(user?.name?.trim().split(/\s+/)[0] ?? '');
  const orgTitleId = $props.id();
  const yoursId = `${orgTitleId}-yours`;
  const orgId = `${orgTitleId}-org`;
  const now = $derived(new Date(data.now));

  // This device's progress store, live: Continue's menu writes it first.
  const progressQuery = useLiveQuery(
    (q) => q.from({ item: progressCollection }),
    undefined,
    { ssrData: [] as PlaybackProgress[] }
  );
  const localProgress = $derived(
    (progressQuery.data ?? []) as PlaybackProgress[]
  );

  // Start here needs both Continue and the portals; New since leaves out what
  // either already shows. Every streamed read settles to `{ ok }`, so these
  // never reject.
  const continueAndPortals = $derived(
    Promise.all([data.yours.continue, data.yours.portals])
  );
  const newSinceWithAbove = $derived(
    Promise.all([
      data.yours.newSince,
      data.yours.continue,
      data.yours.portals,
      data.yours.access,
    ])
  );

  /** Portals to start's words wait for the access, as Picked's do. */
  const portalsAndAccess = $derived(
    Promise.all([data.yours.portals, data.yours.access])
  );

  /** The portals that are yours, by page. */
  const yoursIds = (yours: ForYouRead<EnrolledJourneyCard[]>) =>
    new Set(yours.ok ? yours.value.map((card) => card.pageId) : []);

  /** Each pick's line and button, once the access and your portals are read. */
  const pickWordsOf = $derived(
    Promise.all([data.yours.access, data.yours.portals]).then(
      ([access, yours]) =>
        (pick: ForYouPick) =>
          pickWords(pick, access, yoursIds(yours))
    )
  );

  /** What Continue, or Start here, shows above New since. */
  function shownAbove(
    cont: ForYouRead<ForYouContinue>,
    portals: ForYouRead<readonly unknown[]>
  ): Set<string> {
    const shown = cont.ok ? continueShown(cont.value.items, localProgress) : [];
    const ids = new Set(shown.map((item) => item.id));
    if (data.startPick && startHereShows(cont, portals, shown.length)) {
      ids.add(data.startPick.id);
    }
    return ids;
  }

  /** Everything above Also in the library: theirs, then New since. */
  function shownBeforeLibrary(
    newSince: ForYouRead<NewSinceRead>,
    cont: ForYouRead<ForYouContinue>,
    portals: ForYouRead<readonly unknown[]>
  ): Set<string> {
    const above = shownAbove(cont, portals);
    for (const piece of newSinceShown(newSince, above)) above.add(piece.id);
    return above;
  }

  const pickedIds = $derived(new Set(data.fromOrg.picks.map(pickId)));

  // THE BAR (prototype H, kit/side.js `toolsHtml`): which half you are in,
  // For me or From the org, each a jump to it; then how many came in since
  // your last visit, when that part shows: it opens the New since page
  // (Codex-4mxee.10.5, H's `data-go="new"`).
  let newCount = $state(0);
  $effect(() => {
    let live = true;
    void newSinceWithAbove.then(([newSince, cont, portals]) => {
      if (!live) return;
      const shows = newSinceShown(newSince, shownAbove(cont, portals)).length > 0;
      newCount = shows && newSince.ok ? newSince.value.total : 0;
    });
    return () => {
      live = false;
    };
  });

  let half = $state<string>(yoursId);
  // A held page stays held: the page's own For you is another instance.
  if (!untrack(() => held)) claimBarTools(() => ({
    label: m.for_you_jumps_label(),
    jumps: [
      { target: yoursId, label: m.for_you_half_yours() },
      { target: orgId, label: m.for_you_half_org({ org: org.name }) },
    ],
    current: half,
    more:
      newCount > 0
        ? { href: '/new', label: m.for_you_new_count({ count: String(newCount) }) }
        : null,
    searchLabel: null,
  }));

  // The half you are in: the org's once its top has come up past a quarter
  // of the window. One rectangle, on scroll.
  $effect(() => {
    if (held) return;
    let frame = 0;
    const spy = () => {
      frame = 0;
      const top = document.getElementById(orgId)?.getBoundingClientRect().top;
      half = top !== undefined && top < window.innerHeight * 0.25 ? orgId : yoursId;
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

  /** Portals to start: neither yours nor already picked. */
  const toStart = (yours: ForYouRead<EnrolledJourneyCard[]>) =>
    portalsToStart(data.fromOrg.portals, pickedIds, yoursIds(yours));
</script>

<!--
  Picked leaves out what Continue or Start here already shows (owner,
  2026-12-13: "Leave repeats out"), so it waits for them, as New since does.
  Its place, top or foot, is still the server's, in the first HTML.
-->
{#snippet picked()}
  {#if data.fromOrg.picks.length > 0}
    <Awaits value={continueAndPortals}>
      {#snippet waiting()}
      <ForYouPartSkeleton shape="tile" cards={Math.min(data.fromOrg.picks.length, 3)} />
      {/snippet}
      {#snippet children([cont, portals])}
      <ForYouPicked
        picks={picksShown(
          data.fromOrg.picks,
          pickedLeavesOut(shownAbove(cont, portals), portals)
        )}
        orgName={org.name}
        orgSlug={org.slug}
        words={pickWordsOf}
      />
      {/snippet}
    </Awaits>
  {/if}
{/snippet}

<svelte:head>
  {#if !held}<title>{m.for_you_page_title({ org: org.name })}</title>{/if}
</svelte:head>

<div class="for-you">
  <div class="for-you__half" data-half="yours" id={yoursId}>
    <!-- The welcome and its calm line are one part of the half, so the line
         sits its own space under the welcome, not the half's gap (H). -->
    <div>
      <ForYouWelcome {firstName} orgName={org.name} standing={data.yours.standing} />
      <!-- A payment that did not go through: the calm line under the welcome
           (Codex-4mxee.10.7, home-you U2), in HealthBanner's place inside. -->
      <Awaits value={data.yours.standing}>
        {#snippet children(read)}
        <PayLine
          orgId={org.id}
          where="foryou"
          memberDue={read.ok && read.value.kind === 'member' && read.value.due ? { name: read.value.tierName } : null}
        />
        {/snippet}
      </Awaits>
    </div>

    <!-- Your things on one quiet surface (prototype H, kit/fy.css halves):
         the page's surface with a breath of the org's own colour in it. -->
    <div class="for-you__mine">
    <Awaits value={continueAndPortals}>
      {#snippet waiting()}
      <ForYouPartSkeleton />
      {/snippet}
      {#snippet children([cont, portals])}
      <ForYouContinuePart
        read={cont}
        {portals}
        startPick={data.startPick}
        {localProgress}
        orgSlug={org.slug}
      />
      {/snippet}
    </Awaits>

    <Awaits value={data.yours.portals}>
      {#snippet waiting()}
      <ForYouPartSkeleton cards={1} />
      {/snippet}
      {#snippet children(portals)}
      <ForYouPortals read={portals} />
      {/snippet}
    </Awaits>

    <Awaits value={newSinceWithAbove}>
      {#snippet waiting()}
      <ForYouPartSkeleton />
      {/snippet}
      {#snippet children([newSince, cont, portals, access])}
      <ForYouNewSince
        read={newSince}
        shownAbove={shownAbove(cont, portals)}
        orgSlug={org.slug}
        {now}
        {access}
      />
      {/snippet}
    </Awaits>
    </div>
  </div>

  <section class="for-you__half" data-half="org" id={orgId} aria-labelledby={orgTitleId}>
    <header class="for-you__org">
      <h2 class="for-you__org-title" id={orgTitleId}>
        {m.for_you_half_org({ org: org.name })}
      </h2>
      <p class="for-you__org-line">{m.for_you_half_org_line({ org: org.name })}</p>
    </header>

    {#if !data.fromOrg.pickedAtFoot}
      {@render picked()}
    {/if}

    <Awaits value={data.fromOrg.topics}>
      {#snippet waiting()}
      <ForYouPartSkeleton shape="tile" cards={4} />
      {/snippet}
      {#snippet children(topics)}
      <ForYouTopics read={topics} />
      {/snippet}
    </Awaits>

    <Awaits value={newSinceWithAbove}>
      {#snippet waiting()}
      <ForYouPartSkeleton shape="tile" cards={4} />
      {/snippet}
      {#snippet children([newSince, cont, portals, access])}
      <ForYouLibrary
        pieces={libraryRow(
          data.fromOrg.newest,
          shownBeforeLibrary(newSince, cont, portals)
        )}
        orgSlug={org.slug}
        {access}
      />
      {/snippet}
    </Awaits>

    <Awaits value={portalsAndAccess}>
      {#snippet waiting()}
      <ForYouPartSkeleton shape="tile" />
      {/snippet}
      {#snippet children([yours, access])}
      <ForYouStartPortals
        portals={toStart(yours)}
        total={data.fromOrg.portalsAtCap ? null : data.fromOrg.portals.length}
        orgName={org.name}
        wordsOf={access.ok
          ? (portal) => portalCardWords(portal, access.value, yoursIds(yours))
          : undefined}
      />
      {/snippet}
    </Awaits>

    {#if data.fromOrg.pickedAtFoot}
      {@render picked()}
    {/if}
  </section>
</div>

<style>
  /* The frame's page column, as Explore draws it. */
  .for-you {
    /* The page's top and gutter, for the parts that run edge to edge on a
       phone (the welcome, your surface). */
    --fy-top: var(--space-8);
    --fy-gutter: var(--space-8);
    width: 100%;
    max-width: var(--container-max);
    margin-inline: auto;
    padding: var(--fy-top) var(--fy-gutter) var(--space-16);
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
  }

  .for-you__half {
    display: flex;
    flex-direction: column;
    gap: var(--space-10);
    min-inline-size: 0;
  }

  /* Reaching out into the gutter by its own padding, so what is on it
     keeps the page's edge. Gone when none of its parts has anything. */
  .for-you__mine {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    min-inline-size: 0;
    margin-inline: calc(-1 * var(--space-6));
    padding: var(--space-6);
    border-radius: var(--radius-xl);
    background: color-mix(in oklab, var(--color-brand-primary) 6%, var(--color-surface));
  }

  /* Its parts wait inside `Awaits`, which draws no box: one with nothing
     in it is empty here too. */
  .for-you__mine:not(:has(> :not(:global(.awaits)), > :global(.awaits) > *)) {
    display: none;
  }

  .for-you__org {
    display: grid;
    gap: var(--space-1);
  }

  .for-you__org-title {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    color: var(--color-heading);
    overflow-wrap: anywhere;
  }

  .for-you__org-line {
    margin: 0;
    color: var(--color-text-secondary);
    text-wrap: pretty;
  }

  @media (--below-md) {
    .for-you {
      --fy-top: var(--space-6);
      --fy-gutter: var(--space-4);
      padding-block-end: var(--space-12);
      gap: var(--space-10);
    }
  }

  /* On the phone's frame, the surface runs edge to edge (prototype H,
     kit/phone.css fyph=tint). */
  @media (--below-lg) {
    .for-you__mine {
      margin-inline: calc(-1 * var(--fy-gutter));
      padding-inline: var(--fy-gutter);
      border-radius: 0;
    }
  }
</style>
