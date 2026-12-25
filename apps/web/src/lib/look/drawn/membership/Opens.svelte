<!--
  @component What a plan opens, as the pictures themselves: its portals, then
  its films, recordings and reads. The exact list and never "everything".
  A long one shows its first twelve, and the rest at a press.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import type { ForYouPortal } from '$lib/for-you/types';
  import type { PlaceSets } from '$lib/org-copy/place-sets';
  import { accessOf } from '$lib/org-copy/views/common';
  import { forYouPieceOf } from '$lib/org-copy/views/for-you';
  import { formatPriceSaid } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import PortalCard from '../explore/PortalCard.svelte';
  import Card from '../parts/Card.svelte';
  import CardMenu from '../parts/CardMenu.svelte';
  import Failed from '../parts/Failed.svelte';
  import { cardOf, choicesFor, pieceHref } from '../piece';
  import { planHolds } from '../plan-holds';
  import { memberLead, opensReads, theirPortals } from './opens';

  interface Props {
    sets: PlaceSets;
    tier: { id: string; name: string };
    org: { id: string; slug: string };
    /** To somebody who is not on it: what it would open. */
    would?: boolean;
    id: string;
  }

  const { sets, tier, org, would = false, id }: Props = $props();

  const SHOWN = 12;
  let all = $state(false);

  const reads = $derived(opensReads(sets));
  let yours = $state.raw<ForYouPortal[]>([]);
  $effect(() => {
    let gone = false;
    void theirPortals(sets).then((portals) => {
      if (!gone) yours = portals;
    });
    return () => {
      gone = true;
    };
  });
  /** Every one of them comes with it: only the other way to have it is worth saying. */
  const orKeep = (cents: number | null | undefined) =>
    cents ? m.drawn_mb_or_keep({ price: formatPriceSaid(cents) }) : null;
</script>

<section {id} aria-labelledby="{id}-h">
  <h2 class="mb__h" id="{id}-h" tabindex="-1">{would ? m.drawn_mb_opens_would() : m.drawn_mb_opens()}</h2>
  <Awaits value={reads}>
    {#snippet waiting()}
      <div class="dr-wait" aria-hidden="true">
        {#if !would}<p class="mb__s"><Skeleton words={110} /></p>{/if}
        <ul class="mb__all">
          {#each { length: 8 }, i (i)}
            <li>
              <div class="cd cd--wide">
                <span class="ink-edge cd__p"><Skeleton width="100%" height="100%" order={i} /></span>
                <div class="cd__t"><Skeleton words={i % 4 === 1 ? 30 : 17} order={i} /></div>
                <span class="cd__m"><Skeleton words={13} order={i} /></span>
              </div>
            </li>
          {/each}
        </ul>
      </div>
    {/snippet}
    {#snippet children({ catalogue, standing })}
      {@const holds = planHolds(catalogue, tier.id)}
      {@const access = accessOf(standing)}
      {#if !holds}
        <Failed say={would ? m.drawn_mb_opens_failed_would() : m.drawn_mb_opens_failed()} />
      {:else if holds.portals.length + holds.pieces.length === 0}
        <p class="mb__s">{m.drawn_mb_opens_none({ tier: tier.name })}</p>
      {:else}
        {@const lead = would ? '' : memberLead(catalogue, tier.id)}
        {@const total = holds.portals.length + holds.pieces.length}
        {@const room = all ? total : SHOWN}
        {#if lead}<p class="mb__s">{lead}</p>{/if}
        <ul class="mb__all" id="{id}-all">
          {#each holds.portals.slice(0, room) as portal (portal.pageId)}
            <li>
              <PortalCard door={{ portal, mine: yours.find((one) => one.pageId === portal.pageId) ?? null, how: orKeep(portal.priceCents) }} />
            </li>
          {/each}
          {#each holds.pieces.slice(0, Math.max(0, room - holds.portals.length)) as piece (piece.id)}
            {@const row = forYouPieceOf(piece)}
            {@const href = pieceHref(page.url, row, org.slug)}
            <li>
              <Card
                {...cardOf(row)}
                {href}
                how={piece.isPurchasable ? orKeep(piece.priceCents) : null}
                sizes="(max-width: 47.99rem) 46vw, 20rem"
              >
                {#snippet menu()}
                  <CardMenu title={piece.title} of={() => choicesFor(row, href, org, access)} />
                {/snippet}
              </Card>
            </li>
          {/each}
        </ul>
        {#if total > SHOWN}
          <button type="button" class="mb__q ink-under mb__rest" aria-expanded={all} aria-controls="{id}-all" onclick={() => (all = !all)}>
            {all ? m.membership_rc_fewer() : m.drawn_filter_more({ count: String(total - SHOWN) })}
          </button>
        {/if}
      {/if}
    {/snippet}
  </Awaits>
</section>
