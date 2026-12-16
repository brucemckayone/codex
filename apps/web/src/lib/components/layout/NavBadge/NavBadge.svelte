<!--
  @component NavBadge

  A small badge on a place in the frame's navigation (Codex-4mxee.10.6;
  prototype H, kit/app.js `.ap-dot`, kit/app.css): a dot at the icon's top
  corner. Others reuse it with their own meaning (part 10.7: a failed
  payment on the dock and the sidebar foot), so it carries its meaning as
  `data-badge` and is found by that, never by its place.

  Its words are for a screen reader only: the host names it in
  `aria-describedby` (its `id`), so "Your library" reads with "Something
  saved" after it. The host draws it only while it holds (an each of one,
  never an `{#if}` child: async mode), so it never sits hidden in the page.
  `quiet`: no words at all, for a host that is not a place (the shrunk dock's
  bubble only opens the dock, home-you U2).

  `on`: `icon` sits at an icon's top corner (the dock); `face` at a face's
  (You's initial or picture, the sidebar foot and the top bar), a step
  larger and ringed in the ground it sits on (home-you U2, `.yu-paydot`).

  The host is `position: relative`; the dot takes its place from the host.
-->
<script lang="ts">
  import type { NavBadgeKind } from './nav-badges';

  interface Props {
    /** What it means: its `data-badge`. */
    badge: NavBadgeKind;
    /** For the host's `aria-describedby`. */
    id: string;
    /** What it says to a screen reader. */
    label: string;
    on?: 'icon' | 'face';
    quiet?: boolean;
  }

  const { badge, id, label, on = 'icon', quiet = false }: Props = $props();
</script>

<span class="nav-badge" data-badge={badge} data-on={on} {id} aria-hidden={quiet ? 'true' : undefined}>
  {#if !quiet}<span class="sr-only">{label}</span>{/if}
</span>

<style>
  .nav-badge {
    position: absolute;
    inset-block-start: var(--space-2);
    inset-inline-end: calc(50% - var(--space-4));
    inline-size: var(--space-2);
    block-size: var(--space-2);
    border-radius: var(--radius-full);
    background: var(--color-interactive);
    pointer-events: none;
  }

  /* On a face: the same dot, read at a glance, its ring the ground. */
  .nav-badge[data-on='face'] {
    inset-block-start: calc(-1 * var(--space-0-5));
    inset-inline-end: calc(-1 * var(--space-0-5));
    inline-size: var(--space-3);
    block-size: var(--space-3);
    box-shadow: 0 0 0 var(--border-width-thick) var(--color-background);
  }
</style>
