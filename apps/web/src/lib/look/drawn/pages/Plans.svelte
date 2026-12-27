<!--
  @component The plans, in the drawn look: a year, ring by ring, and in the
  middle of it the price. For somebody who has none it tells what staying is
  like before it asks; for somebody who has one, their own plan comes first
  and the story is left out.

  Every price, date, refusal and step is the app's (`$lib/pricing`), as
  today's page has them. Nothing here asks the server anything else.
-->
<script module lang="ts">
  import sheet from '../styles/plans.css?url';

  export { sheet };
</script>

<script lang="ts">
  import type { PricingFaqItem } from '@codex/validation';
  import { onMount, tick } from 'svelte';
  import { page } from '$app/state';
  import { DOCK_BANNER_PRIORITY, offerDockBanner } from '$lib/components/layout/DockBanner';
  import Awaits, { PENDING } from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import type { PlaceSets } from '$lib/org-copy/place-sets';
  import { createChange } from '$lib/pricing/change.svelte';
  import { createCheckout } from '$lib/pricing/checkout.svelte';
  import { createKeep } from '$lib/pricing/keep.svelte';
  import { type BillingInterval, recommendedOf } from '$lib/pricing/offer';
  import { planState } from '$lib/pricing/plan-state';
  import { createStanding } from '$lib/pricing/standing.svelte';
  import { theirQuestions } from '$lib/pricing/their-questions';
  import { pricingHighlight } from '$lib/utils/plan-label';
  import * as m from '$paraglide/messages';
  import Act from '../plans/Act.svelte';
  import Asks from '../plans/Asks.svelte';
  import ChangePlan from '../plans/ChangePlan.svelte';
  import Ending from '../plans/Ending.svelte';
  import Gives from '../plans/Gives.svelte';
  import Heart from '../plans/Heart.svelte';
  import { type Gives as GivesByPlan, insideOf, VISITOR } from '../plans/holds';
  import Move from '../plans/Move.svelte';
  import NotYet from '../plans/NotYet.svelte';
  import Others from '../plans/Others.svelte';
  import type { Till } from '../plans/props';
  import type { PlansPortals, PlansRead } from '../plans/read';
  import Failed from '../parts/Failed.svelte';
  import Turns from '../plans/Turns.svelte';
  import { priceOf, whatItIs } from '../plans/words';

  interface Props {
    data: PlansRead;
    /** The frame's sets, for somebody inside; null for a visitor. */
    sets: PlaceSets | null;
  }

  const { data, sets }: Props = $props();

  // ── What is shown ───────────────────────────────────────────────────
  const tiers = $derived([...(data.tiers ?? [])]);
  /** The plan somebody chose by name, or was refused; until then theirs, else the one that is suggested. */
  let picked = $state<string | null>(null);

  // ── What it asks the server: the app's own, one of each ─────────────
  const standing = createStanding({
    read: () => data.currentSubscription,
    tiers: () => tiers,
    orgId: () => data.org.id,
    returnUrl: () => page.url.href,
  });
  /** By the month or by the year: as the address says, else as they pay now. */
  const asked = page.url.searchParams.get('billingInterval');
  let by = $state<BillingInterval>(asked === 'year' || asked === 'month' ? asked : (standing.billingInterval ?? 'month'));
  const checkout = createCheckout({
    standing,
    tiers: () => tiers,
    org: () => data.org,
    interval: () => by,
    signedIn: () => data.isAuthenticated,
    at: () => page.url,
    refused: async () => {
      // It stands with the plan it is of, so that plan comes to the middle.
      picked = checkout.refusedPlan;
      await tick();
      const said = document.getElementById('pn-refused');
      // The button they pressed may have gone with its line in the list.
      if (document.activeElement === document.body) said?.focus({ preventScroll: true });
      into(said);
    },
  });
  const keep = createKeep(standing, () => data.org.id);
  const at = (place: string) => () => document.querySelector<HTMLElement>(`.pn ${place}`);
  const change = createChange({
    standing,
    keep,
    org: () => data.org,
    interval: () => by,
    showBy: (interval) => (by = interval),
    places: {
      outcome: at('[data-testid="plan-move-outcome"]'),
      keep: at('[data-testid="plan-move-keep"]'),
      manage: at('[data-testid="tier-cta-manage"]'),
    },
  });
  const till: Till = {
    standing,
    keep,
    change,
    checkout,
    get by() {
      return by;
    },
  };

  const has = $derived(standing.tierId !== null);
  const suggested = $derived(recommendedOf(tiers));
  const shown = $derived(
    tiers.find(({ id }) => id === picked) ?? tiers.find(({ id }) => id === standing.tierId) ?? suggested
  );
  const others = $derived(tiers.filter(({ id }) => id !== shown?.id));
  const only = $derived(tiers.length === 1);

  // ── What a plan opens, and what is theirs: after the page, never waited for ──
  const NOTHING_SAID: Promise<GivesByPlan> = Promise.resolve({});
  const read = $derived(
    sets
      ? insideOf(sets, tiers)
      : { gives: data.gives ?? NOTHING_SAID, theirs: Promise.resolve(VISITOR) }
  );
  const given = $derived.by(() => {
    const id = shown?.id;
    return read.gives.then((gives) => (id && gives[id]) || null).catch(() => null);
  });

  // Not read is not none: the parts that stand on them say so.
  const portals: PlansPortals = $derived(
    Promise.all([data.portals, data.portalsFailed])
      .then(([all, failed]) => (failed ? null : all))
      .catch(() => null)
  );

  let theirs = $state.raw<PricingFaqItem[] | null | typeof PENDING>(PENDING);
  onMount(() => {
    checkout.comeBack(page.url.searchParams.get('tierId'));
    void theirQuestions(data.org.slug).then((answer) => {
      theirs = answer;
    });
  });

  // ── Where the page stands ───────────────────────────────────────────
  /** Low in the window, so that the plan and the price it is said of can be read over it. */
  const into = (el: HTMLElement | null) =>
    el?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'end' });
  let heart = $state<HTMLElement>();
  let end = $state<HTMLElement>();
  /** The price is behind them, and the end not in sight yet. */
  let past = $state(false);
  let ending = $state(false);
  let putAway = $state(false);
  const watch = (el: HTMLElement | undefined, tell: (inside: boolean) => void, rootMargin = '0px') => {
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const seen = new IntersectionObserver((entries) => entries.slice(-1).forEach((entry) => tell(entry.isIntersecting)), { rootMargin });
    seen.observe(el);
    return () => seen.disconnect();
  };
  // Watched with no floor under the window, so that it is only out of it when
  // it is above: somebody who jumps from below it to the top is told of too.
  $effect(() => watch(heart, (inside) => (past = !inside), '0px 0px 9999999px 0px'));
  $effect(() => watch(end, (inside) => (ending = inside)));

  /** The same offer once more, in the look's own place for one, for as long as the price is behind them. */
  offerDockBanner(() => {
    const tier = suggested;
    if (!tier || has || !past || ending || putAway || standing.loadError) return null;
    const price = priceOf(tier, by);
    return {
      id: 'pricing-sticky',
      priority: DOCK_BANNER_PRIORITY.pageCta,
      region: m.drawn_plans_join({ plan: tier.name }),
      // There is room for two or three words, and no more.
      title: tier.name,
      subtitle: `${price.sum} ${price.per}`,
      action: {
        label: m.membership_become(),
        ariaLabel: m.drawn_plans_join({ plan: tier.name }),
        onclick: () => checkout.subscribe(tier),
        loading: checkout.opening === tier.id,
        testId: 'pricing-sticky-subscribe',
      },
      dismiss: { label: m.drawn_plans_put_away(), onclick: () => (putAway = true), testId: 'pricing-sticky-dismiss' },
    };
  });
