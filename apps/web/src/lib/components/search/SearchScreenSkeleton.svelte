<!--
  @component SearchScreenSkeleton

  The search screen's frame while its code comes (`SearchScreenHost`, inside
  `Awaits`): where the screen opens (the whole screen on a phone, the main
  panel beside the sidebar on a desktop), its bar and its first rows as
  shapes. It comes in with them, once the wait outlasts its threshold
  (`--delay-wait`), so a quick read never flashes it; then they become the
  screen.
-->
<script lang="ts">
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
</script>

<div class="srw" aria-hidden="true">
  <div class="srw__top">
    <div class="srw__bar">
      <Skeleton class="srw__field" width={null} height={null} />
      <Skeleton class="srw__cancel" width={null} height={null} />
    </div>
    <div class="srw__scope">
      <Skeleton class="srw__scope-w" width={null} height={null} order={1} />
    </div>
  </div>
  <div class="srw__main">
    <Skeleton class="srw__h" width={null} height={null} order={2} />
    {#each { length: 3 } as _, i (i)}
      <div class="srw__row">
        <Skeleton class="srw__pic" width={null} height={null} order={3 + i} />
        <Skeleton class="srw__w" width={null} height={null} order={3 + i} />
      </div>
    {/each}
  </div>
</div>

<style>
  /* The screen's own box (SearchScreen's .sr, .sr__top, .sr__main). */
  .srw {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-fixed) + 1);
    background: var(--color-background);
    transition: opacity var(--duration-fast) var(--ease-out) var(--delay-wait);
  }

  @starting-style {
    .srw {
      opacity: 0;
    }
  }

  .srw__top {
    display: grid;
    gap: var(--space-3);
    padding: calc(env(safe-area-inset-top, 0px) + var(--space-3)) var(--space-5) var(--space-3);
    border-block-end: var(--border-width) var(--border-style)
      color-mix(in oklab, var(--color-text) 14%, transparent);
  }

  .srw__bar {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .srw__bar :global(.srw__field) {
    flex: 1;
    block-size: var(--tap-target-min);
    border-radius: var(--radius-full);
  }

  .srw__bar :global(.srw__cancel) {
    inline-size: calc(var(--tap-target-min) * 1.5);
    block-size: var(--space-4);
  }

  .srw__scope :global(.srw__scope-w) {
    inline-size: 40%;
    block-size: var(--space-4);
  }

  .srw__main {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-5);
  }

  .srw__main > :global(.srw__h) {
    inline-size: 30%;
    block-size: var(--space-5);
  }

  .srw__row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: var(--space-3);
    padding-block: var(--space-2);
  }

  .srw__row :global(.srw__pic) {
    inline-size: calc(var(--tap-target-min) * 1.5);
    block-size: calc(var(--tap-target-min) * 1.125);
    border-radius: var(--radius-md);
  }

  .srw__row :global(.srw__w) {
    inline-size: 60%;
    block-size: var(--space-4);
  }

  @media (--breakpoint-lg) {
    .srw {
      inset-inline-start: var(--frame-sidebar, 0px);
    }

    .srw__top {
      padding-block: var(--space-4);
    }

    .srw__bar,
    .srw__scope {
      inline-size: 100%;
      max-inline-size: var(--container-content);
      margin-inline: auto;
    }

    .srw__main {
      inline-size: 100%;
      max-inline-size: calc(var(--container-content) + 2 * var(--space-5));
      margin-inline: auto;
      padding-block-start: var(--space-6);
    }
  }
</style>
