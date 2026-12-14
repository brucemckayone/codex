<!--
  @component SidebarRailGroupHead

  The head of a sidebar list you can close (prototype H, kit/side.js `sec`,
  side.css `.sd-sec__h`): the list's name and a chevron that turns a quarter
  back when the list is closed. One button, `aria-expanded` and
  `aria-controls` naming the body it folds. Your portals and History use it.
-->
<script lang="ts">
  import { ChevronDownIcon } from '$lib/components/ui/Icon';

  interface Props {
    /** The heading's id, for the list's `aria-labelledby`. */
    id: string;
    /** The body it folds. */
    controls: string;
    title: string;
    open: boolean;
    ontoggle: () => void;
  }

  const { id, controls, title, open, ontoggle }: Props = $props();
</script>

<h2 class="rail-group__head" {id}>
  <button
    type="button"
    class="rail-group__toggle"
    aria-expanded={open}
    aria-controls={controls}
    onclick={ontoggle}
  >
    <span class="rail-group__name">{title}</span>
    <ChevronDownIcon class="rail-group__chev" />
  </button>
</h2>

<style>
  .rail-group__head {
    margin: 0;
    font: inherit;
  }

  .rail-group__toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    inline-size: 100%;
    min-block-size: var(--space-6);
    padding: var(--space-1) var(--space-2);
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    cursor: pointer;
  }

  .rail-group__toggle:hover {
    color: var(--color-text);
  }

  .rail-group__toggle:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--border-width-thick));
  }

  .rail-group__name {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rail-group__toggle :global(.rail-group__chev) {
    flex: none;
    inline-size: var(--space-4);
    block-size: var(--space-4);
    transition: rotate var(--duration-fast) var(--ease-out);
  }

  .rail-group__toggle[aria-expanded='false'] :global(.rail-group__chev) {
    rotate: -90deg;
  }

  @media (prefers-reduced-motion: reduce) {
    .rail-group__toggle :global(.rail-group__chev) {
      transition: none;
    }
  }
</style>
