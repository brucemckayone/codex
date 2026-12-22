<script lang="ts">
  import { onMount } from 'svelte';
  import { navigating } from '$app/state';
  import { brandBars, wait } from './navigation-progress-scope.svelte';

  interface Props {
    /**
     * Where this instance is mounted. Required, so neither call site can
     * silently take the other's role (see `navigation-progress-scope`).
     *  - `root`: the root layout's fallback bar. Draws only while no brand
     *    scope has a bar of its own mounted.
     *  - `brand`: mounted INSIDE a brand scope (`[data-org-brand]`), so the
     *    bar inherits that scope's `--color-interactive` and `--color-focus`.
     *    Draws while it is the newest brand bar mounted.
     */
    placement: 'root' | 'brand';
  }

  const { placement }: Props = $props();

  /** This instance's identity in the brand-bar list. */
  const bar = Symbol('navigation-progress');

  onMount(() => (placement === 'brand' ? brandBars.register(bar) : undefined));

  // Every instance keeps tracking navigation while it stands down, so a
  // hand-off mid-navigation finishes the bar instead of cutting it: when the
  // last brand scope unmounts the root bar picks up where it was, and a brand
  // bar the incoming layout mounts still shows, because SvelteKit mounts the new
  // tree before it clears `navigating`.
  const standsDown = $derived(
    placement === 'root' ? brandBars.mounted : !brandBars.draws(bar)
  );

  let visible = $state(false);
  let completing = $state(false);
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  // The wait shows only once it outlasts the place's fade (`wait`).
  $effect(() => {
    if (navigating.to) wait.begin();
    else wait.end();
  });

  $effect(() => {
    if (navigating.to) {
      if (!wait.shown) return;
      clearTimeout(hideTimer);
      completing = false;
      visible = true;
    } else if (visible) {
      // Navigation finished — animate to 100% then fade out
      completing = true;
      hideTimer = setTimeout(() => {
        visible = false;
        completing = false;
      }, 400);
    }
  });
</script>

{#if visible && !standsDown}
  <div class="navigation-progress" role="progressbar" aria-label="Page loading">
    <div class="bar" class:completing></div>
  </div>
{/if}

<style>
  /* On the place (Codex-4mxee.10.18, idea 5): along the top of the org's
     place (the element anchored `--place`, under the phone's top bar), so it
     reads as this place loading. Where there is no place, or no anchor
     positioning, the window's width, as before. */
  .navigation-progress {
    position: fixed;
    top: var(--frame-top-h, 0px);
    left: 0;
    right: 0;
    left: anchor(--place left, 0px);
    right: anchor(--place right, 0px);
    height: 3px;
    z-index: var(--z-toast);
    pointer-events: none;
  }

  .bar {
    height: 100%;
    background: var(--color-interactive);
    box-shadow: 0 0 8px var(--color-focus);
    animation: trickle 4s ease-out forwards;
  }

  .bar.completing {
    width: 100%;
    animation: complete 0.2s ease-out forwards;
  }

  @keyframes trickle {
    from {
      width: 0%;
    }
    to {
      width: 85%;
    }
  }

  @keyframes complete {
    to {
      width: 100%;
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bar {
      width: 100%;
      animation: pulse 1.5s ease-in-out infinite;
    }

    .bar.completing {
      animation: none;
      opacity: 0;
    }

    @keyframes pulse {
      0%,
      100% {
        opacity: 1;
      }
      50% {
        opacity: var(--opacity-40);
      }
    }
  }
</style>
