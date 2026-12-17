/**
 * The Front's world, what both of its drawers read (Codex-4mxee.12.1, 12.3):
 * the moving world behind the first screen and the close (`FrontWorld`), and
 * the poster the studio bakes from the same view (`front-poster-bake.ts`), so
 * the two draw the same picture: the same world, the same moment in its
 * story, the same ground and lights, and the same words kept dark.
 */

import {
  cssColour,
  type Rgb,
} from '$lib/components/ui/PortalWorld/world-colours';
import type {
  PortalWorldId,
  WorldArc,
} from '$lib/components/ui/PortalWorld/world-model';

/** One of the portals' worlds, Water, for every org (H `FRONT_WORLD`). */
export const FRONT_WORLD: PortalWorldId = 'water';

/** Where in the story (H `ARC`): a portal's opening and close. */
export const FRONT_ARC: Record<'top' | 'close', WorldArc> = {
  top: { travel: 0, depth: 0.1, dawn: 0, phase: 0.5 },
  close: { travel: 0, depth: 0.1, dawn: 0.85, phase: 0.5 },
};

/** The brand's shader colours, when it set its own (`shader-use-custom-colors`). */
const SHADER_LIGHTS = [
  ['--color-brand-primary', '--brand-shader-color-primary'],
  ['--color-brand-secondary', '--brand-shader-color-secondary'],
  ['--color-brand-accent', '--brand-shader-color-accent'],
] as const;

/**
 * With the shader's own colours on, its three stand in for the brand's on
 * this block, and only here: the world reads its lights from the block.
 */
export function lightWithShader(host: HTMLElement): void {
  const style = getComputedStyle(host);
  if (
    style.getPropertyValue('--brand-shader-use-custom-colors').trim() !== '1'
  ) {
    return;
  }
  for (const [brand, shader] of SHADER_LIGHTS) {
    if (style.getPropertyValue(shader).trim()) {
      host.style.setProperty(brand, `var(${shader})`);
    }
  }
}

/** The world's ground: `--fr-world-ground`, read where it sits. */
export function worldGround(
  host: Element
): { colour: Rgb; dark: boolean } | null {
  const probe = document.createElement('i');
  probe.style.color = 'var(--fr-world-ground)';
  host.appendChild(probe);
  const colour = cssColour(getComputedStyle(probe).color);
  probe.remove();
  return colour ? { colour, dark: true } : null;
}

/** The words the first screen's world keeps its light from: the bar's, and the screen's own. */
export function topWords(top: Element): Element[] {
  const scope = top.closest('.fr');
  if (!scope) return [];
  return [
    scope.querySelector('.fr-bar__in'),
    ...top.querySelectorAll('.fr-top__words, .fr-top__foot'),
  ].filter((el): el is Element => el !== null);
}
