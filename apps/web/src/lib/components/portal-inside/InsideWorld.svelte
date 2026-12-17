<!--
  @component InsideWorld

  The portal's own world behind the whole inside (Codex-4mxee.11.1;
  prototype H round P8, `kit/portalspace.js`: `makeWorld` at the depth of the
  stage you are in, `stageArc`, held away from the words, `setQuiet`). It is
  the sales page's world (`SalesWorld`), on the inside's own page: dark like
  a film, in the cover's colours, deeper with each stage, and it travels when
  you move to another stage.

  It draws through the page's one WebGL context (`world-driver`, mode
  `page`), at most 0.4 MP and 30 frames a second; under reduced motion it is
  drawn once, still. Before its first frame, and with no WebGL2, the page's
  CSS ground of the same colours stands in (`.ins-glow`). There is no veil,
  scrim, band or glow over it: it keeps its own light away from the words.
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
    /** The stage you are in's place in the story. */
    arc: WorldArc;
    /** The words on screen it keeps its light from. */
    words: () => Element[];
    /** Its colours, as the page's CSS variables (H `paintColours`). */
    onpaint: (vars: Record<string, string>) => void;
    /** Its first frame is on the screen. */
    ondrawn: () => void;
  }

  const { world, cover, name, arc, words, onpaint, ondrawn }: Props = $props();

  /** The CSS ground cannot hold its light from the words, so it stays under this (H). */
  const GLOW_CEILING = 0.08;

  let canvas: HTMLCanvasElement | undefined = $state();
  let handle: WorldHandle | null = null;
  let travel: Travel = restAt(untrack(() => arc), 0);

  $effect(() => {
    const el = canvas;
    const host = el?.closest('.ins');
    if (!el || !host) return;
    const inner = el.closest('.ins-in') ?? host;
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
    next?.live(true);
    return () => {
      next?.stop();
      if (handle === next) handle = null;
    };
  });

  // Another stage: the world travels there, or (reduced motion) is there.
  $effect(() => {
    const target = arc;
    untrack(() => {
      const now = performance.now();
      travel = prefersReducedMotion() ? restAt(target, now) : travelTo(travel, target, now);
      handle?.set({ arc: target });
    });
  });
</script>

<canvas bind:this={canvas} class="ins-light" aria-hidden="true"></canvas>
