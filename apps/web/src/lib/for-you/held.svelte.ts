/**
 * What this person has here, handed down from the org layout to the shared
 * cards (JourneyCard, ContentCard), so that no page has to say it and none
 * that draws a card with a price can forget to (Codex-3p1wp).
 *
 * A VISITOR, and any page outside a space, has `here` null: nothing was asked
 * of them and a card says its price. Somebody INSIDE is shown a price only for
 * what is known not to be theirs: while it is on its way, and where it could
 * not be read, the card says none. Its line is kept (`priceHeld`), so the card
 * is one size before the answer and after it, whichever it is.
 *
 * In a space it asks the server nothing: the answers are in the sets the frame
 * brings (`./held-here`), and that file comes only once a card with a price
 * asks. On the creators' own address no sets come, so there the cards ask
 * (`provideHeldByAsking`).
 */
import { getContext, setContext } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { browser } from '$app/environment';
import type { JourneyCardView } from '$lib/page-builder';

/**
 * What a thing with a price is to them. `open`: by their plan, a portal of
 * theirs, or the team. `theirs`: open to them, and not known how.
 */
export type Has = 'asks' | 'bought' | 'open' | 'theirs' | 'unknown';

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

/** The most one ask may name (`CAN_VIEW_EACH_MAX` in @codex/validation, which would ship every schema). */
const AT_ONCE = 24;

/**
 * For the creators' own address, as its layout is made. A page's cards ask
 * together, in one request, after they are drawn, and about each piece once a
 * visit. `of` says who asks, by their id: nobody for a visitor, nor for a
 * creator on their own page, where they look at what they charge.
 *
 * What is asked and answered is kept by person. The layout can outlive one:
 * signed in as somebody else in another tab, this one takes them over without
 * a load, and what the first may open says nothing of the second.
 */
export function provideHeldByAsking(of: () => string | null | undefined): void {
  const answers = new SvelteMap<string, Has>();
  const asked = new Set<string>();
  const next = new Map<string, string[]>();
  const key = (who: string, id: string) => `${who} ${id}`;

  async function send(who: string) {
    const ids = next.get(who) ?? [];
    next.delete(who);
    for (let at = 0; at < ids.length; at += AT_ONCE) {
      const some = ids.slice(at, at + AT_ONCE);
      try {
        const { readMayOpenNow } = await import('$lib/remote/held.remote');
        const open = await readMayOpenNow(some);
        some.forEach((id, i) => {
          const may = open[i];
          if (may != null) answers.set(key(who, id), may ? 'theirs' : 'asks');
        });
      } catch {
        // Not read: they stay unknown, and no price is said.
      }
    }
  }

  const held: Held = {
    // No portal is drawn there, and nothing there could say whose one is.
    portal: () => 'unknown',
    piece(id) {
      const who = of();
      if (!who) return 'unknown';
      const has = answers.get(key(who, id));
      if (!has && browser && !asked.has(key(who, id))) {
        asked.add(key(who, id));
        const waiting = next.get(who);
        if (waiting) waiting.push(id);
        else {
          next.set(who, [id]);
          // Once every card of the page has been drawn, and out of the breath a
          // card works itself out in, where no state may change.
          setTimeout(send, 0, who);
        }
      }
      return has ?? 'unknown';
    },
  };
  setContext(KEY, {
    get here() {
      return of() ? held : null;
    },
  });
}

/** Called as a card is made. */
export function getHeld(): { readonly here: Held | null } {
  return getContext<typeof NOBODY | undefined>(KEY) ?? NOBODY;
}
