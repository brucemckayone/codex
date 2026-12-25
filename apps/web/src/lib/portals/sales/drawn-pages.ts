/**
 * The sales pages the app can draw, in the order to offer them. What a creator
 * is offered (the studio's picker) and what is drawn
 * (`$lib/components/portal-page/drawn`, whose map is typed by this list) can so
 * never differ: a page is named here when it is drawn there.
 *
 * It names the pages and imports none of them.
 */
import type { PortalPageId } from '@codex/validation/pure';

export const DRAWN_PAGES = ['touch'] as const satisfies readonly PortalPageId[];

export type DrawnPageId = (typeof DRAWN_PAGES)[number];
