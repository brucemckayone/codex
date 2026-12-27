<!-- @component The plans that are not in the middle, one to a line: its name, its words, its price, and what to do about it. -->
<script lang="ts">
  import { planState } from '$lib/pricing/plan-state';
  import type { SubscriptionTier } from '$lib/types';
  import * as m from '$paraglide/messages';
  import Act from './Act.svelte';
  import Has from './Has.svelte';
  import type { Till } from './props';
  import type { ForPiece } from './read';
  import { actWords, bothPrices, standsWords, theirPrice } from './words';

  interface Props {
    /** The plans that are not in the heart. */
    others: readonly SubscriptionTier[];
    tiers: readonly SubscriptionTier[];
    till: Till;
    piece: Promise<ForPiece | null>;
  }

  const { others, tiers, till, piece }: Props = $props();
  const uid = $props.id();
  /** One of them can be moved to now: not while theirs has to be put right first. */
  const canMove = $derived(
    !till.standing.loadError &&
      others.some((tier) => {
        const words = actWords(planState(tier, tiers, till.standing, till.by), tier.name, till.by, false, till.standing.disputed);
        return !!words && 'press' in words;
      })
  );
</script>

<section class="pn-others dr-wrap" aria-labelledby="{uid}-h">
  <h2 id="{uid}-h">{m.drawn_plans_others()}</h2>
  {#if canMove}<p class="pn-lead">{m.drawn_plans_others_say()}</p>{/if}
  <ul>
    {#each others as tier (tier.id)}
      {@const stands = planState(tier, tiers, till.standing, till.by)}
      {@const price = stands.current ? theirPrice(till.standing) : bothPrices(tier)}
      {@const word = standsWords(stands, till.standing.periodEnd)}
      <li data-plan={tier.id}>
        <div>
          <h3>{tier.name}</h3>
          {#if word}<p class="pn-stands" data-testid={stands.label === 'moving' ? 'tier-move-badge' : 'tier-status-badge'} data-status={stands.label}>{word}</p>{/if}
          {#if tier.description}<p>{tier.description}</p>{/if}
          <Has {piece} tierId={tier.id} />
        </div>
        <div class="pn-others__a">
          {#if price}<p><b>{price}</b></p>{/if}
          {#if !till.standing.loadError}<Act {tier} {stands} {till} only={false} />{/if}
        </div>
      </li>
    {/each}
  </ul>
</section>
