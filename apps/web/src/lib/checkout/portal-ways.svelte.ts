/**
 * A portal's checkout, for either look (Codex-2pryk.2.4.4): which way in is
 * chosen, what is sent for it, and what stands where the button does. Each
 * look draws that; none works it out again.
 *
 * WHAT IS SENT: the portal's slug and the chosen way's id, by the form's own
 * fields (`journeySlug`, `offerId`), and nothing else. No price, plan or
 * course leaves the page: the server resolves them again from those two, so
 * nothing drawn here can change what is charged. It is a real form post, so
 * it works with no script as well.
 *
 * Call it as the page is made: it holds what they chose.
 */
import { buildJourneyUrl } from '@codex/urls';
import { page } from '$app/state';
import type { OfferPath } from '$lib/page-builder/offer-paths';
import { startJourneyCheckout } from '$lib/remote/journey-checkout.remote';
import { sent } from '$lib/utils/remote-form';
import * as m from '$paraglide/messages';

/** What it needs of the page's load. */
export interface PortalWaysGiven {
  course: { id: string; slug: string };
  /** From the offer read alone (`offer-paths.ts`). Empty: it is not on sale. */
  offers: readonly OfferPath[];
  /** `?offer=` where it names a real one, else the one recommended, else the first. */
  preselectedOfferId: string | null;
}

export type PortalWays = ReturnType<typeof portalWays>;

export function portalWays(given: () => PortalWaysGiven) {
  /** Their own choice. It stays theirs when the page is read again. */
  let picked = $state<string | null>(null);
  const there = (id: string | null): OfferPath | undefined =>
    given().offers.find((offer) => offer.id === id);
  /**
   * Theirs where it is still offered, else the one recommended, else the
   * first: always one that is there, so the one marked is the one that is
   * said and the one that is sent.
   */
  const chosen = $derived(
    there(picked) ?? there(given().preselectedOfferId) ?? given().offers[0]
  );
  /** What they asked for, here or in the address they came by. */
  const asked = $derived(picked ?? page.url.searchParams.get('offer'));

  /**
   * Not the bare form object: it cleared the form after every answer. Refused
   * once, no way in was chosen any more while the page still showed theirs,
   * so the next press sent none and nothing happened. Nothing is cleared
   * here, and a request that never got through is said in the form instead of
   * taking the page.
   */
  let lost = $state(false);
  const attrs = startJourneyCheckout.enhance(async ({ submit }) => {
    lost = false;
    lost = !(await sent(submit, () => {}));
  });

  const to = (surface: 'sales' | 'dashboard') => {
    const { slug, id } = given().course;
    return buildJourneyUrl(page.url, { slug, id }, { surface });
  };

  return {
    /** For the `<form>`: spread it. */
    attrs,
    /** Undefined only where nothing is on sale. */
    get chosen() {
      return chosen;
    },
    /**
     * The way they asked for is no longer offered, and another stands in its
     * place at another price: to be said, and read out.
     */
    get gone() {
      return !!asked && !!chosen && !there(asked);
    },
    choose(way: string) {
      picked = way;
    },
    /** A press is out: the next one waits. */
    get sending() {
      return startJourneyCheckout.pending > 0;
    },
    /** What did not work, to be read out: the server's own words, or that it never got through. */
    get problem(): string | null {
      if (lost) return m.checkout_refusal_problem();
      const { result } = startJourneyCheckout;
      return result?.success === false ? result.error : null;
    },
    /** The portal's own page. */
    get salesHref() {
      return to('sales');
    },
    /** Inside it, for somebody who has it already. */
    get insideHref() {
      return to('dashboard');
    },
  };
}
