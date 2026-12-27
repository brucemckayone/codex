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

import type { Component } from 'svelte';
import { mayChooseLook } from '$lib/look/look';
import { LOOK_PREVIEW } from '$lib/look/preview';
import { sheetIsHere } from '$lib/look/sheet-is-here';
import { shownLook } from '$lib/look/shown';
import { logger } from '$lib/observability';
import { type DrawnPageId, drawnPageOf } from '$lib/portals/sales/drawn-pages';
import type { DrawnPageProps } from './props';

type Parts = () => Promise<
  [page: { default: Component<DrawnPageProps> }, sheet: { default: string }]
>;

const PAGES: Record<DrawnPageId, Parts> = {
  through: () =>
    Promise.all([
      import('./through/Through.svelte'),
      import('./through/through.css?url'),
    ]),
  gathering: () =>
    Promise.all([
      import('./gathering/Gathering.svelte'),
      import('./gathering/gathering.css?url'),
    ]),
  light: () =>
    Promise.all([
      import('./light/Light.svelte'),
      import('./light/light.css?url'),
    ]),
  touch: () =>
    Promise.all([
      import('./touch/Touch.svelte'),
      import('./touch/touch.css?url'),
    ]),
  around: () =>
    Promise.all([
      import('./around/Around.svelte'),
      import('./around/around.css?url'),
    ]),
};

export interface DrawnSalesPage {
  id: DrawnPageId;
  /** What the pages share, drawn round {@link Page}. */
  Shell: typeof import('./SalesPage.svelte').default;
  Page: Component<DrawnPageProps>;
  /** The addresses of its stylesheets, in the order they apply. */
  sheets: readonly string[];
}

async function partsOf(id: DrawnPageId): Promise<DrawnSalesPage> {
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
  const id = drawnPageOf(design);
  const parts = partsOf(id).catch((error: unknown) => {
    logger.warn('A drawn sales page did not load', {
      page: id,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  });
  const { org } = await parent();
  return shownLook(org) === 'drawn' ? parts : null;
}
