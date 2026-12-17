<!--
  @component FrontWorld

  The org's own world behind the Front's first screen or its close (H
  `kit/frontworld.js`; MERGE.md "ShaderHero vs portalworld"): one of the
  portals' worlds, Water, for every org, drawn by the portals' engine
  (`PortalWorld/world-driver`, mode `page`) through the page's ONE WebGL
  context, never a second. In the brand's colours, or its shader's own when
  it set them; it keeps its light away from the words on screen itself, so
  no veil sits over it.

  It starts after the page has loaded and the browser is idle, and never
  under reduced motion: the poster under it is the still. At most 0.4 MP and
  30 frames a second, only on the screen and in a shown tab (the renderer's
  own rules). Before its first frame, and with no WebGL2, the poster shows.
-->
<script lang="ts">
  import { cssColour, type Rgb } from '$lib/components/ui/PortalWorld/world-colours';
  import { startWorld } from '$lib/components/ui/PortalWorld/world-driver';
  import { prefersReducedMotion } from '$lib/components/ui/PortalWorld/world-gl';
  import type { WorldArc } from '$lib/components/ui/PortalWorld/world-model';

  interface Props {
    /** The first screen's world (at the surface) or the close's (in the dawn's warmth). */
    at: 'top' | 'close';
    /** The words it keeps its light from. */
    words: () => Element[];
  }

  const { at, words }: Props = $props();

  /** Where in the story (H `ARC`): a portal's opening and close. */
  const ARC: Record<'top' | 'close', WorldArc> = {
    top: { travel: 0, depth: 0.1, dawn: 0, phase: 0.5 },
    close: { travel: 0, depth: 0.1, dawn: 0.85, phase: 0.5 },
  };

  /** The brand's shader colours, when it set its own (`shader-use-custom-colors`). */
  const SHADER_LIGHTS = [
    ['--color-brand-primary', '--brand-shader-color-primary'],
    ['--color-brand-secondary', '--brand-shader-color-secondary'],
    ['--color-brand-accent', '--brand-shader-color-accent'],
  ] as const;

  let canvas: HTMLCanvasElement | undefined = $state();
  let drawn = $state(false);

  /** The world's ground: `--fr-world-ground`, read where it sits. */
  function groundOf(host: Element): { colour: Rgb; dark: boolean } | null {
    const probe = document.createElement('i');
    probe.style.color = 'var(--fr-world-ground)';
    host.appendChild(probe);
    const colour = cssColour(getComputedStyle(probe).color);
    probe.remove();
    return colour ? { colour, dark: true } : null;
  }

  $effect(() => {
    const el = canvas;
    // The host is the whole block, words and all: the renderer draws a view
    // only while its own host shows at its middle, and the words are there.
    const host = el?.closest('.fr-top, .fr-close');
    if (!el || !host || prefersReducedMotion()) return;
    // The lights are read from the host: with the shader's own colours on,
    // its three stand in for the brand's in this block, and only here.
    const style = getComputedStyle(host);
    if (style.getPropertyValue('--brand-shader-use-custom-colors').trim() === '1') {
      for (const [brand, shader] of SHADER_LIGHTS) {
        if (style.getPropertyValue(shader).trim()) {
          (host as HTMLElement).style.setProperty(brand, `var(${shader})`);
        }
      }
    }
    let stop: (() => void) | null = null;
    let cancelled = false;
    const begin = () => {
      if (cancelled || !el.isConnected) return;
      const handle = startWorld({
        canvas: el,
        host,
        name: at === 'close' ? 'The Front, its close' : 'The Front, its world',
        mode: 'page',
        world: 'water',
        cover: null,
        arc: ARC[at],
        ground: () => groundOf(host),
        words,
        onDrawn: () => {
          drawn = true;
        },
      });
      handle?.live(true);
      stop = () => handle?.stop();
    };
    // After load, when the browser is idle: the page's own work comes first.
    let idle = 0;
    const later = () => {
      // (Safari has no requestIdleCallback.)
      idle =
        typeof window.requestIdleCallback === 'function'
          ? window.requestIdleCallback(begin, { timeout: 1200 })
          : window.setTimeout(begin, 200);
    };
    if (document.readyState === 'complete') later();
    else window.addEventListener('load', later, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener('load', later);
      if ('cancelIdleCallback' in window) window.cancelIdleCallback(idle);
      window.clearTimeout(idle);
      stop?.();
    };
  });
</script>

<canvas
  bind:this={canvas}
  class="fr-world"
  width="2"
  height="2"
  aria-hidden="true"
  data-fr-world={at}
  data-fr-drawn={drawn ? '' : undefined}
></canvas>