</script>

{#snippet way(primary: boolean)}
  {#if shown && only}
    <Act tier={shown} stands={planState(shown, tiers, standing, by)} {till} {only} main={primary} bare />
  {:else if shown}
    <a class="dr-btn" href="#price">{m.drawn_plans_choose()}</a>
  {/if}
{/snippet}

<div class="dr-page pn" data-has={has ? '' : undefined}>
  {#if data.enableSubscriptions === false}
    <header class="pn-top pn-top--none dr-wrap">
      <h1>{m.drawn_plans_off({ org: data.org.name })}</h1>
      <p>{m.drawn_plans_none_say()}</p>
      <a class="pn-btn" href="/explore">{m.drawn_plans_look_go()}</a>
    </header>
  {:else}
    <header class="pn-top dr-wrap">
      <i class="pn-tree" data-tree="mark" aria-hidden="true"></i>
      <h1>{has ? m.drawn_plans_yours() : m.drawn_plans_stay()}</h1>
      <div class="pn-top__w">
        {#if has}
          <p class="pn-lead">{m.drawn_plans_yours_say()}</p>
        {:else}
          <p class="pn-lead">{m.drawn_plans_stay_say()}</p>
          {#each whatItIs(tiers, data.org.name) as line (line)}<p>{line}</p>{/each}
        {/if}
        <Awaits value={data.forContent}>
          {#snippet children(piece)}
            {#if piece}
              <p class="pn-for">
                <!-- Which plans have it is not known when they were not read. -->
                {#if !data.tiersFailed}<span data-testid="pricing-hero-subtitle">{pricingHighlight(piece, tiers).headline}</span>{/if}
                <a class="pn-link" href="/content/{encodeURIComponent(piece.slug)}" data-testid="pricing-for-content-back"><span class="ink-under">{m.pricing_for_content_back({ title: piece.title })}</span></a>
              </p>
            {/if}
          {/snippet}
        </Awaits>
        {#if !has && shown}
          <div class="pn-top__a">
            {#if !standing.loadError}{@render way(true)}{/if}
            <a class="pn-link" href="#what"><span class="ink-under">{m.drawn_plans_inside()}</span></a>
          </div>
        {/if}
      </div>
    </header>

    <Move {standing} {keep} />
    {#if !has && shown}<Turns {given} org={data.org} />{/if}
    {#if shown}
      <Heart
        tier={shown}
        {tiers}
        {till}
        org={data.org.name}
        piece={data.forContent}
        onby={(next) => (by = next)}
        onchoose={(id) => (picked = id)}
        bind:root={heart}
      />
      {#if others.length > 0}<Others {others} {tiers} {till} piece={data.forContent} />{/if}
      <Gives plan={shown} {portals} stats={data.stats} {given} />
    {:else}
      <section class="pn-none dr-wrap" id="price">
        {#if data.tiersFailed}
          <Failed say={m.drawn_plans_unread()} />
        {:else}
          <h2>{m.drawn_plans_none()}</h2>
          <p>{m.drawn_plans_none_say()}</p>
        {/if}
      </section>
    {/if}
    <Asks {theirs} />
    {#if !has}
      <NotYet tier={shown} {portals} org={data.org} signedIn={data.isAuthenticated} inside={sets !== null} theirs={read.theirs} />
      {#if shown}
        <div bind:this={end}>
          <Ending lines={whatItIs(tiers, data.org.name)}>
            {#if !standing.loadError}{@render way(true)}{/if}
          </Ending>
        </div>
      {/if}
    {/if}
    <ChangePlan {till} />
  {/if}
</div>
