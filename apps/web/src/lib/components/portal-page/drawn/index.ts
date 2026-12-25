/**
 * The drawn sales pages: which one a portal uses, and its parts, read only for
 * a space whose look is drawn. Every other space gets null, keeps today's page
 * and downloads none of this.
 *
 * To add a page: draw it in its own folder (its component takes
 * `DrawnPageProps`), give it a stylesheet scoped under its own class, and name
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
import { browser } from '$app/environment';
import type { lookOf } from '$lib/look/look';
import { shownLook } from '$lib/look/pages';
import { LOOK_PREVIEW } from '$lib/look/preview';
import type { DrawnPageProps } from './props';

type Parts = () => Promise<{
  page: { default: Component<DrawnPageProps> };
  sheet: { default: string };
}>;

const PAGES: Partial<Record<PortalPageId, Parts>> = {
  touch: async () => ({
    page: await import('./touch/Touch.svelte'),
    sheet: await import('./touch/touch.css?url'),
  }),
};
/** What a portal is drawn with until its own page is in the app. */
const FALLBACK: PortalPageId = 'touch';

export interface DrawnSalesPage {
  id: PortalPageId;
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

/**
 * Its stylesheet is there before the page is drawn: without this a move from
 * another place shows the words unstyled for a moment. On the server the
 * page's own `<link>` does it. A sheet that does not come is not waited for.
 */
function sheetReady(href: string): Promise<void> {
  const there = [...document.querySelectorAll('link')].some(
    (link) => link.getAttribute('href') === href
  );
  if (there) return Promise.resolve();
  return new Promise((ok) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = link.onerror = () => ok();
    document.head.appendChild(link);
    setTimeout(ok, 3000);
  });
}

/**
 * The page that draws this portal, or null for today's. It follows the look
 * being tried on in the brand page, as every drawn page does.
 */
export async function drawnSalesPage(
  { depends }: { depends: (dep: `${string}:${string}`) => void },
  org: Parameters<typeof lookOf>[0],
  design: unknown
): Promise<DrawnSalesPage | null> {
  depends(LOOK_PREVIEW);
  if (shownLook(org) !== 'drawn') return null;
  const wanted = pageIdOf(design);
  const id = PAGES[wanted] ? wanted : FALLBACK;
  const parts = PAGES[id];
  if (!parts) return null;
  const [shell, shellSheet, { page, sheet }] = await Promise.all([
    import('./SalesPage.svelte'),
    import('./shell.css?url'),
    parts(),
  ]);
  const sheets = [shellSheet.default, sheet.default];
  if (browser) await Promise.all(sheets.map(sheetReady));
  return {
    id,
    Shell: shell.default,
    Page: page.default,
    sheets,
  };
}
