export { default as CardWorld } from './CardWorld.svelte';
export { type CardGround, cardGround } from './card-ground';
export { default as PathWorld } from './PathWorld.svelte';
export { default as WorldPreview } from './WorldPreview.svelte';
export {
  DEFAULT_WORLD,
  PORTAL_WORLD_IDS,
  type PortalWorldId,
  resolveWorld,
} from './world-model';

/** What a portal card stands on, as its world drew it (`StyledCard`'s `ground`). */
export interface CardWorldState {
  kind: 'world' | 'tint';
  world: string;
  /** Its cover carries its own lettering: it falls away less far (H `data-lettered`). */
  lettered?: boolean;
  /** Its first frame (or its tint) has landed: the card may show it. */
  drawn: boolean;
  /** The world's colour as drawn: `--pf-world`. */
  tone?: string;
  /** A world card's lift and pace (dim, hold, pace), for the probes. */
  measure?: string;
}
