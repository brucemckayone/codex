<!--
  @component Every other way in, for somebody who does not want to stay yet:
  free, one at a time, a portal to keep, and back to the price. A way the
  space does not have, or that was not read, is not there.

  A portal has its price here only when it is known that they do not have it.
  Until then, and where what is theirs was not read, the way stands without
  one; and where every one is theirs already, it is not there.
-->
<script lang="ts">
  import { page } from '$app/state';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import type { SubscriptionTier } from '$lib/types';
  import { formatPriceSaid } from '$lib/utils/format';
  import { buildJourneyUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import Join from '../visit/Join.svelte';
  import { doors } from '../visit/places';
  import type { PlansRead } from './read';
  import { portalsForSale, type Theirs } from './holds';
  import { fromPrice, portalsSold } from './words';

  interface Props {
    /** The plan the page is about. */
    tier: SubscriptionTier | null;
    portals: PlansRead['portals'];
    theirs: Promise<Theirs>;
    org: PlansRead['org'];
    signedIn: boolean;
    /** They are in the space already: joining is not offered again. */
    inside: boolean;
  }

  const { tier, portals, theirs, org, signedIn, inside }: Props = $props();
  const uid = $props.id();
  /**
   * Where joining free comes back to: this page, without a plan that may stand
   * in its address (`?tierId=`). With it, coming back signed in opens that
   * plan's checkout, and they asked to join free.
   */
  const joinFrom = $derived.by(() => {
    const params = new URLSearchParams(page.url.search);
    params.delete('tierId');
    params.delete('billingInterval');
    return { pathname: page.url.pathname, search: params.size > 0 ? `?${params}` : '' };
  });
  /** As many as stand under a way by name; the rest are where it leads. */
  const NAMED = 3;
</script>

<!-- `sold`: what may be sold to them; null where that is not known. -->
{#snippet keep(sold: ReturnType<typeof portalsForSale>)}
  {#if !sold || sold.length > 0}
    <div data-way="portal">
      <i class="pn-plant" data-plant="portal" aria-hidden="true"></i>
      <h3>{(sold && fromPrice(sold)) ?? m.drawn_front_keep_head()}</h3>
      <p>{m.drawn_plans_keep_say()}</p>
      {#if sold}
        <ul>
          {#each sold.slice(0, NAMED) as portal (portal.pageId)}
            <li>
              <a href={buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface: 'sales' })}>{portal.title}</a>
              <span>{formatPriceSaid(portal.priceCents)}</span>
            </li>
          {/each}
        </ul>
      {/if}
      <a class="pn-btn" href="/explore#portals">{m.drawn_plans_keep_go()}</a>
    </div>
  {/if}
{/snippet}

<section class="pn-ways dr-wrap" aria-labelledby="{uid}-h">
  <h2 id="{uid}-h">{m.drawn_plans_not_yet()}</h2>
  <div class="pn-four">
    {#if !inside}
      <div>
        <i class="pn-plant" data-plant="free" aria-hidden="true"></i>
        <h3>{m.drawn_plans_free()}</h3>
        <p>{m.drawn_plans_free_say()}</p>
        <Join orgId={org.id} {signedIn} href={doors(joinFrom).join} class="pn-btn" />
      </div>
    {/if}
    <div>
      <i class="pn-plant" data-plant="one" aria-hidden="true"></i>
      <h3>{m.drawn_plans_look()}</h3>
      <p>{m.drawn_plans_look_say()}</p>
      <a class="pn-btn" href="/explore">{m.drawn_plans_look_go()}</a>
    </div>
    <Awaits value={portals}>
      {#snippet children(all)}
        {#if portalsSold(all).length > 0}
          <Awaits value={theirs}>
            {#snippet waiting()}{@render keep(null)}{/snippet}
            {#snippet children(held)}{@render keep(portalsForSale(all, held))}{/snippet}
          </Awaits>
        {/if}
      {/snippet}
    </Awaits>
    {#if tier}
      <div>
        <i class="pn-plant" data-plant="stay" aria-hidden="true"></i>
        <h3>{m.drawn_plans_a_month({ price: formatPriceSaid(tier.priceMonthly) })}</h3>
        <p>{m.drawn_plans_a_month_say({ plan: tier.name })}</p>
        <a class="pn-btn" href="#price">{m.drawn_plans_back()}</a>
      </div>
    {/if}
  </div>
</section>
