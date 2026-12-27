/**
 * What this person has here, handed down from the org layout to the shared
 * cards (JourneyCard, ContentCard), so that no page has to say it and none
 * that draws a card with a price can forget to (Codex-3p1wp).
 *
 * A VISITOR, and any page outside a space, has `here` null: nothing was asked
 * of them and a card says its price. Somebody INSIDE is shown a price only for
 * what is known not to be theirs: while it is on its way, and where it could
 * not be read, the card says none.
 *
 * It asks the server nothing: the answers are in the sets the frame brings
 * (`./held-here`), and that file comes only once a card with a price asks.
 */
import { getContext, setContext } from 'svelte';
import { browser } from '$app/environment';
import type { PortalCardWords } from '$lib/components/journeys/journey-entry-card';
import type { JourneyCardView } from '$lib/page-builder';

/** What a thing with a price is to them. `open`: by their plan, a portal of theirs, or the team. */
export type Has = 'asks' | 'bought' | 'open' | 'unknown';

/** What tells whose a portal is. A row without it is never said to be for sale to somebody inside. */
export type HeldPortal = Partial<
  Pick<
    JourneyCardView,
    'pageId' | 'courseId' | 'priceCents' | 'includedInTierIds'
  >
>;

export interface Held {
  portal(portal: HeldPortal): Has;
  piece(id: string): Has;
}

/** Not known, so not said: left out, a card would read the portal's own price. */
export const NOT_SAID: PortalCardWords = {
  priceCents: null,
  membershipLabel: null,
  accessLabel: null,
};

const KEY = Symbol('held');
const NOBODY: { readonly here: Held | null } = { here: null };

/** Call it as the org layout is made. */
export function provideHeld(of: {
  inside: () => boolean;
  orgId: () => string;
}): void {
  let read = $state.raw<Held | null>(null);
  let coming = false;
  function ask(): Has {
    if (browser && !coming) {
      coming = true;
      import('./held-here.svelte').then(
        ({ heldHere }) => {
          read = heldHere(of.orgId);
        },
        // Its file did not come: nothing is said, and the next card asks again.
        () => {
          coming = false;
        }
      );
    }
    return 'unknown';
  }
  const waiting: Held = { portal: ask, piece: ask };
  setContext(KEY, {
    get here() {
      return of.inside() ? (read ?? waiting) : null;
    },
  });
}

/** Called as a card is made. */
export function getHeld(): { readonly here: Held | null } {
  return getContext<typeof NOBODY | undefined>(KEY) ?? NOBODY;
}
