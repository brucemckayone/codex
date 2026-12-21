<!--
  @component ActionBar

  The desktop's action bar (Codex-4mxee.4.3), for someone inside, from lg (1024px) up:
  the phone dock's sibling at the foot of the main panel, in denser glass
  (`.frame-glass` at 94%, with the strongest shadows). It holds the place's
  own tools (Watch, Listen and Read on Browse and the kinds' views:
  `action-bar.ts`; For you's halves and a topic's parts: `bar-tools.svelte.ts`),
  Now playing, and Search beside it, round as the dock's. With it the page
  needs no top header: the org's name and Search everything are the
  sidebar's, the avatar its foot.

  NOW PLAYING is the banner slot's offer (dock-banner.svelte.ts): the audio
  player's mini-player wins it by priority, and a page's call to action or
  the Subscribe nudge shows when nothing plays, exactly as the phone's dock
  shows them. The bar claims the slot while mounted, so DockBannerHost stands
  down and the page holds one banner. The player that carries on between
  pages is epic 8's.

  SEARCH looks through everything at the org for now: the search behind it
  takes no kind or place yet (epic 7 scopes it to where you are).

  A PAGE'S OWN TOOLS (Codex-4mxee.6.2, `bar-tools.svelte.ts`): a topic's
  page puts its jumps here, the part you are in marked, and names Search
  for the topic ("Search Ritual"; epic 7 makes it look there). Your library
  puts its parts here as links with their counts (Codex-4mxee.7.2), then
  Filters after a rule.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { leadsTo, markedUrl, pressedUrl } from '../marked-url';
  import {
    barShowsBanner,
    claimBarBanner,
    currentDockBanner,
    DockBanner,
  } from '$lib/components/layout/DockBanner';
  import { LayoutGridIcon, PlayIcon, SearchIcon, SlidersIcon } from '$lib/components/ui/Icon';
  import { getOrgInsideNav, isPlaceCurrent } from '$lib/config/navigation';
  import * as m from '$paraglide/messages';
  import { type BarJump, type BarTools, barTools, jumpTo } from './bar-tools.svelte';
  import { sidePanelShown } from '../SidePanelPage/side-panel.svelte';
  import NowPlaying from '$lib/components/player/NowPlaying.svelte';
  import { player } from '$lib/components/player/global-player.svelte';
  import {
    barShowsKinds,
    barToolsHold,
    currentKind,
    FRAME_KINDS,
    type FrameKind,
    kindHref,
  } from './action-bar';

  interface Props {
    onSearchClick: () => void;
    /**
     * Its lone Search circle; false while a piece's page lies over the frame
     * (Codex-4mxee.9.1; prototype H covers its bar), where the sidebar's
     * Search everything stays.
     */
    search?: boolean;
  }

  const { onSearchClick, search = true }: Props = $props();

  /** The place you are on, in view in a bar whose places scroll (`current`
      changes: the attachment runs again). */
  const inView = (current: string | null) => (nav: HTMLElement) => {
    void current;
    nav
      .querySelector<HTMLElement>('[aria-current]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  claimBarBanner();
  /* NOW PLAYING (Codex-4mxee.8.2; prototype H, kit/side.js `nowHtml`): the
     small player, docked at the foot, joins the bar after the page's tools,
     as the phone's joins the dock. It outranks the page's banner. */
  const docked = $derived(player.docked && !player.frame.narrow);
  const banner = $derived(docked ? null : barShowsBanner() ? currentDockBanner() : null);

  const kinds = $derived(barShowsKinds(page.url.pathname));
  const tools = $derived(barTools());
  const searchLabel = $derived(tools?.searchLabel ?? m.frame_search_everything());
  /** The page's tools when they hold something: H draws no empty group. */
  const held = $derived(tools && barToolsHold(tools) ? tools : null);
  const instant = () =>
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // From the press, not the load (`marked-url.ts`).
  const current = $derived(currentKind(markedUrl().pathname, markedUrl().searchParams));
  /**
   * A page's own link the press is going to is marked at once, before the
   * page that claims the bar has loaded (`marked-url.ts`); else the page's.
   */
  function jumpMarked(own: BarTools, jump: BarJump): boolean {
    const to = pressedUrl();
    const pressed = to && own.jumps.find((j) => j.href && leadsTo(j.href, to));
    return pressed ? pressed === jump : own.current === jump.target;
  }
  const place = $derived(
    getOrgInsideNav().find((link) => isPlaceCurrent(link, page.url.pathname))?.label ??
      m.frame_this_page()
  );

  const WORD: Record<FrameKind, () => string> = {
    video: m.frame_kind_watch,
    audio: m.frame_kind_listen,
    written: m.frame_kind_read,
  };

  // A client-only mark: hydrated, its handlers live (e2e waits for it).
  let ready = $state(false);
  $effect(() => {
    ready = true;
  });
</script>

<div
  class="action-bar"
  data-ready={ready ? '' : undefined}
  data-pane={sidePanelShown() || (docked && player.upNext) ? '' : undefined}
>
  {#if kinds || banner || held || docked}
    <div
      class="action-bar__in frame-glass"
      role="group"
      aria-label={m.frame_action_bar({ place })}
    >
      {#if kinds}
        <nav class="action-bar__kinds" aria-label={m.frame_kinds()}>
          {#each FRAME_KINDS as kind (kind)}
            <a
              class="action-bar__kind"
              href={kindHref(kind)}
              aria-current={current === kind ? 'page' : undefined}
            >
              {WORD[kind]()}
            </a>
          {/each}
        </nav>
      {/if}
      <!-- An each of one, never {#if tools}: see DockBannerHost. -->
      {#each held ? [held] : [] as own (own.label)}
        {#if own.jumps.length > 0}
        <nav class="action-bar__kinds" aria-label={own.label} {@attach inView(own.current)}>
          {#each own.jumps as jump (jump.target)}
            {#if jump.href && jump.disabled && own.current !== jump.target}
              <span class="action-bar__kind" aria-disabled="true">
                {jump.label}{#if jump.count !== undefined}<b class="action-bar__n">{jump.count}</b>{/if}
              </span>
            {:else if jump.href}
              <a
                class="action-bar__kind"
                href={jump.href}
                aria-current={jumpMarked(own, jump) ? 'page' : undefined}
                data-sveltekit-replacestate={jump.replace ? '' : undefined}
              >
                {jump.label}{#if jump.count !== undefined}<b class="action-bar__n">{jump.count}</b>{/if}
              </a>
            {:else}
              <button
                type="button"
                class="action-bar__kind"
                aria-current={own.current === jump.target ? 'location' : undefined}
                onclick={() => jumpTo(jump.target, instant())}
              >
                {jump.label}
              </button>
            {/if}
          {/each}
        </nav>
        {/if}
        {#if own.actions?.length}
          <span class="action-bar__acts">
            {#if kinds || own.jumps.length > 0}
              <span class="action-bar__sep" aria-hidden="true"></span>
            {/if}
            {#each own.actions as act (act.id)}
              <button
                type="button"
                class="action-bar__kind action-bar__tool"
                aria-haspopup="dialog"
                aria-expanded={act.open}
                aria-label={act.ariaLabel}
                onclick={act.onclick}
              >
                {#if act.icon === 'filters'}<SlidersIcon />{:else}<LayoutGridIcon />{/if}
                <span class="action-bar__tool-words">{act.label}</span>
                {#if act.count}<b class="action-bar__count">{act.count}</b>{/if}
              </button>
            {/each}
          </span>
        {/if}
        {#each own.go ? [own.go] : [] as go (go.href)}
          {#if own.jumps.length > 0 || own.actions?.length}
            <span class="action-bar__sep" aria-hidden="true"></span>
          {/if}
          <a class="action-bar__kind action-bar__tool action-bar__go" href={go.href}>
            <PlayIcon size={16} />
            <span class="action-bar__tool-words">{go.label}</span>
          </a>
        {/each}
        {#each own.more ? [own.more] : [] as more (more.href)}
          <span class="action-bar__sep" aria-hidden="true"></span>
          <a class="action-bar__kind action-bar__tool" href={more.href}>
            {more.label}
          </a>
        {/each}
      {/each}
      {#if (kinds || held) && (banner || docked)}
        <span class="action-bar__sep" aria-hidden="true"></span>
      {/if}
      {#if docked}
        <NowPlaying variant="bar" narrow={false} />
      {/if}
      <!-- An each of one, never {#if banner}: see DockBannerHost. -->
      {#each banner ? [banner] : [] as shown (shown.id)}
        <div class="action-bar__now">
          <DockBanner offer={shown} />
        </div>
      {/each}
    </div>
  {/if}
  {#if search}
    <button
      type="button"
      class="action-bar__search frame-glass"
      onclick={onSearchClick}
      aria-label={searchLabel}
      title={searchLabel}
    >
      <SearchIcon />
    </button>
  {/if}
</div>

<style>
  .action-bar {
    display: none;
  }

  /* From lg (1024px): below it someone inside has the phone's dock (the
     owner, 2026-12-13; prototype H's 64rem). */
  @media (--breakpoint-lg) {
    .action-bar {
      /* One place in the bar: a hand's 44px, as the dock's; the bar is one
         place and its rim. */
      --_place: var(--tap-target-min);
      --_pad: var(--space-1);
      --_h: calc(var(--_place) + 2 * var(--_pad));
      /* The brand radius x4, never more than a capsule (the dock's rule): a
         sharp brand gets a soft slab, the default a pill. */
      --_r: min(var(--radius-md) * 4, var(--_h) / 2);
      --_inner-r: max(0px, var(--_r) - var(--_pad));

      position: fixed;
      z-index: var(--z-fixed);
      inset-block-end: calc(var(--space-4) + env(safe-area-inset-bottom, 0px));
      /* The foot of the main panel: beside the sidebar, never under it. */
      inset-inline: var(--frame-sidebar, var(--app-sidebar-width)) 0;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: var(--space-4);
      padding-inline: var(--space-6);
      pointer-events: none;
      transition: inset-inline-start var(--duration-settle) var(--ease-settle);
    }
  }

  .action-bar > * {
    pointer-events: auto;
  }

  .action-bar__in {
    --frame-glass-alpha: 94%;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    min-inline-size: 0;
    min-block-size: var(--_h);
    padding: var(--_pad);
    border-radius: var(--_r);
  }

  .action-bar__kinds {
    display: flex;
    gap: var(--space-1);
    /* More places than the pill has room for (Your library's seven parts at
       1440, its Filters panel beside the page) scroll inside it, the last
       cut at the edge to say there is more, never out past the pill; the
       place you are on is brought into view (`inView`). Its focus ring is
       drawn inside, so nothing is clipped. */
    min-inline-size: 0;
    overflow-x: auto;
    overscroll-behavior-inline: contain;
    scrollbar-width: none;
  }

  .action-bar__kinds::-webkit-scrollbar {
    display: none;
  }

  .action-bar__kinds > * {
    flex-shrink: 0;
  }

  .action-bar__kind {
    display: inline-flex;
    border: none;
    background: none;
    font-family: inherit;
    cursor: pointer;
    align-items: center;
    block-size: var(--_place);
    padding-inline: var(--space-5);
    border-radius: var(--_inner-r);
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    white-space: nowrap;
    text-decoration: none;
    transition: var(--transition-colors);
  }

  .action-bar__kind:hover {
    background: color-mix(in oklab, var(--color-text) 7%, transparent);
  }

  /* The kind you are on: --color-link on the tint, as the sidebar marks its
     place (the prototype measured 5.12:1 where the brand's own red was 4.16). */
  /* A tool, not a place: never marked, at the body weight. */
  .action-bar__tool {
    gap: var(--space-2);
    font-weight: var(--font-medium);
  }

  .action-bar__tool :global(svg) {
    flex: none;
    max-width: none;
    width: max(1.25rem, var(--space-5));
    height: max(1.25rem, var(--space-5));
  }

  .action-bar__tool-words {
    min-inline-size: 0;
    max-inline-size: 14rem;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .action-bar__count {
    display: grid;
    place-items: center;
    min-inline-size: var(--space-5);
    block-size: var(--space-5);
    padding-inline: var(--space-1);
    border-radius: var(--radius-full);
    background: var(--color-interactive);
    color: var(--color-on-interactive);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
  }

  .action-bar__acts {
    display: contents;
  }

  /* A place's count, quiet after its name (prototype H, `libNav`'s <b>). */
  .action-bar__n {
    margin-inline-start: var(--space-2);
    color: var(--color-text-secondary);
    font-weight: var(--font-normal);
    font-variant-numeric: tabular-nums;
  }

  .action-bar__kind[aria-current='page'] .action-bar__n {
    color: inherit;
  }

  .action-bar__kind[aria-disabled='true'] {
    opacity: var(--opacity-50);
    cursor: default;
  }

  .action-bar__kind[aria-disabled='true']:hover {
    background: none;
  }

  /* From 1280 the side panel holds the topics and the filters, and the bar
     centres beside it (prototype H: `.ap-bar` beside `.ap-pane`). */
  @media (--breakpoint-xl) {
    .action-bar__acts {
      display: none;
    }

    .action-bar[data-pane] {
      inset-inline-end: var(--container-drawer);
    }
  }

  .action-bar__kind[aria-current='page'],
  .action-bar__kind[aria-current='location'] {
    background: var(--color-interactive-subtle);
    color: var(--color-link);
    font-weight: var(--font-semibold);
  }

  .action-bar__sep {
    flex: none;
    align-self: stretch;
    inline-size: var(--border-width);
    margin: var(--space-2) var(--space-1);
    background: color-mix(in oklab, var(--color-text) 14%, transparent);
  }

  /* Now playing: the slot's banner, at the dock's banner height. Its words
     give way first as the page column narrows. */
  .action-bar__now {
    --dock-banner-radius: var(--_inner-r);
    flex: 0 1 auto;
    inline-size: var(--container-drawer);
    min-inline-size: 0;
    block-size: var(--_place);
  }

  /* Search: round, as tall as the bar, tinted with the brand (iOS's
     prominent glass), as the phone dock's. */
  .action-bar__search {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--_h);
    block-size: var(--_h);
    padding: 0;
    border: none;
    border-radius: var(--_r);
    color: var(--color-on-interactive);
    background: color-mix(in oklab, var(--color-interactive) 92%, transparent);
    cursor: pointer;
  }

  .action-bar__search :global(svg) {
    flex-shrink: 0;
    max-width: none;
    width: var(--space-6);
    height: var(--space-6);
  }

  .action-bar__kind:focus-visible,
  .action-bar__search:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  .action-bar__kind:focus-visible {
    outline-offset: calc(-1 * var(--border-width-thick));
  }

  /* A printed page has no use for a bar of controls. */
  @media print {
    .action-bar {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .action-bar {
      transition: none;
    }
  }
</style>
