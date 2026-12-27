/**
 * Which sales page a portal draws: a page of its own making, with its own
 * scenes, chosen by the creator (`landing_pages.design.page`). The public page
 * reads it in the browser, so it is kept clear of any schema.
 *
 * Absent, and any value not listed here, is {@link DEFAULT_PORTAL_PAGE}. The
 * order is the studio's: it is how the choices are shown.
 */
export const PORTAL_PAGE_IDS = [
  'gathering',
  'through',
  'light',
  'touch',
  'around',
  'between',
  'unfold',
  'letters',
] as const;
export type PortalPageId = (typeof PORTAL_PAGE_IDS)[number];

/** The sales page a portal draws until its creator picks one. */
export const DEFAULT_PORTAL_PAGE: PortalPageId = 'gathering';

export function isPortalPageId(value: unknown): value is PortalPageId {
  return PORTAL_PAGE_IDS.some((id) => id === value);
}
