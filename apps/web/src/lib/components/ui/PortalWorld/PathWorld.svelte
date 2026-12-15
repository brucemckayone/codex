<!--
  @component PathWorld

  Your portal on its own world (Codex-4mxee.10.3; prototype H rounds P6,
  P6c §6: `kit/portalfade.js` fadeWorlds, the decided `pfade=dark`): the
  portal's world behind its whole panel, at your place in its story (the
  stage you are on: deeper as you go, a dawn at the last), dark in both
  themes as the portal's own page is. Live, slowly, 30 frames a second at
  most; still under reduced motion.

  The words stand straight on it: no veil, scrim, band or glow. The world
  keeps its light away from them itself (the head's words, the stages, the
  next practice), and round the next practice's title it keeps the dim it
  had before it was lifted.

  Rendered as the panel's first child; the panel (`ForYouPortalPath`) writes
  what it drew on itself through `onworld`.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { cssColour, type Rgb, rgbCss, tame } from './world-colours';
  import { startWorld, type WorldHandle } from './world-driver';
  import type { PixelBox } from './world-lift';
  import { pathArc, type PortalWorldId } from './world-model';

  interface Props {
    world: PortalWorldId;
    cover: string | null;
    stages: readonly { state: string }[];
    finished: boolean;
    name: string;
    /**
     * What it drew, as a patch: drawn and the world's colour (`--pf-world`),
     * and the CSS ground's colours (`--pf-bg`, `--pf-g1`, `--pf-g2`), read
     * from the same palette: what shows before the first frame and with no
     * WebGL2.
     */
    onworld: (patch: { drawn?: boolean; tone?: string; bg?: string; g1?: string; g2?: string }) => void;
  }

  const { world, cover, stages, finished, name, onworld }: Props = $props();

  /** The CSS ground cannot hold its light from the words, so it stays under this. */
  const GLOW_CEILING = 0.08;

  let canvas: HTMLCanvasElement | undefined = $state();

  /** Where its world shows: outside the head (below it on a phone, beside it when wide). */
  function outsideHead(panel: Element, shot: { width: number; height: number }): PixelBox {
    const box = canvas?.getBoundingClientRect();
    const head = panel.querySelector('.pp__head')?.getBoundingClientRect();
    const W = shot.width;
    const H = shot.height;
    if (!box?.height || !box.width || !head) return [0, H >> 1, W, H - (H >> 1)];
    const below = Math.max(0, box.bottom - head.bottom) * box.width;
    const beside = Math.max(0, box.right - head.right) * box.height;
    if (below >= beside) {
      const y = Math.max(0, Math.min(H - 1, Math.round(((head.bottom - box.top) / box.height) * H)));
      return [0, y, W, H - y];
    }
    const x = Math.max(0, Math.min(W - 1, Math.round(((head.right - box.left) / box.width) * W)));
    return [x, 0, W - x, H];
  }

  /** Where you are, as text: a new `stages` array saying the same restarts nothing. */
  const place = $derived(`${stages.map((stage) => stage.state).join(',')}|${finished}`);

  $effect(() => {
    const el = canvas;
    const panel = el?.closest('.pp');
    if (!el || !panel) return;
    void place;
    const body = panel.querySelector('.pp__body');
    const handle: WorldHandle | null = startWorld({
      canvas: el,
      host: panel,
      name,
      mode: 'yours',
      world,
      cover,
      arc: untrack(() => pathArc(stages, finished)),
      ground: () => {
        // Its own scope's ground: the dark theme's, wherever the page is.
        const probe = document.createElement('i');
        probe.style.color = 'var(--color-background)';
        panel.appendChild(probe);
        const colour: Rgb | null = cssColour(getComputedStyle(probe).color);
        probe.remove();
        return colour ? { colour, dark: true } : null;
      },
      words: () => [
        ...panel.querySelectorAll('.pp__words'),
        ...(body ? [...body.children] : []),
      ],
      titles: () => [...panel.querySelectorAll('.pp__next-title, .pp__words')],
      showsIn: (shot) => outsideHead(panel, shot),
      onPalette: (palette, lights) => {
        onworld({
          bg: rgbCss(palette[3]),
          g1: rgbCss(tame(lights[0], GLOW_CEILING)),
          g2: rgbCss(tame(lights[1] ?? lights[0], GLOW_CEILING)),
        });
      },
      onDrawn: (tone) => onworld({ drawn: true, tone }),
    });
    handle?.live(true);
    return () => handle?.stop();
  });
</script>

<canvas bind:this={canvas} class="pp__world" aria-hidden="true"></canvas>

<style>
  /* Behind every part of the panel, the same size with it as without it. */
  .pp__world {
    position: absolute;
    inset: 0;
    z-index: -1;
    inline-size: 100%;
    block-size: 100%;
    max-inline-size: none;
    display: block;
    pointer-events: none;
    opacity: 0;
  }

  :global(.pp[data-fade-drawn]) > .pp__world {
    opacity: 1;
  }

  @media (prefers-reduced-motion: no-preference) {
    .pp__world {
      transition: opacity var(--duration-fade) var(--ease-fade);
    }
  }
</style>
