<!--
  @component What stands after the page in the drawn frame: on a phone the
  dock with Search, on a computer the bar at the foot with the page's parts,
  what is playing, and Search. The page runs on behind both, and both draw in
  as it is scrolled (`draw-in.svelte.ts`).

  It reads what today's frame reads: the page's tools (`claimBarTools`), the
  one player, and the page's one banner (`DockBanner`), so a page works in it
  whether or not it is drawn yet.
-->
<script lang="ts">
  import type { SavedItem } from '@codex/access';
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { useLiveQuery } from '$lib/collections';
  import { loadSavedFromServer, savedCollection } from '$lib/collections/saved';
  import {
    barShowsBanner,
    claimBarBanner,
    currentDockBanner,
    DockBanner,
    dockShowsBanner,
  } from '$lib/components/layout/DockBanner';
  import { type BarJump, barTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
  import { leadsTo, markedUrl, pressedUrl } from '$lib/components/layout/marked-url';
  import { savedHere } from '$lib/components/layout/NavBadge';
  import { sidePanelShown } from '$lib/components/layout/SidePanelPage/side-panel.svelte';
  import { player } from '$lib/components/player/global-player.svelte';
  import { usePaymentsDue } from '$lib/membership/payments-due.svelte';
  import { freshSaved } from '$lib/piece/piece-page';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Docked from '../player/Docked.svelte';
  import Bar from './Bar.svelte';
  import BrowserBar from './BrowserBar.svelte';
  import Dock from './Dock.svelte';
  import { drawIn } from './draw-in.svelte';
  import { nearEnd } from './near-end';
  import { hasChoice, kindParts, pageParts, partsOf } from './parts';

  interface Props {
    orgId: string;
    onSearch: () => void;
    /** A page that covers the frame on a phone (a piece): no dock, no lone Search. */
    covered?: boolean;
  }

  const { orgId, onSearch, covered = false }: Props = $props();

  let foot = $state<HTMLElement | null>(null);
  claimBarBanner();

  // ── The parts ──
  const tools = $derived(barTools());
  // From the press, not the load: what they pressed is marked at once.
  function marked(jump: BarJump): boolean {
    const to = pressedUrl();
    const pressed = to && tools?.jumps.find((one) => one.href && leadsTo(one.href, to));
    return pressed ? pressed === jump : tools?.current === jump.target;
  }
  const kinds = $derived(kindParts(markedUrl()));
  const parts = $derived(partsOf(kinds, tools ? pageParts(tools, marked) : []));
  const searchLabel = $derived(tools?.searchLabel ?? m.sidebar_search());

  // ── What is in the slot: what plays before a page's own banner ──
  const docked = $derived(player.docked);
  const narrow = $derived(player.frame.narrow);
  const banner = $derived(
    !docked && (barShowsBanner() || dockShowsBanner()) ? currentDockBanner() : null
  );
  const song = $derived(docked || banner !== null);
  /** The kinds stand on the phone's dock, unless a banner has their place. */
  const row = $derived(kinds.length > 0 && !banner && !covered);
  const shown = $derived(song || hasChoice(parts));

  // ── The two dots ──
  const savedQuery = savedCollection
    ? useLiveQuery((q) => q.from({ saved: savedCollection }), undefined, { ssrData: [] as SavedItem[] })
    : null;
  const saved = $derived(savedHere((savedQuery?.data ?? []) as SavedItem[], orgId));
  const payments = usePaymentsDue(() => orgId);
  onMount(() => {
    if ((savedCollection?.state.size ?? 0) === 0 && freshSaved()) void loadSavedFromServer();
  });

  // ── Drawing in ──
  onMount(() => {
    const wide = matchMedia('(min-width: 64rem)');
    return drawIn.listen(() => (wide.matches ? shown : !covered));
  });
  // A new page begins open.
  afterNavigate(() => drawIn.open());

  // A client-only mark: awake, its handlers live (an end-to-end test waits for it).
  let ready = $state(false);
  $effect(() => {
    ready = true;
  });
</script>

{#snippet slot()}
  {#if docked}
    <Docked variant={!narrow ? 'bar' : row && !drawIn.small ? 'seg' : 'slot'} compact={narrow && drawIn.small} />
  {/if}
  <!-- An each of one, never {#if banner}: see DockBannerHost. -->
  {#each banner ? [banner] : [] as offer (offer.id)}
    <DockBanner {offer} compact={narrow && drawIn.small} />
  {/each}
{/snippet}

<BrowserBar />

<!-- Where the page ends: its land is fetched as this comes near. -->
<i class="dr-end" aria-hidden="true" {@attach nearEnd}></i>

<div
  class="dr-foot"
  data-bar={shown ? '' : undefined}
  data-kinds={row ? '' : undefined}
  data-song={song ? '' : undefined}
  data-small={drawIn.small ? '' : undefined}
  data-covered={covered ? '' : undefined}
  data-ready={ready ? '' : undefined}
  data-pane={sidePanelShown() || (player.piece && player.upNext) ? '' : undefined}
  bind:this={foot}
  onfocusin={drawIn.onfocusin}
  {@attach drawIn.follow}
>
  <div class="dr-act">
    <Bar {foot} {parts} {row} {song} {slot} label={tools?.label ?? m.frame_kinds()} />
    {#if !covered}
      <button
        type="button"
        class="dr-act__find"
        data-seek="bar"
        aria-label={searchLabel}
        title="{searchLabel}  /"
        onclick={onSearch}
      >
        <Icon name="search" />
      </button>
    {/if}
  </div>
  {#if !covered}
    <Dock {onSearch} {searchLabel} {saved} due={payments.due.length > 0} />
  {/if}
</div>
