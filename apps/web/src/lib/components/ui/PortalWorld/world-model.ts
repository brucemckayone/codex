/**
 * Which world a portal lives in, and how its stages move it (Codex-4mxee.10.1;
 * prototype H rounds P2, P3: `kit/portalworld.js` worldOf, stageArc). PURE.
 *
 * None is made from the picture: each world is ready-made, a light of its own
 * kind (Night's moon is part of Night, whatever the cover shows), drawn in the
 * portal's cover's colours and moved by its stages. The creator picks one in
 * the studio; a portal nobody has chosen for is Mist (H's decided
 * `pworld=own`).
 */

import {
  isPortalWorldId,
  PORTAL_WORLD_IDS,
  type PortalWorldId,
} from '$lib/page-builder/kit/model/ids';

// The world ids are the page kit's contract (`kit/model/ids.ts`, twinned in
// `@codex/validation`): a portal's page saves one in its design.
export { PORTAL_WORLD_IDS, type PortalWorldId };

/** A portal nobody has chosen a world for. */
export const DEFAULT_WORLD: PortalWorldId = 'mist';

/** The world a stored value names, or Mist for none or an unknown one. */
export function resolveWorld(stored: string | null | undefined): PortalWorldId {
  return isPortalWorldId(stored) ? stored : DEFAULT_WORLD;
}

/**
 * Where a world stands in its portal's story.
 *  - travel: which chapter or stage it is at (0, 1, 2 …); moves the light.
 *  - depth: 0 at the surface, 1 the darkest.
 *  - dawn: a warm light rising from below, 0 to 1.
 *  - phase: where the stage sits on the path, 0 to 1 (Night's moon waxes to
 *    full at the middle of the path and wanes after).
 */
export interface WorldArc {
  travel: number;
  depth: number;
  dawn: number;
  phase: number;
}

/** A stage's mood: the creator's word for it, else its place in the path. */
export const STAGE_MOODS = {
  surface: { depth: 0.12, dawn: 0 },
  deeper: { depth: 0.6, dawn: 0 },
  darkest: { depth: 1, dawn: 0 },
  dawn: { depth: 0.3, dawn: 1 },
} as const;
export type StageMood = keyof typeof STAGE_MOODS;

/**
 * The owner's arc: "deeper with each stage down, darkest in The dark, a dawn
 * at The return". Each stage is deeper than the last, the darkest just before
 * the end, and the last stage a dawn. Four stages give exactly 0.3, 0.65, 1
 * and a dawn, with no settings at all.
 */
export function stageArc(
  index: number,
  count: number,
  mood?: string | null
): Omit<WorldArc, 'travel'> {
  const phase = count > 1 ? (index + 0.5) / count : 0.5;
  if (mood && Object.hasOwn(STAGE_MOODS, mood)) {
    return { ...STAGE_MOODS[mood as StageMood], phase };
  }
  if (count <= 1) return { depth: 0.6, dawn: 0, phase };
  if (index === count - 1) return { depth: 0.3, dawn: 1, phase };
  return {
    depth: count === 2 ? 0.6 : 0.3 + 0.7 * (index / (count - 2)),
    dawn: 0,
    phase,
  };
}

/** A card: its world at the portal's first stage (H `cardWorlds`). */
export function cardArc(stageCount: number): WorldArc {
  return { travel: 0, ...stageArc(0, Math.max(1, stageCount)) };
}

/**
 * Your place in the story: the stage you are on, or the last once you have
 * walked it all (H `kit/portalfade.js` arcFor).
 */
export function pathArc(
  stages: readonly { state: string }[],
  finished: boolean
): WorldArc {
  const count = Math.max(1, stages.length);
  let index = stages.findIndex((stage) => stage.state === 'now');
  if (index < 0) index = finished ? count - 1 : 0;
  return { travel: index, ...stageArc(index, count) };
}
