<!--
  @component WorldPreview

  One world, previewed in a portal's own cover colours (Codex-4mxee.10.1;
  prototype H `kit/studioworld.js`): a tile of the studio's world picker.
  Drawn as the portal's own page draws it, at its own strength on the
  page's dark ground. Still unless `live`; still under reduced motion. Its
  box is its parent's: the canvas fills the nearest positioned ancestor,
  whose own ground shows until it draws (and with no WebGL2).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { cssColour, type Rgb } from './world-colours';
  import { startWorld, type WorldHandle } from './world-driver';
  import type { PortalWorldId, WorldArc } from './world-model';

  interface Props {
    world: PortalWorldId;
    cover: string | null;
    arc: WorldArc;
    live?: boolean;
    name: string;
    /** The second its clock starts at (`startWorld`'s `from`). */
    from?: number;
  }

  const { world, cover, arc, live = false, name, from }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let drawn = $state(false);
  let handle: WorldHandle | null = null;

  $effect(() => {
    const el = canvas;
    const host = el?.parentElement;
    if (!el || !host) return;
    // One world per tile: a new world or cover starts it again.
    void world;
    void cover;
    const started = startWorld({
      canvas: el,
      host,
      name,
      mode: 'page',
      from,
      world,
      cover,
      arc: untrack(() => arc),
      ground: () => {
        const probe = document.createElement('i');
        probe.style.color = 'var(--color-background)';
        host.appendChild(probe);
        const colour: Rgb | null = cssColour(getComputedStyle(probe).color);
        probe.remove();
        return colour ? { colour, dark: true } : null;
      },
      onDrawn: () => {
        drawn = true;
      },
    });
    handle = started;
    // As it is now: the effects below follow later changes.
    started?.live(untrack(() => live));
    return () => {
      started?.stop();
      handle = null;
    };
  });

  $effect(() => {
    handle?.live(live);
  });

  $effect(() => {
    handle?.set({ arc });
  });
</script>

<canvas bind:this={canvas} class="world-preview" aria-hidden="true" data-drawn={drawn ? '' : undefined}></canvas>

<style>
  .world-preview {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    max-inline-size: none;
    display: block;
    pointer-events: none;
    opacity: 0;
  }

  .world-preview[data-drawn] {
    opacity: 1;
  }

  @media (prefers-reduced-motion: no-preference) {
    .world-preview {
      transition: opacity var(--duration-fade) var(--ease-fade);
    }
  }
</style>
