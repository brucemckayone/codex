/**
 * The drawn sales pages: which one a portal uses, and its parts, read only for
 * a space whose look is drawn. Every other space gets null, keeps today's page
 * and downloads none of this.
 *
 * To add a page: draw it in its own folder (its component takes
 * `DrawnPageProps`), give it a stylesheet scoped under its own class, and name
 * it in DRAWN_PAGES (`$lib/portals/sales/drawn-pages`): the types then ask for
 * it in PAGES. A drawn component has no `<style>`: Kit links the styles of
 * everything a page can import, dynamic imports too, so one would reach every
 * space (`$lib/look/pages`).
 */

import {
  DEFAULT_PORTAL_PAGE,
  isPortalPageId,
  type PortalPageId,
} from '@codex/validation/pure';
import type { Component } from 'svelte';
import { mayChooseLook } from '$lib/look/look';
import { shownLook } from '$lib/look/pages';
import { LOOK_PREVIEW } from '$lib/look/preview';
import { sheetIsHere } from '$lib/look/sheet-is-here';
import { logger } from '$lib/observability';
import type { DrawnPageId } from '$lib/portals/sales/drawn-pages';
import type { DrawnPageProps } from './props';

type Parts = () => Promise<
  [page: { default: Component<DrawnPageProps> }, sheet: { default: string }]
>;

const PAGES: Record<DrawnPageId, Parts> = {
  touch: () =>
    Promise.all([
      import('./touch/Touch.svelte'),
      import('./touch/touch.css?url'),
    ]),
};
/** What a portal is drawn with until its own page is in the app. */
const FALLBACK: DrawnPageId = 'touch';

const isDrawn = (id: PortalPageId): id is DrawnPageId => id in PAGES;

export interface DrawnSalesPage {
  id: DrawnPageId;
  /** What the pages share, drawn round {@link Page}. */
  Shell: typeof import('./SalesPage.svelte').default;
  Page: Component<DrawnPageProps>;
  /** The addresses of its stylesheets, in the order they apply. */
  sheets: readonly string[];
}

/** The page a portal's design names: anything unset or unknown is the default. */
export function pageIdOf(design: unknown): PortalPageId {
  const chosen =
    typeof design === 'object' && design !== null && 'page' in design
      ? design.page
      : undefined;
  return isPortalPageId(chosen) ? chosen : DEFAULT_PORTAL_PAGE;
}

async function partsOf(design: unknown): Promise<DrawnSalesPage> {
  const wanted = pageIdOf(design);
  const id = isDrawn(wanted) ? wanted : FALLBACK;
  const [shell, shellSheet, [page, sheet]] = await Promise.all([
    import('./SalesPage.svelte'),
    import('./shell.css?url'),
    PAGES[id](),
  ]);
  // The address to link is the one that came, not always the one asked for.
  const sheets = await Promise.all(
    [shellSheet.default, sheet.default].map(sheetIsHere)
  );
  return { id, Shell: shell.default, Page: page.default, sheets };
}

interface LoadEvent {
  depends: (dep: `${string}:${string}`) => void;
  params: { slug?: string };
  parent: () => Promise<{ org: Parameters<typeof shownLook>[0] }>;
}

/**
 * The page that draws this portal, or null for today's. It follows the look
 * being tried on in the brand page, as every drawn page does.
 *
 * Where the space may have the look, its parts are asked for before the
 * layout has answered: one wait, not two. When they do not come (a new
 * version went out while the tab was open), today's page sells the portal: an
 * error page would sell nothing.
 */
export async function drawnSalesPage(
  { depends, params, parent }: LoadEvent,
  design: unknown
): Promise<DrawnSalesPage | null> {
  if (!mayChooseLook(params.slug)) return null;
  depends(LOOK_PREVIEW);
  const parts = partsOf(design).catch((error: unknown) => {
    logger.warn('A drawn sales page did not load', {
      page: pageIdOf(design),
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  });
  const { org } = await parent();
  return shownLook(org) === 'drawn' ? parts : null;
}
