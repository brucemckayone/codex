<!--
  @component The middle of the tree: one plan, its price by the month or the
  year, and the one thing to do about it. With several, their names stand over
  the price and one is shown at a time; the rest are in the list under it, so
  nothing of a plan is only behind a press.
-->
<script lang="ts">
  import { planState } from '$lib/pricing/plan-state';
  import type { BillingInterval } from '$lib/pricing/offer';
  import type { SubscriptionTier } from '$lib/types';
  import * as m from '$paraglide/messages';
  import Failed from '../parts/Failed.svelte';
  import Act from './Act.svelte';
  import Has from './Has.svelte';
  import Prices from './Prices.svelte';
  import type { Till } from './props';
  import type { ForPiece } from './read';
  import Refused from './Refused.svelte';
  import { priceHere, standsWords, theirPrice } from './words';

  interface Props {
    tier: SubscriptionTier;
    tiers: readonly SubscriptionTier[];
    till: Till;
    org: string;
    piece: Promise<ForPiece | null>;
    onby: (by: BillingInterval) => void;
    onchoose: (id: string) => void;
    root?: HTMLElement;
  }

  let { tier, tiers, till, org, piece, onby, onchoose, root = $bindable() }: Props = $props();
  const uid = $props.id();

  const only = $derived(tiers.length === 1);
  /** For `bind:group`, which keeps a plan pressed before the scripts were there (`checked` would not). */
  const which = {
    get id() {
      return tier.id;
    },
    set id(id) {
      onchoose(id);
    },
  };
  const stands = $derived(planState(tier, tiers, till.standing, till.by));
  const word = $derived(standsWords(stands, till.standing.periodEnd));
  const price = $derived(priceHere(tier, till.by, stands, till.standing));
  /** Theirs, shown by the way they do not pay: what they do pay is said beside it. */
  const theirs = $derived(
    stands.current && !stands.move && till.by !== till.standing.billingInterval ? theirPrice(till.standing) : null
  );
  /** Theirs cannot be changed until it is put right, so the other way to pay is not held out. */
  const stuck = $derived(!!till.standing.tierId && (till.standing.disputed || till.standing.effective !== 'active'));
  /** A refusal is said under its own plan and price, or under any when its plan is no longer sold. */
  const refusedHere = $derived(
    till.checkout.refusedPlan === tier.id || !tiers.some(({ id }) => id === till.checkout.refusedPlan)
  );
  const byYear = $derived(tiers.some((one) => one.priceAnnual > 0));
</script>

<section class="pn-heart" id="price" aria-labelledby="{uid}-h" bind:this={root}>
  <div class="pn-heart__in">
    {#if !only}
      <fieldset class="pn-which">
        <legend class="hid">{m.drawn_plans_which()}</legend>
        {#each tiers as one (one.id)}
          <label>
            <input type="radio" name="{uid}-plan" value={one.id} bind:group={which.id} />
            <span class="ink-under">{one.name}</span>
          </label>
        {/each}
      </fieldset>
    {/if}
    <h2 id="{uid}-h">{m.drawn_plans_what({ plan: tier.name, org })}</h2>
    {#if word && !(theirs && stands.label === 'active')}<p class="pn-stands" data-testid={stands.label === 'moving' ? 'tier-move-badge' : 'tier-status-badge'} data-status={stands.label}>{word}</p>{/if}
    {#if theirs}<p class="pn-stands">{m.drawn_plans_you_pay({ price: theirs })}</p>{/if}
    {#if price}<p class="pn-price" aria-live="polite"><b style:--pn-n={price.sum.length}>{price.sum}</b> <span class={byYear ? 'hid' : undefined}>{price.per}</span></p>{/if}
    {#if byYear}<Prices by={till.by} {onby} />{/if}
    {#if till.standing.loadError}
      <Failed say={m.drawn_plans_unknown()} />
    {:else}
      <div class="pn-act"><Act {tier} {stands} {till} {only} main /></div>
    {/if}
    {#if till.standing.disputed}<p class="pn-or">{m.drawn_plans_disputed()}</p>{/if}
    {#if refusedHere}<Refused checkout={till.checkout} />{/if}
    {#if price?.or && !stuck}<p class="pn-or">{price.or}</p>{/if}
    <Has {piece} tierId={tier.id} />
    {#if tier.description}<p class="pn-desc">{tier.description}</p>{/if}
    {#if !only && tier.isRecommended && !stands.current}<p class="pn-or">{m.drawn_plans_first({ org })}</p>{/if}
    {#if !till.standing.tierId}<p class="pn-or">{m.drawn_plans_promise()}</p>{/if}
  </div>
</section>
