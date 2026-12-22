/**
 * Before a local-first place draws in the browser (Org Home part 10.10,
 * Codex-4mxee.10.10): the parts its first page is drawn from
 * (`partsDrawnAt`) are in the copy. On a move they already are, so it asks
 * nothing. Only when the copy has none (the visit began on the studio, which
 * brings no sets) is the set asked for, once, as Watch's load does.
 *
 * Apart from `./place-sets`, which For you draws through too: only the
 * places' loads call this, so only they download the places' table.
 */
import { CACHE_PRESETS } from '@codex/constants';
import { browser } from '$app/environment';
import { orgCopy } from './org-copy.svelte';
import { setsOfParts } from './parts';
import type { FrameSets } from './place-sets';
import { partsDrawnAt } from './places';

/**
 * Before a place draws in the browser: the parts its first page draws are
 * in the copy. The frame's are taken first, so this asks for a set only when
 * neither the copy nor the frame holds a part it draws.
 */
export async function ensureDrawn(
  org: { id: string; slug: string },
  routeId: string | null,
  frame: FrameSets
): Promise<void> {
  if (!browser) return;
  if (frame.sets) orgCopy.take(frame.sets);
  const drawn = partsDrawnAt(routeId);
  const missing = () => drawn.filter((part) => !orgCopy.holds(org.id, part));
  if (missing().length === 0) return;
  // A first page that streamed them (it was not this place): wait for that
  // answer, already on its way, rather than asking again.
  const streamed = frame.setsLater ? await frame.setsLater : null;
  if (streamed) orgCopy.take(streamed);
  const still = missing();
  if (still.length > 0) {
    await orgCopy.refresh({ id: org.id, slug: org.slug }, setsOfParts(still));
  }
}

/**
 * A local-first place's load: the page is this person's own, so it is never
 * shared-cached (a header that only has an effect while the server draws the
 * first page), and the parts it draws are in the copy before it draws
 * (`ensureDrawn`).
 */
export async function drawPlace(
  event: {
    route: { id: string | null };
    setHeaders: (headers: Record<string, string>) => void;
  },
  org: { id: string; slug: string },
  frame: FrameSets
): Promise<void> {
  event.setHeaders({ 'Cache-Control': CACHE_PRESETS.private });
  await ensureDrawn(org, event.route.id, frame);
}
