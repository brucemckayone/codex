<!--
  @component SalesWorld

  A portal's own world behind its whole sales page (Codex-4mxee.10.2;
  prototype H rounds P2, P3, P5b: `kit/portalworld.js` makeWorld): the world
  the creator chose, in the cover's colours (`pshade=cover`), on a dark ground
  like a film. It travels from chapter to chapter on a spring
  (`$lib/portals/sales/travel`), deeper with each stage and warming towards
  the close, and keeps its own light away from the words on screen: nothing
  lies between them.

  It draws through the page's one WebGL context (`world-driver`, mode
  `page`), at most 0.4 MP and 30 frames a second, and only while its page is
  shown; under reduced motion, or paused, it is drawn once, still. Before its
  first frame, and with no WebGL2, the page's CSS ground of the same colours
  stands in (`.pp-glow`).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { cssColour, type Rgb, rgbCss, tame } from '$lib/components/ui/PortalWorld/world-colours';
  import { startWorld, type WorldHandle } from '$lib/components/ui/PortalWorld/world-driver';
  import { prefersReducedMotion } from '$lib/components/ui/PortalWorld/world-gl';
  import type { PortalWorldId, WorldArc } from '$lib/components/ui/PortalWorld/world-model';
  import { restAt, type Travel, travelAt, travelTo } from '$lib/portals/sales/travel';

  interface Props {
    world: PortalWorldId;
    cover: string | null;
    name: string;
    /** The chapter on screen's place in the story. */
    arc: WorldArc;
    /** The page's pause. */
    still: boolean;
    /** The words on screen it keeps its light from. */
    words: () => Element[];
    /** Its colours, as the page's CSS variables (H `paintColours`). */
    onpaint: (vars: Record<string, string>) => void;
    /** Its first frame is on the screen. */
    ondrawn: () => void;
  }

  const { world, cover, name, arc, still, words, onpaint, ondrawn }: Props = $props();

  /** The CSS ground cannot hold its light from the words, so it stays under this (H). */
  const GLOW_CEILING = 0.08;

  let canvas: HTMLCanvasElement | undefined = $state();
  let handle: WorldHandle | null = null;
  let travel: Travel = restAt(untrack(() => arc), 0);

  $effect(() => {
    const el = canvas;
    const host = el?.closest('.spp');
    if (!el || !host) return;
    const inner = el.closest('.pp-in') ?? host;
    travel = restAt(untrack(() => arc), performance.now());
    const next = startWorld({
      canvas: el,
      host,
      name,
      mode: 'page',
      world,
      cover,
      arc: untrack(() => arc),
      ground: () => {
        // The page's own ground: its dark scope's, wherever the app's theme is.
        const probe = document.createElement('i');
        probe.style.color = 'var(--color-background)';
        inner.appendChild(probe);
        const colour: Rgb | null = cssColour(getComputedStyle(probe).color);
        probe.remove();
        return colour ? { colour, dark: true } : null;
      },
      words,
      arcNow: (now) => travelAt(travel, now).arc,
      onPalette: (palette, lights) => {
        const [l1, l2 = l1, l3 = l2] = lights;
        const vars: Record<string, string> = {
          '--pp-c1': rgbCss(palette[0]),
          '--pp-c2': rgbCss(palette[1]),
          '--pp-c3': rgbCss(palette[2]),
          '--pp-bg': rgbCss(palette[3]),
        };
        if (l1 && l2 && l3) {
          Object.assign(vars, {
            '--pp-g1': rgbCss(tame(l1, GLOW_CEILING)),
            '--pp-g2': rgbCss(tame(l2, GLOW_CEILING)),
            '--pp-g3': rgbCss(tame(l3, GLOW_CEILING)),
            '--pp-l1': rgbCss(l1),
            '--pp-l2': rgbCss(l2),
            '--pp-l3': rgbCss(l3),
          });
        }
        onpaint(vars);
      },
      onDrawn: () => ondrawn(),
    });
    handle = next;
    next?.live(!untrack(() => still));
    return () => {
      next?.stop();
      if (handle === next) handle = null;
    };
  });

  // A new chapter: the world travels there, or (still, reduced motion) is there.
  $effect(() => {
    const target = arc;
    untrack(() => {
      const now = performance.now();
      travel = still || prefersReducedMotion() ? restAt(target, now) : travelTo(travel, target, now);
      handle?.set({ arc: target });
    });
  });

  $effect(() => {
    const on = !still;
    untrack(() => handle?.live(on));
  });
</script>

<canvas bind:this={canvas} class="pp-light" aria-hidden="true"></canvas>
