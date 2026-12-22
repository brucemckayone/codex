<!--
  @component MobileBottomNav

  The phone's dock (below 768px) on org and platform pages: an iOS 26-style
  glass capsule of icon tabs, a lens that moves to the current tab, and Search
  as its own button beside it. Scrolling down shrinks the capsule to one bubble
  holding the current tab's icon; scrolling up, reaching the top, a new page
  or tapping the bubble opens it again (Codex-r9ws7). The approved mock and its
  contrast readings: docs/handover/org-landing-sources/mobile-dock/ (variant D).

  FOOTPRINT. A --space-14 row --space-5 off the bottom (76px). ContentDetailView,
  BackToTop and the pricing and creators pages clear the dock by
  calc(var(--space-14) + var(--space-5)); keep the sum, or move them with it.
  A page banner (layout/DockBanner) rides --space-12 tall a --space-2 gap
  above it while the dock is open, and inside it once shrunk.

  The gap was --space-2, and on a phone with a home indicator the dock sat on
  it, its corners clipped by the screen's (owner, 2026-11-23). app.html has no
  viewport-fit=cover, so on iOS env(safe-area-inset-bottom) is 0 and the gap
  alone has to clear the indicator.
-->
<script lang="ts">
  import type { SavedItem } from '@codex/access';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { markedUrl } from '../marked-url';
  import { loadSavedFromServer, savedCollection } from '$lib/collections/saved';
  import { useLiveQuery } from '$lib/collections';
  import { NavBadge, savedHere } from '$lib/components/layout/NavBadge';
  import { dueBadgeLabel } from '$lib/membership/payment-due';
  import { usePaymentsDue } from '$lib/membership/payments-due.svelte';
  import { freshSaved } from '$lib/piece/piece-page';
  import {
    claimDockBanner,
    currentDockBanner,
    DockBanner,
    dockShowsBanner,
  } from '$lib/components/layout/DockBanner';
  import {
    barShowsKinds,
    currentKind,
    FRAME_KINDS,
    type FrameKind,
    kindHref,
  } from '$lib/components/layout/ActionBar/action-bar';
  import { MoreHorizontalIcon, SearchIcon } from '$lib/components/ui/Icon';
  import {
    getOrgInsideNav,
    getOrgMobileNav,
    isPlaceCurrent,
    PLATFORM_MOBILE_NAV,
  } from '$lib/config/navigation';
  import { RAIL_ICON_MAP } from '$lib/config/rail-icons';
  import NowPlaying from '$lib/components/player/NowPlaying.svelte';
  import { player } from '$lib/components/player/global-player.svelte';
  import * as m from '$paraglide/messages';

  interface Props {
    variant: 'platform' | 'org';
    onSearchClick: () => void;
    onMoreClick: () => void;
    /**
     * Someone inside the org (Codex-4mxee.4.4): For you, Browse, Portals and
     * Your library, with Search; Watch, Listen and Read in the slot on the
     * kinds' views; the frame's glass at 88%. The More tab goes: its links
     * move to You, in the phone's top bar (FrameTopBar), which opens the same
     * sheet.
     */
    inside?: boolean;
    /** The org someone is inside: Your library's dot counts its Saved. */
    orgId?: string | null;
  }

  const {
    variant,
    onSearchClick,
    onMoreClick,
    inside = false,
    orgId = null,
  }: Props = $props();

  /* YOUR LIBRARY'S DOT (Codex-4mxee.10.6; prototype H, kit/app.js `.ap-dot`):
     while something of this org's is saved, read live from the browser's
     Saved, so a save or an unsave anywhere moves it at once, with no
     polling. A device that holds no Saved yet (a first visit here) reads it
     once a visit, as the piece page does (`freshSaved`); after that the
     layouts' version check keeps it. Found by its meaning, never its place:
     `NavBadge`. */
  const savedQuery = savedCollection
    ? useLiveQuery((q) => q.from({ saved: savedCollection }), undefined, {
        ssrData: [] as SavedItem[],
      })
    : null;
  const savedShown = $derived(
    inside && savedHere((savedQuery?.data ?? []) as SavedItem[], orgId)
  );
  const savedBadgeId = $props.id();

  /* A FAILED PAYMENT'S DOT (Codex-4mxee.10.7; home-you U2): on the phone the
     dock has no You (it is in the top bar, FrameTopBar, which carries the
     dot), and the top bar slides away when the dock shrinks, so the shrunk
     dock's bubble carries it then. The bubble only opens the dock, so its
     dot says nothing to a screen reader (You does). Its own badge, found by
     its meaning: Your library's saved dot is never touched by it. */
  const payments = usePaymentsDue(() => (inside ? orgId : null));
  const payBadgeId = `${savedBadgeId}-pay`;

  onMount(() => {
    if (!inside || !orgId) return;
    if ((savedCollection?.state.size ?? 0) > 0) return;
    if (freshSaved()) void loadSavedFromServer();
  });

  const navItems = $derived(
    variant === 'platform'
      ? PLATFORM_MOBILE_NAV
      : inside
        ? getOrgInsideNav()
        : getOrgMobileNav()
  );
  /** The capsule's places: the tabs, and More for everyone not inside. */
  const places = $derived(navItems.length + (inside ? 0 : 1));

  // From the press, not the load (`marked-url.ts`): the marker sets off at once.
  function isActive(link: { href: string; match?: string | readonly string[] }): boolean {
    const pathname = markedUrl().pathname;
    if (inside) return isPlaceCurrent(link, pathname);
    const { href } = link;
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  }

  /** The current tab's index; -1 on a page that is no tab's (a content page). */
  const current = $derived(navItems.findIndex((item) => isActive(item)));

  /* WATCH, LISTEN AND READ IN THE SLOT (inside): on the places that browse,
     when no banner holds it. Offers keep the slot by priority, as today: a
     playing recording, a page's call to action or Subscribe wins it. */
  const kindsHere = $derived(inside && barShowsKinds(page.url.pathname));
  const currentKindHere = $derived(
    currentKind(markedUrl().pathname, markedUrl().searchParams)
  );
  const KIND_WORD: Record<FrameKind, () => string> = {
    video: m.frame_kind_watch,
    audio: m.frame_kind_listen,
    written: m.frame_kind_read,
  };

  // A client-only mark: hydrated, its handlers live (e2e waits for it).
  let ready = $state(false);
  $effect(() => {
    ready = true;
  });

  /* Which way the lens last moved, and how many moves it has made. The edge
     heading for the new tab is the FAST one, so the direction must reach the
     bar in the same update as the new index: an $effect runs after the DOM
     update, when the transition has already started with the old durations.
     The move count alternates the squash between two identical keyframes,
     which is what restarts a CSS animation; none plays before the first move. */
  let lastIndex = -1;
  let lastDir: 'left' | 'right' = 'right';
  let moves = 0;
  const lens = $derived.by(() => {
    if (current >= 0 && lastIndex >= 0 && current !== lastIndex) {
      lastDir = current > lastIndex ? 'right' : 'left';
      moves += 1;
    }
    if (current >= 0) lastIndex = current;
    return {
      // On a page that is no tab's the lens fades where it stands.
      index: Math.max(lastIndex, 0),
      dir: lastDir,
      squash: moves === 0 ? undefined : moves % 2 === 0 ? 'a' : 'b',
    };
  });

  const BubbleIcon = $derived(RAIL_ICON_MAP[navItems[Math.max(current, 0)].icon]);

  /* SHRINK ON SCROLL. It follows a RUN of scrolling in one direction, not
     each event, so a few pixels of jitter (a finger settling, iOS
     rubber-banding at either end) never flips it. Near the top it stays open. */
  const OPEN_NEAR_TOP_PX = 48;
  const SHRINK_AFTER_PX = 24;
  const OPEN_AFTER_PX = 12;

  /** The page the dock was shrunk on, so a new page opens it again. */
  let shrunkOn = $state<string | null>(null);
  const compact = $derived(shrunkOn === page.url.pathname);

  function setCompact(next: boolean) {
    shrunkOn = next ? page.url.pathname : null;
  }

  /* THE BANNER SLOT (dock-banner.svelte.ts). While mounted the dock shows the
     page's one banner below md: attached on top while open, inside the gap
     between the bubble and Search while shrunk (iOS's tab-bar accessory). */
  claimDockBanner(() => inside);
  /* THE PLAYER IN THE DOCK (Codex-4mxee.8.2; prototype H, pdock=fuse): the
     small player, docked, outranks every banner. On Watch, Listen and Read
     its cover and play join the kinds as one shape; elsewhere it holds the
     slot itself. Only the frame's dock (inside) hosts it. */
  const docked = $derived(inside && player.docked);
  const banner = $derived(docked ? null : dockShowsBanner() ? currentDockBanner() : null);

  let lastY = 0;
  let run = 0;

  function onScroll() {
    const y = window.scrollY;
    const dy = y - lastY;
    lastY = y;
    run = Math.sign(dy) === Math.sign(run) ? run + dy : dy;
    if (y < OPEN_NEAR_TOP_PX || run < -OPEN_AFTER_PX) setCompact(false);
    else if (run > SHRINK_AFTER_PX) setCompact(true);
  }
