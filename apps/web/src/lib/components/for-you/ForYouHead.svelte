<!--
  @component ForYouHead

  One part's heading on For you (Codex-4mxee.5): its name, its count beside it
  in words ("Continue 4 in progress": prototype H, `chead=line`, decided
  2026-11-30), and at most one link to where the rest lives, with the row's
  arrows before it when the row slides (H: never over a card).

  The count sits INSIDE the `h2`, so it is read with the heading; the space
  before it is a real one, so a narrow window wraps the count under the name
  rather than pushing the link off the edge.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** The heading's id, for the part's `aria-labelledby`. */
    id: string;
    title: string;
    /** The count in words: "4 in progress", "6 new". */
    count?: string | null;
    link?: { href: string; label: string } | null;
    /** The row's arrows (Carousel's `head`), before the link, as H's head. */
    arrows?: Snippet | null;
  }

  const { id, title, count = null, link = null, arrows = null }: Props = $props();
</script>

<header class="fy-head">
  <h2 class="fy-head__title" {id}>
    {title}{#if count}{' '}<span class="fy-head__count">{count}</span>{/if}
  </h2>
  {#if arrows || link}
    <span class="fy-head__tools">
      {@render arrows?.()}
      {#if link}
        <a class="fy-head__link" href={link.href}>{link.label}</a>
      {/if}
    </span>
  {/if}
</header>

<style>
  .fy-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-1) var(--space-4);
  }

  .fy-head__title {
    margin: 0;
    min-inline-size: 0;
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    line-height: var(--leading-snug);
    color: var(--color-heading);
    overflow-wrap: anywhere;
  }

  /* Quiet and smaller, on the title's baseline. */
  .fy-head__count {
    font-family: var(--font-sans);
    font-size: var(--text-sm);
    font-weight: var(--font-normal);
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  .fy-head__tools {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
  }

  .fy-head__link {
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-link);
    text-decoration: none;
    white-space: nowrap;
  }

  .fy-head__link:hover {
    text-decoration: underline;
  }

  .fy-head__link:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }
</style>
