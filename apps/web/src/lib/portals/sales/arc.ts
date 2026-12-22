/**
 * Where a sales page's world stands at a chapter (H portalworld.js AROUND):
 * kept apart from the chapters' words (`chapters.ts`, which reads every
 * block's definition and the offer's paths), so the held sales page
 * (`SalesHeld`) draws its glow at the first chapter's depth without reading
 * them (Codex-4mxee.10.18 step 7: what the held page reads in the background
 * is only what it draws).
 */
import type { WorldArc } from '$lib/components/ui/PortalWorld/world-model';
import type { Chapter } from './chapters';

/** The opening at the surface, the close in the dawn's warmth (H portalworld.js AROUND). */
export const AROUND = {
  film: { depth: 0.1, dawn: 0, phase: 0.5 },
  price: { depth: 0.1, dawn: 0.85, phase: 0.5 },
} as const;

/** The world's arc at a chapter: its own, travelling to its place. */
export function arcAt(chapters: readonly Chapter[], i: number): WorldArc {
  return { travel: i, ...(chapters[i]?.arc ?? AROUND.film) };
}