</script>

<svelte:window onscroll={onScroll} />

<div
  class="dock"
  data-compact={compact ? '' : undefined}
  data-inside={inside ? '' : undefined}
  data-ready={ready ? '' : undefined}
>
  <nav class="dock__nav" aria-label="Mobile navigation">
    <div
      class="dock__bar"
      data-dir={lens.dir}
      data-squash={lens.squash}
      data-no-current={current < 0 ? '' : undefined}
      style:--_n={places}
      style:--_i={lens.index}
    >
      <span class="dock__lens" aria-hidden="true"></span>
      {#each navItems as item, i (item.href)}
        {@const IconComponent = RAIL_ICON_MAP[item.icon]}
        {@const dotted = savedShown && item.href === '/library'}
        <a
          href={item.href}
          class="dock__tab"
          aria-label={item.label}
          aria-current={i === current ? 'page' : undefined}
          aria-describedby={dotted ? savedBadgeId : undefined}
          inert={compact}
        >
          <IconComponent size={24} />
          <!-- An each of one, never an {#if} child (async mode). -->
          {#each dotted ? [savedBadgeId] : [] as id (id)}
            <NavBadge badge="saved" {id} label={m.frame_badge_saved()} />
          {/each}
        </a>
      {/each}
      {#if !inside}
        <button
          type="button"
          class="dock__tab"
          onclick={onMoreClick}
          aria-label="More"
          inert={compact}
        >
          <MoreHorizontalIcon size={24} />
        </button>
      {/if}
      <button
        type="button"
        class="dock__bubble"
        onclick={() => setCompact(false)}
        aria-label="Show navigation"
        inert={!compact}
      >
        <BubbleIcon size={24} />
        <!-- An each of one, never an {#if} child (async mode). -->
        {#each payments.due.length > 0 ? [payBadgeId] : [] as id (id)}
          <NavBadge badge="payment" {id} label={dueBadgeLabel(payments.due.length)} quiet />
        {/each}
      </button>
    </div>

    <button
      type="button"
      class="dock__search"
      onclick={onSearchClick}
      aria-label="Search"
    >
      <SearchIcon size={24} />
    </button>
  </nav>

  <!-- An each of one, never {#if banner}: see DockBannerHost. Keyed by id,
       so a different banner arriving plays the entry again. -->
  {#each banner ? [banner] : [] as shown (shown.id)}
    <div class="dock__banner">
      <DockBanner offer={shown} {compact} />
    </div>
  {/each}
  {#if docked && !kindsHere}
    <div class="dock__banner dock__now">
      <NowPlaying variant="slot" {compact} />
    </div>
  {/if}
  {#if kindsHere && !banner}
    <nav
      class="dock__banner dock__kinds"
      data-fused={docked ? '' : undefined}
      aria-label={m.frame_kinds()}
    >
      {#if docked}
        <NowPlaying variant="seg" />
      {/if}
      {#each FRAME_KINDS as kind (kind)}
        <a
          class="dock__kind"
          href={kindHref(kind)}
          aria-current={currentKindHere === kind ? 'page' : undefined}
        >
          {KIND_WORD[kind]()}
        </a>
      {/each}
    </nav>
  {/if}
</div>

<style>
  .dock {
    --_h: var(--space-14);
    --_pad: var(--space-1);
    /* The brand radius x4, never more than a capsule: the DEFAULT 0.5rem is
       iOS's capsule, a sharp brand's 0.125rem a soft slab, 0 a square. */
    --_r: min(var(--radius-md) * 4, var(--_h) / 2);
    --_inner-r: max(0px, var(--_r) - var(--_pad));
    /* The surface steps AWAY FROM THE INK: the page's ground mixed toward
       white or black by the same test that picks a ground's ink
       (tokens/org-brand.css: lightness above 0.6 takes dark ink), so it moves
       away from the ink that ground gets, mid-tone grounds included.
       --material-glass always lifts lightness, which on a mid-tone ground
       (#0F766E) moves the glass toward its light ink: the old bar's
       current-tab label measured 1.18:1 there.
       Not `the opposite of --color-text`: a brand that sets its ink by hand
       to a mid tone (prod OBB, #894844) has a grey opposite, which pulled the
       surface toward its ink and left the banner's second line at 2.92:1.
       This step measured >= the old one on six brands, light and dark. */
    --_surface: color-mix(
      in oklab,
      var(--color-background) 72%,
      oklch(from var(--color-background) clamp(0, (l - 0.6) * 1000, 1) 0 0)
    );
    --_ink-muted: color-mix(in oklab, var(--color-text) 80%, transparent);

    position: fixed;
    inset-inline: var(--space-4);
    inset-block-end: calc(var(--space-5) + env(safe-area-inset-bottom, 0px));
    z-index: var(--z-fixed);
    /* The dock stays a phone's width on a small tablet. */
    max-inline-size: 26rem;
    margin-inline: auto;
    block-size: var(--_h);
  }

  .dock__nav {
    block-size: 100%;
    display: flex;
    align-items: center;
    /* Search keeps the right end while the capsule shrinks to the left. */
    justify-content: space-between;
    gap: var(--space-2);
  }

  /* Everyone else's dock hides from md; for someone inside the frame
     switches at lg (the owner, 2026-12-13; prototype H's 64rem), so their
     dock stays to 1023px and the sidebar and the action bar take over. */
  @media (--breakpoint-md) {
    .dock:not([data-inside]) {
      display: none;
    }
  }

  @media (--breakpoint-lg) {
    .dock {
      display: none;
    }
  }

  /* THE BANNER: attached on top of the dock, its exact width, while open;
     inside the gap between the bubble and Search, at the dock's height and
     shape, while shrunk. It moves between the two on the shrink's spring. */
  .dock__banner {
    --dock-banner-radius: min(var(--radius-md) * 4, var(--space-12) / 2);
    position: absolute;
    inset-inline: 0;
    inset-block-end: calc(100% + var(--space-2));
    block-size: var(--space-12);
    /* The motion language's quick spring: the dock shrinking is a small
       thing answering a touch (Codex-4mxee.4.1). */
    transition:
      inset-block-end var(--duration-quick) var(--ease-quick),
      inset-inline-start var(--duration-quick) var(--ease-quick),
      inset-inline-end var(--duration-quick) var(--ease-quick),
      block-size var(--duration-quick) var(--ease-quick);
  }

  .dock[data-compact] .dock__banner {
    --dock-banner-radius: var(--_r);
    inset-block-end: 0;
    inset-inline: calc(var(--_h) + var(--space-2));
    block-size: var(--_h);
  }

  /* An overlay that is the whole screen on a phone (the Showreel's theatre
     sets `data-covers-page`) sits inside the page's stacking context, below
     this fixed dock: the dock steps aside, out of sight and out of reach,
     while it is open (Codex-1yd58.8 review M2). */
  :global(body:has([data-covers-page])) .dock {
    display: none;
  }

  /* THE GLASS, one recipe for the capsule and Search: blur plus a saturation
     lift (what reads as Apple's glass, not frosted plastic), a lit rim on the
     top edge, a faint sheen, a soft shadow. The light is a brightened tint
     of the glass itself, never a literal white on a brand surface. (True edge
     refraction needs an SVG backdrop-filter, which iOS Safari lacks.) */
  .dock__bar,
  .dock__search {
    block-size: var(--_h);
    border-radius: var(--_r);
    border: var(--border-width) var(--border-style)
      color-mix(in oklab, var(--color-border) 70%, transparent);
    backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    -webkit-backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    box-shadow:
      inset 0 var(--border-width) 0
        oklch(from var(--_surface) calc(l + 0.35) calc(c * 0.5) h / 0.55),
      inset 0 calc(-1 * var(--border-width)) 0
        oklch(from var(--_surface) calc(l + 0.2) calc(c * 0.5) h / 0.12),
      var(--shadow-lg);
  }

  .dock__bar {
    position: relative;
    /* An explicit basis, not flex: 1, so shrinking can animate it. */
    flex: 0 0 calc(100% - var(--_h) - var(--space-2));
    min-inline-size: 0;
    overflow: hidden;
    display: grid;
    grid-template-columns: repeat(var(--_n), minmax(0, 1fr));
    padding: var(--_pad);
    background:
      linear-gradient(
        to bottom,
        oklch(from var(--_surface) calc(l + 0.25) c h / 0.16),
        transparent 55%
      ),
      color-mix(in oklab, var(--_surface) 76%, transparent);
    transition: flex-basis var(--duration-quick) var(--ease-quick);
  }

  /* THE LENS moves to the current tab (--_i). Its two edges are separate
     transitions: the one heading for the new tab LEADS and the one behind
     TRAILS (data-dir), so mid-move it stretches across both tabs and springs
     back, squashing as it goes (data-squash). It nests inside the capsule's
     corners, carries the brand in its tint, and fades on a page that is no
     tab's. */
  .dock__lens {
    --_w: (100% - 2 * var(--_pad)) / var(--_n);
    --_lead: calc(var(--duration-slow) * 0.75);
    --_trail: calc(var(--duration-slow) * 1.6);
    position: absolute;
    inset-block: var(--_pad);
    inset-inline-start: calc(var(--_pad) + var(--_i) * var(--_w));
    inset-inline-end: calc(var(--_pad) + (var(--_n) - 1 - var(--_i)) * var(--_w));
    border-radius: var(--_inner-r);
    background: color-mix(in oklch, var(--color-interactive) 36%, transparent);
    box-shadow: inset 0 var(--border-width) 0
      oklch(from var(--color-interactive) calc(l + 0.3) c h / 0.35);
    pointer-events: none;
    transition:
      inset-inline-start var(--_start, var(--_trail)) var(--ease-spring),
      inset-inline-end var(--_end, var(--_trail)) var(--ease-spring),
      opacity var(--duration-normal) var(--ease-default);
  }

  .dock__bar[data-dir='right'] .dock__lens {
    --_start: var(--_trail);
    --_end: var(--_lead);
  }

  .dock__bar[data-dir='left'] .dock__lens {
    --_start: var(--_lead);
    --_end: var(--_trail);
  }

  .dock__bar[data-squash='a'] .dock__lens {
    animation: lens-squash-a calc(var(--duration-slow) * 1.75) var(--ease-out);
  }

  .dock__bar[data-squash='b'] .dock__lens {
    animation: lens-squash-b calc(var(--duration-slow) * 1.75) var(--ease-out);
  }

  .dock__bar[data-no-current] .dock__lens {
    opacity: 0;
  }

  @keyframes lens-squash-a {
    30% { scale: 1.02 0.78; }
    62% { scale: 0.98 1.08; }
    82% { scale: 1 0.97; }
  }

  @keyframes lens-squash-b {
    30% { scale: 1.02 0.78; }
    62% { scale: 0.98 1.08; }
    82% { scale: 1 0.97; }
  }

  .dock__tab,
  .dock__bubble {
    display: grid;
    place-items: center;
    min-inline-size: 0;
    padding: 0;
    border: none;
    border-radius: var(--_inner-r);
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .dock__tab {
    position: relative;
    color: var(--_ink-muted);
    transition:
      color var(--duration-normal) var(--ease-default),
      opacity var(--duration-fast) var(--ease-out),
      scale var(--duration-normal) var(--ease-out);
  }

  .dock__tab[aria-current='page'] {
    color: var(--color-text);
  }

  .dock__tab :global(svg),
  .dock__search :global(svg) {
    transition: transform var(--duration-fast) var(--ease-out);
  }

  .dock__tab:active :global(svg),
  .dock__search:active :global(svg) {
    transform: scale(0.88);
  }

  /* SEARCH: the same glass, tinted with the brand (iOS's prominent glass),
     with the brand's own ink, in the capsule's shape: a circle on a capsule
     brand, a square on a sharp one. */
  .dock__search {
    flex: none;
    inline-size: var(--_h);
    display: grid;
    place-items: center;
    padding: 0;
    cursor: pointer;
    color: var(--color-on-interactive);
    background:
      linear-gradient(
        to bottom,
        oklch(from var(--color-interactive) calc(l + 0.18) c h / 0.5),
        transparent 60%
      ),
      color-mix(in oklab, var(--color-interactive) 92%, transparent);
    -webkit-tap-highlight-color: transparent;
  }

  /* Inset, not the usual 2px outside: the capsule clips its overflow (for
     the shrink), which would cut an outer ring off the tabs. */
  .dock__tab:focus-visible,
  .dock__bubble:focus-visible,
  .dock__search:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--border-width-thick));
  }

  /* SHRUNK: the capsule closes to one bubble holding the current tab's icon;
     the lens closes into it and the tabs fade. The height never changes, so
     nothing that clears the dock moves. */
  .dock[data-compact] .dock__bar {
    flex-basis: var(--_h);
  }

  .dock[data-compact] .dock__tab {
    opacity: 0;
    scale: 0.6;
    pointer-events: none;
  }

  .dock[data-compact] .dock__lens {
    inset-inline: var(--_pad);
  }

  .dock__bubble {
    position: absolute;
    inset: var(--_pad);
    color: var(--color-text);
    opacity: 0;
    scale: 0.6;
    pointer-events: none;
    transition:
      opacity var(--duration-fast) var(--ease-out),
      scale var(--duration-normal) var(--ease-spring);
  }

  .dock[data-compact] .dock__bubble {
    opacity: 1;
    scale: 1;
    pointer-events: auto;
    transition-delay: var(--duration-fast);
  }

  /* ── THE FRAME'S DOCK, for someone inside (Codex-4mxee.4.4) ──────────────
     One glass with the desktop's action bar (tokens/materials.css
     .frame-glass): the same ground, stepped away from the ink, at 88% here, a
     little more of the page through than the bar's 94% (the owner's D3
     "blend"). The dock keeps its own shape and lighter shadow, so it blends
     rather than lifts. The place you are on is in --color-link, as the
     sidebar and the bar mark theirs. */
  .dock[data-inside] .dock__bar {
    background:
      linear-gradient(
        to bottom,
        oklch(from var(--_surface) calc(l + 0.25) c h / 0.16),
        transparent 55%
      ),
      color-mix(in oklab, var(--_surface) 88%, transparent);
  }

  .dock[data-inside] .dock__tab[aria-current='page'] {
    color: var(--color-link);
  }

  /* Its lens is the sidebar's and the bar's mark: the brand's pale tint
     under --color-link (prototype H, kit/kit.css `.hp-dock__item`). */
  .dock[data-inside] .dock__lens {
    background: var(--color-interactive-subtle);
  }

  /* Watch, Listen and Read in the slot: where a banner would ride, on top
     while the dock is open and in the gap while it is shrunk, in the same
     glass. A banner offered here takes the slot instead (by priority). */
  .dock__kinds {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: center;
    gap: var(--space-1);
    padding: var(--_pad);
    border-radius: var(--dock-banner-radius);
    border: var(--border-width) var(--border-style)
      color-mix(in oklab, var(--color-border) 70%, transparent);
    background: color-mix(in oklab, var(--_surface) 88%, transparent);
    backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    -webkit-backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    box-shadow: var(--shadow-lg);
  }

  /* Fused (pdock=fuse): the player's cover and play lead, the kinds share
     what is left. A row, as H's (kit/morph.css): stretched in a row of a
     set height, the cover's and play's heights are definite, so each stays
     a circle the row's height (a grid's auto track left them unresolved). */
  .dock__kinds[data-fused] {
    display: flex;
    align-items: stretch;
  }

  .dock__kinds[data-fused] .dock__kind {
    flex: 1 1 0;
  }

  .dock__now {
    display: block;
  }

  .dock__kind {
    display: grid;
    place-items: center;
    block-size: 100%;
    min-inline-size: 0;
    border-radius: max(0px, var(--dock-banner-radius) - var(--_pad));
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    text-decoration: none;
    white-space: nowrap;
    -webkit-tap-highlight-color: transparent;
    transition: var(--transition-colors);
  }

  .dock__kind[aria-current='page'] {
    background: var(--color-interactive-subtle);
    color: var(--color-link);
    font-weight: var(--font-semibold);
  }

  .dock__kind:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--border-width-thick));
  }

  /* Shrunk, the slot is the gap between the bubble and Search: the words
     stay, a size smaller. */
  .dock[data-compact] .dock__kind {
    font-size: var(--text-xs);
  }

  /* REDUCED MOTION: every state still changes, nothing travels. The motion
     tokens already make these near-instant; the gate says so outright, and
     drops the squash and the press dip, which are motion for its own sake.
     Colour and opacity still fade. */
  @media (prefers-reduced-motion: reduce) {
    .dock__bar,
    .dock__lens,
    .dock__bubble,
    .dock__banner,
    .dock__tab :global(svg),
    .dock__search :global(svg) {
      transition: none;
    }

    .dock__tab {
      transition:
        color var(--duration-normal) var(--ease-default),
        opacity var(--duration-fast) var(--ease-out);
    }

    .dock__bar[data-squash] .dock__lens {
      animation: none;
    }

    .dock__tab:active :global(svg),
    .dock__search:active :global(svg) {
      transform: none;
    }
  }

  /* A phone on its side (480px tall or less) gets a shorter row. No
     breakpoint token covers height. */
  @media (orientation: landscape) and (max-height: 30rem) {
    .dock {
      --_h: var(--space-12);
    }
  }
</style>
