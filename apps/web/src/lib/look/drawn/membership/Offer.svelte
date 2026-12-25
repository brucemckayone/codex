<!--
  @component Membership, for somebody who has none: what it would open, what
  it costs by the month or the year, and one way on, to the page where it is
  joined (`/pricing`, as from today's page). With several plans, each is said
  with its price and what it opens. With none on sale, that is said.
-->
<script lang="ts">
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { yearSaving } from '$lib/for-you/yours';
  import type { OpenedMembership } from '$lib/membership/opened.svelte';
  import { headLine } from '$lib/membership/plan';
  import type { PlaceSets } from '$lib/org-copy/place-sets';
  import type { SubscriptionTier } from '$lib/types';
  import { formatPriceSaid } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import { capital } from '../say';
  import { freeCount, heldOf, opensReads } from './opens';
  import Opens from './Opens.svelte';
  import Quiet from './Quiet.svelte';

  interface Props {
    opened: OpenedMembership;
    sets: PlaceSets;
    org: { id: string; slug: string; name: string };
    id: string;
  }

  const { opened, sets, org, id }: Props = $props();
  const uid = $props.id();

  const plans = $derived([...opened.tiers].sort((a, b) => a.priceMonthly - b.priceMonthly));
  /** The one there is to speak of. */
  const only = $derived(plans.length === 1 ? (plans[0] ?? null) : null);
  const reads = $derived(opensReads(sets));
  const notYet = $derived(headLine(opened.plan, opened.bought.length > 0));

  let by = $state<'month' | 'year'>('month');

  /** The large price, and the other one beside it. */
  function priceOf(tier: SubscriptionTier) {
    const saving = yearSaving(tier.priceMonthly, tier.priceAnnual);
    const percent = String(saving?.percent ?? 0);
    if (by === 'year') {
      return {
        sum: formatPriceSaid(tier.priceAnnual),
        each: m.drawn_mb_offer_a_year(),
        or: saving
          ? m.drawn_mb_offer_as_month({ month: formatPriceSaid(Math.round(tier.priceAnnual / 12)), percent })
          : '',
      };
    }
    const year = formatPriceSaid(tier.priceAnnual);
    return {
      sum: formatPriceSaid(tier.priceMonthly),
      each: m.drawn_mb_offer_a_month(),
      or: !tier.priceAnnual
        ? ''
        : saving
          ? m.drawn_mb_offer_or_year({ year, percent })
          : m.drawn_mb_offer_or_year_plain({ year }),
    };
  }

  function costOf(tier: SubscriptionTier): string {
    const month = formatPriceSaid(tier.priceMonthly);
    return tier.priceAnnual
      ? m.membership_offer_prices({ month, year: formatPriceSaid(tier.priceAnnual) })
      : m.membership_offer_prices_month({ month });
  }
</script>

{#snippet beside()}
  <Awaits value={reads}>
    {#snippet waiting()}
      <p class="mb__s">{notYet}</p>
      <p class="mb__s" aria-hidden="true"><Skeleton words={46} /></p>
    {/snippet}
    {#snippet children({ catalogue, standing })}
      {@const free = freeCount(catalogue)}
      {#if standing?.ok && standing.value.team}
        <p class="mb__s">{m.drawn_you_team()} {m.drawn_you_team_line()}</p>
      {:else}
        <p class="mb__s">{notYet}</p>
        {#if free}<p class="mb__s">{free === 1 ? m.drawn_mb_offer_open_one() : m.drawn_mb_offer_open({ count: String(free) })}</p>{/if}
      {/if}
    {/snippet}
  </Awaits>
{/snippet}

{#each only ? [only] : [] as tier (tier.id)}
  {@const price = priceOf(tier)}
  <div class="mb__offer">
    <header class="dr-top">
      <h1>{tier.name}</h1>
      <Awaits value={reads}>
        {#snippet waiting()}<p class="mb__say" aria-hidden="true"><Skeleton words={52} /></p>{/snippet}
        {#snippet children({ catalogue })}
          {@const held = heldOf(catalogue, tier.id)}
          {#if held}<p class="mb__say">{m.drawn_mb_opens_say({ held: capital(held) })}</p>{/if}
        {/snippet}
      </Awaits>
      {@render beside()}
    </header>
    <div class="mb__buy">
      <div aria-live="polite">
        <p class="mb__sum"><b>{price.sum}</b> {price.each}</p>
        {#if price.or}<p class="mb__or">{price.or}</p>{/if}
      </div>
      {#if tier.priceAnnual}
        <fieldset>
          <legend class="hid">{m.drawn_mb_offer_by()}</legend>
          <label><input type="radio" name="{uid}-by" value="month" bind:group={by} /><span class="ink-under">{m.drawn_mb_offer_month()}</span></label>
          <label><input type="radio" name="{uid}-by" value="year" bind:group={by} /><span class="ink-under">{m.drawn_mb_offer_year()}</span></label>
        </fieldset>
      {/if}
      <a class="dr-btn" href={by === 'year' ? '/pricing?billingInterval=year' : '/pricing'}>{m.membership_become()}</a>
      <p class="mb__fine">{by === 'year' ? m.drawn_mb_offer_renews_year() : m.drawn_mb_offer_renews_month()}</p>
    </div>
    <Opens {id} {sets} {org} {tier} would />
  </div>
{:else}
  <header class="dr-top">
    <h1>{m.membership_title_none()}</h1>
    {#if plans.length === 0}<p class="mb__say">{m.membership_offer_none({ org: org.name })}</p>{/if}
    {@render beside()}
  </header>
  {#if plans.length > 0}
    <div class="mb__lines" {id}>
      {#each plans as tier (tier.id)}
        <Quiet id="{uid}-{tier.id}" title={tier.name}>
          <p><b>{costOf(tier)}.</b></p>
          <Awaits value={reads}>
            {#snippet waiting()}<p aria-hidden="true"><Skeleton words={40} /></p>{/snippet}
            {#snippet children({ catalogue })}
              {@const held = heldOf(catalogue, tier.id)}
              {#if held}<p>{m.drawn_mb_offer_opens({ held })}</p>{/if}
            {/snippet}
          </Awaits>
        </Quiet>
      {/each}
      <a class="dr-btn" href="/pricing">{m.drawn_mb_offer_see()}</a>
    </div>
  {/if}
{/each}
