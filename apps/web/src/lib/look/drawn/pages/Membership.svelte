<!--
  @component Membership, in the drawn look, for somebody inside: the same
  reads, writes and promises as
  `$lib/components/membership/MembershipPage.svelte`; only the drawing is its
  own.

  Somebody who has one: where it stands, what it opens as pictures, and a few
  quiet lines. Somebody who has none: what it would open, its price, and the
  way to join. For both: their portals' own plans, their card, and every
  receipt. The plan could not be read: that is said, and never that they have
  none; the card and the receipts still stand.
-->
<script module lang="ts">
  import sheet from '../styles/membership.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { claimBarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import { openMembership } from '$lib/membership/opened.svelte';
  import { cancelRowLine, optionsOf } from '$lib/membership/plan';
  import type { PlaceSets } from '$lib/org-copy/place-sets';
  import type { MembershipPageData } from '$lib/server/membership-page';
  import type { TopicPortal } from '$lib/topics/page';
  import { formatPriceSaid } from '$lib/utils/format';
  import { onScrollFrame } from '$lib/utils/on-scroll-frame';
  import * as m from '$paraglide/messages';
  import Member from '../membership/Member.svelte';
  import Offer from '../membership/Offer.svelte';
  import { opensReads } from '../membership/opens';
  import { nothingToChange } from '../membership/pay-line';
  import PortalPlans from '../membership/PortalPlans.svelte';
  import Receipts from '../membership/Receipts.svelte';
  import YourCard from '../membership/YourCard.svelte';
  import Failed from '../parts/Failed.svelte';

  interface Props {
    data: MembershipPageData & { choose: 'year' | null };
    org: { id: string; slug: string; name: string };
    /** The frame's sets: what a plan opens is counted and drawn from them. */
    sets: PlaceSets;
  }

  const { data, org, sets }: Props = $props();
  const uid = $props.id();
  const ids = {
    top: `${uid}-top`,
    opens: `${uid}-opens`,
    pay: `${uid}-pay`,
    card: `${uid}-card`,
    receipts: `${uid}-receipts`,
    stop: `${uid}-stop`,
  };

  const opened = openMembership({ data: () => data, orgId: () => org.id, say: formatPriceSaid });

  /** For the engravings of the portals they pay for: none until it is in. */
  let portals = $state.raw<readonly TopicPortal[]>([]);
  $effect(() => {
    let gone = false;
    void Promise.resolve(opensReads(sets)).then(({ catalogue }) => {
      if (!gone && catalogue?.portals?.ok) portals = catalogue.portals.value;
    });
    return () => {
      gone = true;
    };
  });

  // ── The bar at the foot: the page's parts ───────────────────────────
  const jumps = $derived(
    opened.member
      ? [
          { target: ids.opens, label: m.drawn_mb_way_opens() },
          ...(nothingToChange(opened.member, optionsOf(opened.member, opened.tiers)) ? [] : [{ target: ids.pay, label: m.drawn_mb_way_pay() }]),
          { target: ids.receipts, label: m.drawn_mb_way_receipts() },
          ...(cancelRowLine(opened.member) ? [{ target: ids.stop, label: m.drawn_mb_way_stop() }] : []),
        ]
      : []
  );
  let at = $state<string | null>(null);
  $effect(() => {
    const parts = jumps;
    return onScrollFrame(() => {
      const past = parts.filter(({ target }) => {
        const top = document.getElementById(target)?.getBoundingClientRect().top;
        return top !== undefined && top < window.innerHeight * 0.4;
      });
      at = past.at(-1)?.target ?? parts[0]?.target ?? null;
    });
  });
  claimBarTools(() =>
    jumps.length > 0 ? { label: m.for_you_jumps_label(), jumps, current: at, searchLabel: null } : null
  );
</script>

{#snippet plans()}
  {#if opened.coursePlans && !opened.coursePlans.ok}
    <Failed say={m.membership_pp_failed()} onagain={opened.retryPlans} />
  {:else if opened.plansHeld.length > 0}
    <PortalPlans {opened} orgId={org.id} {portals} />
  {/if}
{/snippet}

{#snippet lines()}
  {#if opened.showPayment}<YourCard {opened} id={ids.card} />{/if}
  <Receipts {opened} id={ids.receipts} orgName={org.name} />
{/snippet}

<div class="dr-page dr-wrap mb" id={ids.top} tabindex="-1">
  <!-- An each of one, never an {#if}: in async mode its child would read the next plan first. -->
  {#each opened.member ? [opened.member] : [] as plan (plan.tierId)}
    <Member {plan} {opened} {sets} {org} choose={data.choose} {ids} portals={plans} {lines} />
  {:else}
    {#if opened.planRead}
      <Offer {opened} {sets} {org} id={ids.opens} />
    {:else}
      <header class="dr-top">
        <h1>{m.membership_title_none()}</h1>
        <Failed say={m.drawn_mb_failed()} />
      </header>
    {/if}
    {#if opened.banner}
      <div class="mb__due" role="status">
        <p>{opened.banner}</p>
        <button type="button" class="dr-btn" disabled={opened.cardOpening} onclick={opened.changeCard}>
          {opened.cardOpening ? m.membership_card_opening() : m.membership_change_card()}
        </button>
      </div>
    {/if}
    {@render plans()}
    <div class="mb__lines">{@render lines()}</div>
  {/each}
</div>
