<!--
  @component The panel at the side, on a computer (from 1024): the mark, the
  places, their portals, History, and at its foot Membership, their name and
  the light.

  It folds to signs, and remembers it: the same cookie and the same two widths
  as today's sidebar, so the first HTML already has the width it was left at.
  Folded, a pointer that rests on it or a Tab into it opens it over the page.
  What is hidden while it is folded goes by the panel's own width (a container
  query in `styles/frame.css`), so the server's paint needs no script for it.
-->
<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { page } from '$app/state';
  import {
    type SidebarFold,
    withBandFolded,
  } from '$lib/components/layout/SidebarRail/sidebar-fold';
  import type { SidebarPortal } from '$lib/components/layout/SidebarRail/sidebar-lists';
  import { markedUrl } from '$lib/components/layout/marked-url';
  import { dueBadgeLabel } from '$lib/membership/payment-due';
  import { usePaymentsDue } from '$lib/membership/payments-due.svelte';
  import type { LayoutUser } from '$lib/types';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { useStudioAccess } from '$lib/utils/studio-access.svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Dot from './Dot.svelte';
  import Mark from './Mark.svelte';
  import PanelHistory from './PanelHistory.svelte';
  import PanelPortals from './PanelPortals.svelte';
  import { drawnPlaces, placeAt } from './places';
  import { isTyping, rove } from './rove';
  import ThemeButton from './ThemeButton.svelte';

  interface Props {
    org: { id: string; name: string };
    user: LayoutUser | null;
    portals?: Promise<SidebarPortal[] | null>;
    fold: SidebarFold;
    onFoldChange: (fold: SidebarFold) => void;
    onSearch: () => void;
    /** The space sells a membership. */
    membership?: boolean;
  }

  const { org, user, portals, fold, onFoldChange, onSearch, membership = true }: Props = $props();

  const uid = $props.id();
  // --breakpoint-lg and --breakpoint-xl: where the panel shows, and its wide band.
  const shown = new MediaQuery('(min-width: 64rem)', false);
  const wide = new MediaQuery('(min-width: 80rem)', false);
  const folded = $derived(wide.current ? fold.wide : fold.narrow);

  // ── Open over the page, while it is folded ──
  let over = $state(false);
  let timer = 0;
  function peek(next: boolean) {
    clearTimeout(timer);
    if (!folded) return;
    timer = window.setTimeout(() => (over = next), next ? 180 : 60);
  }
  $effect(() => () => clearTimeout(timer));

  function setFolded(next: boolean) {
    clearTimeout(timer);
    over = false;
    onFoldChange(withBandFolded(fold, wide.current ? 'wide' : 'narrow', next));
  }

  const foldLabel = $derived(folded ? m.frame_keep_sidebar_open() : m.frame_fold_sidebar());

  function onfocusin(event: FocusEvent) {
    if (event.target instanceof Element && event.target.matches(':focus-visible')) peek(true);
  }
  function onfocusout(event: FocusEvent & { currentTarget: HTMLElement }) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    if (!event.currentTarget.matches(':hover')) peek(false);
  }
  function onpointerleave(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (!event.currentTarget.querySelector(':focus-visible')) peek(false);
  }

  /** `[` folds it and opens it; Escape puts it away while it lies over the page. */
  function onkeydown(event: KeyboardEvent) {
    if (!shown.current) return;
    if (event.key === 'Escape') {
      over = false;
      return;
    }
    if (event.key !== '[' || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
    event.preventDefault();
    setFolded(!folded);
  }

  // A client-only mark: awake, its handlers live (an end-to-end test waits for it).
  let ready = $state(false);
  $effect(() => {
    ready = true;
  });

  // ── Where they are: from the press, before the next page has loaded ──
  const places = drawnPlaces();
  const path = $derived(markedUrl().pathname);
  const at = $derived(placeAt(places, path));
  const isAt = (href: string) => (path === href ? ('page' as const) : undefined);

  const payments = usePaymentsDue(() => org.id);
  const due = $derived(payments.due.length);
  const studio = useStudioAccess(() => ({ user, url: page.url }));
</script>

<svelte:window {onkeydown} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<nav
  class="dr-panel"
  id="{uid}-panel"
  aria-label={org.name}
  data-over={over && folded ? '' : undefined}
  data-ready={ready ? '' : undefined}
  onpointerenter={(event) => event.pointerType === 'mouse' && peek(true)}
  {onpointerleave}
  {onfocusin}
  {onfocusout}
  onkeydown={rove}
>
  <div class="dr-panel__in">
    <div class="dr-panel__top">
      <a class="dr-me" href="/"><Mark /><span>{org.name}</span></a>
      <button
        type="button"
        class="dr-panel__fold"
        aria-label={foldLabel}
        aria-expanded={!folded}
        aria-controls="{uid}-panel"
        aria-keyshortcuts="["
        title="{foldLabel}  ["
        onclick={() => setFolded(!folded)}
      >
        <Icon name="fold" />
      </button>
    </div>

    <ul class="dr-panel__places">
      <li>
        <button type="button" class="dr-panel__a" data-seek="panel" onclick={onSearch}>
          <Icon name="search" /><span class="ink-under">{m.sidebar_search()}</span>
        </button>
      </li>
      {#each places as place, i (place.href)}
        <li>
          <a class="dr-panel__a" href={place.href} aria-current={i === at ? 'page' : undefined}>
            <Icon name={place.icon} /><span class="ink-under">{place.label}</span>
          </a>
        </li>
      {/each}
    </ul>

    <div class="dr-panel__lists">
      {#if portals}<PanelPortals {portals} />{/if}
      <PanelHistory orgId={org.id} />
    </div>

    <div class="dr-panel__foot">
      {#if studio.canAccessStudio}
        <a class="dr-panel__a" href={studio.studioHref}><Icon name="studio" /><span class="ink-under">{m.nav_studio()}</span></a>
      {/if}
      {#if membership}
        <a class="dr-panel__a" href="/membership" aria-current={isAt('/membership')}>
          <Icon name="membership" /><span class="ink-under">{m.membership_title_none()}</span>
        </a>
      {/if}
      <div class="dr-panel__me">
        {#if user}
          <a class="dr-panel__a" href="/you" aria-current={isAt('/you')} aria-describedby={due > 0 ? `${uid}-due` : undefined}>
            {#if user.image}<img class="dr-panel__pic" src={getThumbnailUrl(user.image, 'sm')} alt="" />{:else}<Icon name="you" />{/if}
            <span class="ink-under">{user.name}</span>
          </a>
        {/if}
        {#each due > 0 ? [due] : [] as count (count)}
          <a class="dr-panel__due" href="/membership" aria-label={m.drawn_due()} title={m.drawn_due()}>
            <Dot kind="due" id="{uid}-due" label={dueBadgeLabel(count)} />
          </a>
        {/each}
        <ThemeButton quiet class="dr-panel__theme" />
      </div>
    </div>
  </div>
</nav>
