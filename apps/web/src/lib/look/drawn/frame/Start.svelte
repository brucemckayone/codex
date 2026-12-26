<!--
  @component What stands before the page in the drawn frame: the panel (a
  computer), and the top bar with its Menu (a phone). `End` is what stands
  after it. The org layout draws both, in place
  of today's sidebar and top bar, for someone inside.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { SidebarFold } from '$lib/components/layout/SidebarRail/sidebar-fold';
  import type { SidebarPortal } from '$lib/components/layout/SidebarRail/sidebar-lists';
  import { usePaymentsDue } from '$lib/membership/payments-due.svelte';
  import type { LayoutUser, SubscriptionTier } from '$lib/types';
  import { drawMoves } from '../move/while-it-stands';
  import { watchSteps } from '../parts/step.svelte';
  import Menu from './Menu.svelte';
  import Panel from './Panel.svelte';
  import TopBar from './TopBar.svelte';

  interface Props {
    org: { id: string; name: string };
    user: LayoutUser | null;
    portals?: Promise<SidebarPortal[] | null>;
    plans?: Promise<{ tiers: readonly SubscriptionTier[] }>;
    /** The space sells a membership. */
    membership?: boolean;
    fold: SidebarFold;
    onFoldChange: (fold: SidebarFold) => void;
    onSearch: () => void;
    menuOpen: boolean;
    onMenuChange: (open: boolean) => void;
    onleave: () => void;
    /** A page that covers the frame on a phone (a piece): no top bar. */
    covered?: boolean;
  }

  const {
    org,
    user,
    portals,
    plans,
    membership = true,
    fold,
    onFoldChange,
    onSearch,
    menuOpen,
    onMenuChange,
    onleave,
    covered = false,
  }: Props = $props();

  const menuId = $props.id();
  const payments = usePaymentsDue(() => org.id);

  // While this stands, the look draws the moves between the pages.
  onMount(drawMoves);
  // And whatever is raised over a page takes its step back before they go on.
  watchSteps();
</script>

<Panel {org} {user} {portals} {fold} {onFoldChange} {onSearch} {membership} />
{#if !covered}
  <TopBar {org} menu={menuId} open={menuOpen} onMenu={() => onMenuChange(true)} due={payments.due.length} />
{/if}
<Menu
  id={menuId}
  {org}
  {user}
  open={menuOpen}
  onOpenChange={onMenuChange}
  {onleave}
  {plans}
  {membership}
  due={payments.due.length > 0}
/>
