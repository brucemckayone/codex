<!--
  @component What somebody might open that night, that week or that month: one
  thing the plan has, by its own card. It is read after the page, and where it
  is not there or not known, nothing is said of it.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { Skeleton } from '$lib/components/ui/Skeleton';
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import { forYouPieceOf } from '$lib/org-copy/views/for-you';
  import PortalCard from '../explore/PortalCard.svelte';
  import Card from '../parts/Card.svelte';
  import { cardOf, pieceHref } from '../piece';
  import type { PlanGives } from './holds';

  interface Props {
    given: Promise<PlanGives | null>;
    when: 'night' | 'week' | 'month';
    org: { slug: string };
  }

  const { given, when, org }: Props = $props();
  const SIZES = '(max-width: 43.75rem) 90vw, 24rem';
</script>

<Awaits value={given}>
  {#snippet waiting()}
    <div class="pn-first cd cd--wide" aria-hidden="true">
      <span class="ink-edge cd__p"><Skeleton width="100%" height="100%" /></span>
      <div class="cd__t"><Skeleton words={18} /></div>
      <span class="cd__m"><Skeleton words={13} /></span>
    </div>
  {/snippet}
  {#snippet children(gives)}
    {#if when === 'month'}
      {#each gives?.month ? [gives.month] : [] as portal (portal.pageId)}
        <div class="pn-first"><PortalCard door={{ portal, mine: null, how: null }} /></div>
      {/each}
    {:else}
      {#each gives?.[when] ? [forYouPieceOf(gives[when])] : [] as piece (piece.id)}
        <div class="pn-first"><Card {...cardOf(piece)} href={pieceHref(page.url, piece, org.slug)} sizes={SIZES} /></div>
      {/each}
    {/if}
  {/snippet}
</Awaits>
