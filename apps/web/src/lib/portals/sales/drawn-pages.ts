/**
 * The sales pages the app can draw, in the order to offer them, and which of
 * them draws a portal. What a creator is offered (the studio's picker) and
 * what is drawn (`$lib/components/portal-page/drawn`, whose map is typed by
 * this list) can so never differ: a page is named here when it is drawn there.
 *
 * It names the pages and imports none of them. PURE.
 */
import {
  DEFAULT_PORTAL_PAGE,
  isPortalPageId,
  type PortalPageId,
} from '@codex/validation/pure';

export const DRAWN_PAGES = ['touch'] as const satisfies readonly PortalPageId[];

export type DrawnPageId = (typeof DRAWN_PAGES)[number];

/** What stands in for a page that is not in the app yet. */
const STAND_IN: DrawnPageId = 'touch';

/** The page a portal's design names: anything unset or unknown is the default. */
export function pageIdOf(design: unknown): PortalPageId {
  const chosen =
    typeof design === 'object' && design !== null && 'page' in design
      ? design.page
      : undefined;
  return isPortalPageId(chosen) ? chosen : DEFAULT_PORTAL_PAGE;
}

/** The page that draws a portal: the one its design names, or the one standing in for it. */
export function drawnPageOf(design: unknown): DrawnPageId {
  const named = pageIdOf(design);
  return DRAWN_PAGES.find((page) => page === named) ?? STAND_IN;
}
