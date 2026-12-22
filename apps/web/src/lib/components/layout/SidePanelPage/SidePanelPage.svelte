<!--
  @component SidePanelPage
  The frame's page column with a side panel beside it (Codex-4mxee.10.18;
  prototype H, kit/app.css `.ap-pane`): Watch, Listen and Read (KindView) and
  Your library. The ONE place this layout is drawn: `check-side-panel.mjs`
  fails a page that builds its own.

  WHY. It was two hand-built copies. The library's kept the page column's cap
  on its grid, so from 1440 the grid centred and its panel stopped short of
  the window's edge, while the action bar placed itself as if it were flush
  right: the two overlapped (the owner, 2026-12-21: "the library side bar is
  not on the far right"). KindView's worked by having `max-inline-size: none`.

  WHAT IT OWNS:
  - the page column: its cap (`--container-max`), centred, and its padding,
    whose top and side it publishes for the page's pinned rows as
    `--side-page-top` and `--side-page-gutter`;
  - from 1280, with a panel: the cap lifted, and a column at the window's
    right edge, `--container-drawer` wide, with no padding after it;
  - the panel: sticky, the window's full height from its top (it rises into
    the column's top padding), behind a rule, on the page's surface, its own
    scroll;
  - the action bar's flag (`claimSidePanel`): set while the panel is drawn,
    so the bar and the panel can never disagree.

  WHAT A PAGE PASSES: its column (children: its head, its pinned row, its
  main), its panel's content (`panel`, absent for none) and the panel's name,
  and `data-*` marks for its own tests. Nothing about the layout.

  Below 1280 there is no panel: the page's own row, sheets and bar stand in.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { claimSidePanel } from './side-panel.svelte';

  type Marks = { [mark: `data-${string}`]: string | undefined };

  interface Props extends Marks {
    /** The page column: the page's head, its pinned row and its main. */
    children: Snippet;
    /** What the side panel holds, from 1280. Absent: no panel, no column for it. */
    panel?: Snippet | null;
    /** The panel's accessible name. */
    panelLabel?: string;
    /** `data-*` marks on the panel (a page's tests find it by them). */
    panelMarks?: Marks;
    /** The frame's own element (KindView scrolls back to its top). */
    element?: HTMLElement | null;
  }

  let {
    children,
    panel = null,
    panelLabel,
    panelMarks = {},
    element = $bindable(null),
    ...marks
  }: Props = $props();

  claimSidePanel(() => !!panel);
</script>

<div
  {...marks}
  class="side-page"
  data-side-panel={panel ? '' : undefined}
  bind:this={element}
>
  <div class="side-page__column">
    {@render children()}
  </div>
  {#if panel}
    <aside {...panelMarks} class="side-page__panel" aria-label={panelLabel}>
      {@render panel()}
    </aside>
  {/if}
</div>

<style>
  /* The frame's page column, as For you and Explore draw it. */
  .side-page {
    --side-page-top: var(--space-8);
    --side-page-gutter: var(--space-8);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-6);
    inline-size: 100%;
    max-inline-size: var(--container-max);
    min-inline-size: 0;
    margin-inline: auto;
    padding: var(--side-page-top) var(--side-page-gutter) var(--space-16);
  }

  @media (--below-md) {
    .side-page {
      --side-page-top: var(--space-6);
      --side-page-gutter: var(--space-4);
      padding-block-end: var(--space-12);
    }
  }

  /* The page's rows, one under another, as the frame spaced them. One
     element, so the panel beside it spans all of them whatever the page
     shows: a hand-counted span left an empty row once a row was hidden. */
  .side-page__column {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-6);
    align-content: start;
    min-inline-size: 0;
  }

  .side-page__panel {
    display: none;
  }

  /* THE SIDE PANEL, from 1280: a full-height column against the WINDOW's
     right edge, behind a rule, on the page's surface. The cap is lifted, or
     past --container-max the centred grid left a gap after the panel (the
     library's, until 29362ce26). It sticks at the top, so it runs from the
     top of the window as you scroll. */
  @media (--breakpoint-xl) {
    .side-page[data-side-panel] {
      grid-template-columns: minmax(0, 1fr) var(--container-drawer);
      column-gap: var(--space-8);
      max-inline-size: none;
      padding-inline-end: 0;
    }

    .side-page__panel {
      align-self: start;
      position: sticky;
      inset-block-start: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      block-size: 100dvh;
      margin-block-start: calc(-1 * var(--side-page-top));
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: var(--space-4) var(--space-3) var(--space-16);
      border-inline-start: var(--border-width) var(--border-style) var(--color-border);
      background: var(--color-surface);
    }
  }
</style>
