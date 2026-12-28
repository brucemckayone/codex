/**
 * What somebody inside has here, from the browser's copy of the org's sets
 * (`./held.svelte` hands it to the cards). It only reads the copy: a set that
 * is not in it yet, or could not be read, is `unknown`, and never "not theirs".
 */
import { orgCopy } from '$lib/org-copy/org-copy.svelte';
import type { Has, Held } from './held.svelte';
import { portalTakesOf, type Takes, takesOf } from './takes';
import { yoursIds } from './yours';

const HAS: Record<Takes['kind'], Has> = {
  open: 'open',
  bought: 'bought',
  members: 'asks',
  followers: 'asks',
  price: 'asks',
  unsaid: 'unknown',
};

export function heldHere(orgId: () => string): Held {
  const sets = $derived(orgCopy.sets(orgId()));
  const access = $derived(sets?.standing?.ok ? sets.standing.value : null);
  const yours = $derived(
    sets?.activity?.yours?.ok ? yoursIds(sets.activity.yours) : null
  );
  const pieces = $derived(
    new Map(
      Object.values(sets?.catalogue?.kinds ?? {})
        .flatMap((kind) => (kind.ok ? kind.pieces : []))
        .map((piece) => [piece.id, piece])
    )
  );
  return {
    portal({ pageId, courseId, priceCents = null, includedInTierIds = [] }) {
      if (!access || !yours || !pageId || !courseId) return 'unknown';
      const portal = { pageId, courseId, priceCents, includedInTierIds };
      return HAS[portalTakesOf(portal, access, yours).kind];
    },
    piece(id) {
      if (!access) return 'unknown';
      const piece = pieces.get(id);
      if (piece) return HAS[takesOf(piece, access).kind];
      // Not one the copy holds: whether their plan opens it cannot be told.
      if (access.bought.includes(id)) return 'bought';
      if (access.team || access.inPortals?.includes(id)) return 'open';
      return access.tierId === null ? 'asks' : 'unknown';
    },
  };
}
