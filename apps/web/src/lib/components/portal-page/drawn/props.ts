/** What every drawn sales page is given, whichever one it is. */
import type { PortalWorldId } from '$lib/components/ui/PortalWorld/world-model';
import type { PortalDocument } from '$lib/portals/sales/document';
import type { DrawnBrand } from './brand';

export interface DrawnPageProps {
  doc: PortalDocument;
  brand: DrawnBrand;
  /** Somebody is signed in: nothing asks them to sign in. */
  signedIn: boolean;
  links: DrawnLinks;
  /** The guide's photograph. It is streamed, so it comes after the page. */
  guideImage: string | null;
  /**
   * The film's button: its words, once it is known what a press plays. Null
   * while that is being read, or when it turns out there is none; the page
   * keeps its room.
   */
  film: { label: string; play: () => void } | null;
  /** The weather the creator chose for the portal, for a page that has any. */
  world?: PortalWorldId | null;
}

export interface DrawnLinks {
  home: string;
  signIn: string;
  you: string;
  portals: string;
  /** The checkout. A way in is chosen on it with {@link OFFER_PARAM}. */
  checkout: string;
}

/** The checkout's own name for the way in it opens on (`checkoutUrlForPath`). */
export const OFFER_PARAM = 'offer';

/**
 * Sent to a page's `.dp` by the portal maker: bring this part into view
 * (`detail.part`, a `data-part`). The page that has gone there says so with
 * `preventDefault()`. The keyboard stays where it is: somebody is typing.
 */
export const GO_EVENT = 'portal-go';
