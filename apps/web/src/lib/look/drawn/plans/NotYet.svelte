<!--
  @component Every other way in, for somebody who does not want to stay yet:
  free, one at a time, a portal to keep, and back to the price. A way the
  space does not have, or that was not read, is not there.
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
  import { fromPrice, portalsSold } from './words';

  interface Props {
    /** The plan the page is about. */
    tier: SubscriptionTier | null;
    portals: PlansRead['portals'];
    org: PlansRead['org'];
    signedIn: boolean;
    /** They are in the space already: joining is not offered again. */
    inside: boolean;
  }

  const { tier, portals, org, signedIn, inside }: Props = $props();
  const uid = $props.id();
  /** As many as stand under a way by name; the rest are where it leads. */
  const NAMED = 3;
</script>

<section class="pn-ways dr-wrap" aria-labelledby="{uid}-h">
  <h2 id="{uid}-h">{m.drawn_plans_not_yet()}</h2>
  <div class="pn-four">
    {#if !inside}
      <div>
        <i class="pn-plant" data-plant="free" aria-hidden="true"></i>
        <h3>{m.drawn_plans_free()}</h3>
        <p>{m.drawn_plans_free_say()}</p>
        <Join orgId={org.id} {signedIn} href={doors(page.url).join} class="pn-btn" />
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
        {@const sold = portalsSold(all)}
        {@const from = fromPrice(sold)}
        {#if from}
          <div>
            <i class="pn-plant" data-plant="portal" aria-hidden="true"></i>
            <h3>{from}</h3>
            <p>{m.drawn_plans_keep_say()}</p>
            <ul>
              {#each sold.slice(0, NAMED) as portal (portal.pageId)}
                <li>
                  <a href={buildJourneyUrl(page.url, { slug: portal.slug, id: portal.pageId }, { surface: 'sales' })}>{portal.title}</a>
                  <span>{formatPriceSaid(portal.priceCents)}</span>
                </li>
              {/each}
            </ul>
            <a class="pn-btn" href="/explore#portals">{m.drawn_plans_keep_go()}</a>
          </div>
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
