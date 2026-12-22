/**
 * The world's travel between chapters (Codex-4mxee.10.2; prototype H round
 * P5b, `kit/portalworld.js` setArc): a critically damped spring at half the
 * motion language's travel speed (H: `--mo-travel-response`, 0.46 s, twice
 * over), so the world moves slower than the page. It sets off gently, and a
 * chapter named mid-way is travelled to from where the world is, at the speed
 * it has. PURE: the caller reads it each frame.
 */
import type { WorldArc } from '$lib/components/ui/PortalWorld/world-model';

const RESPONSE_S = 0.46;
/** Radians a second: once round in twice the travel spring's response. */
const RATE = (2 * Math.PI) / (2 * RESPONSE_S);
const KEYS = ['travel', 'depth', 'dawn', 'phase'] as const;
type Key = (typeof KEYS)[number];

export interface Travel {
  target: WorldArc;
  /** Where it set off from, less the target, and its speed then. */
  x0: Record<Key, number>;
  v0: Record<Key, number>;
  /** When it set off (ms). */
  t0: number;
}

const zeros = (): Record<Key, number> => ({
  travel: 0,
  depth: 0,
  dawn: 0,
  phase: 0,
});

/** At rest at `arc`. */
export function restAt(arc: WorldArc, now: number): Travel {
  return { target: { ...arc }, x0: zeros(), v0: zeros(), t0: now };
}

/** Where it is, and how fast it moves, at `now`. */
export function travelAt(
  travel: Travel,
  now: number
): { arc: WorldArc; speed: Record<Key, number>; resting: boolean } {
  const t = Math.max(0, (now - travel.t0) / 1000);
  const e = Math.exp(-RATE * t);
  const arc = { ...travel.target };
  const speed = zeros();
  let resting = true;
  for (const key of KEYS) {
    const b = travel.v0[key] + RATE * travel.x0[key];
    const d = e * (travel.x0[key] + b * t);
    const v = e * (b - RATE * (travel.x0[key] + b * t));
    arc[key] = travel.target[key] + d;
    speed[key] = v;
    if (Math.abs(d) >= 0.001 || Math.abs(v) >= 0.01) resting = false;
  }
  if (resting) return { arc: { ...travel.target }, speed: zeros(), resting };
  return { arc, speed, resting };
}

/** Set off for `target` from wherever it is at `now`. */
export function travelTo(
  travel: Travel,
  target: WorldArc,
  now: number
): Travel {
  const { arc, speed } = travelAt(travel, now);
  const x0 = zeros();
  for (const key of KEYS) x0[key] = arc[key] - target[key];
  return { target: { ...target }, x0, v0: speed, t0: now };
}
