/**
 * Centralized navigation link definitions.
 *
 * All nav links used by Header, Sidebar, and MobileNav components
 * are defined here as the single source of truth.
 */

interface NavLink {
  href: string;
  label: string;
}

export type SidebarIcon =
  | 'dashboard'
  | 'content'
  | 'journeys'
  | 'media'
  | 'categories'
  | 'analytics'
  | 'team'
  | 'customers'
  | 'subscribers'
  | 'sales'
  | 'settings'
  | 'billing'
  | 'monetisation'
  | 'payouts'
  | 'agreements'
  | 'earnings'
  | 'brand';

export interface SidebarLink extends NavLink {
  icon: SidebarIcon;
}

/**
 * Studio sidebar — base links visible to all roles, in both studios. Who sees
 * which list is `studioMenu`'s to say (`./studio-access`).
 */
export const SIDEBAR_BASE_LINKS: SidebarLink[] = [
  { href: '/studio', label: 'Dashboard', icon: 'dashboard' },
  { href: '/studio/content', label: 'Content', icon: 'content' },
  { href: '/studio/media', label: 'Media', icon: 'media' },
];

/** An organisation's, for its admins and owner. The personal studio has none. */
export const SIDEBAR_ANALYTICS_LINK: SidebarLink = {
  href: '/studio/analytics',
  label: 'Analytics',
  icon: 'analytics',
};

/** Studio sidebar — admin-only links */
export const SIDEBAR_ADMIN_LINKS: SidebarLink[] = [
  { href: '/studio/journeys', label: 'Portals', icon: 'journeys' },
  { href: '/studio/brand', label: 'Brand', icon: 'brand' },
  { href: '/studio/categories', label: 'Categories', icon: 'categories' },
  { href: '/studio/team', label: 'Team', icon: 'team' },
  { href: '/studio/customers', label: 'Customers', icon: 'customers' },
  { href: '/studio/settings', label: 'Settings', icon: 'settings' },
];

/** Studio sidebar — owner-only links */
export const SIDEBAR_OWNER_LINKS: SidebarLink[] = [
  { href: '/studio/monetisation', label: 'Monetisation', icon: 'monetisation' },
  { href: '/studio/subscribers', label: 'Subscribers', icon: 'subscribers' },
  { href: '/studio/sales', label: 'Sales', icon: 'sales' },
  { href: '/studio/payouts', label: 'Payouts', icon: 'payouts' },
  { href: '/studio/billing', label: 'Billing', icon: 'billing' },
];

/** Studio sidebar — personal studio links (settings without admin gate) */
export const SIDEBAR_PERSONAL_LINKS: SidebarLink[] = [
  { href: '/studio/negotiations', label: 'Negotiations', icon: 'agreements' },
  { href: '/studio/sales', label: 'Sales', icon: 'sales' },
  { href: '/studio/earnings', label: 'Earnings', icon: 'earnings' },
  { href: '/studio/settings', label: 'Settings', icon: 'settings' },
];

/** Account settings sub-navigation */
export const ACCOUNT_NAV: NavLink[] = [
  { href: '/account', label: 'Profile' },
  { href: '/account/subscriptions', label: 'Subscriptions' },
  { href: '/account/payment', label: 'Payments' },
  { href: '/account/notifications', label: 'Notifications' },
];

// ── Rail Navigation (sidebar rail for platform/org) ──────────────────

export type RailIcon =
  | 'home'
  | 'compass'
  | 'tag'
  | 'library'
  | 'search'
  | 'users'
  | 'life-buoy'
  | 'route';

interface RailNavLink extends NavLink {
  icon: RailIcon;
  /**
   * The path prefix that marks this place as the one you are on, when it is
   * not the link's own path (two places can share a page until epics 5 to 7
   * build their own), or the prefixes when a place spans several (Browse:
   * the kinds' views, a topic's page and Explore).
   */
  match?: string | readonly string[];
}

/** Platform sidebar rail navigation */
export const PLATFORM_RAIL_NAV: RailNavLink[] = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/discover', label: 'Discover', icon: 'compass' },
  { href: '/library', label: 'Library', icon: 'library' },
];

/** Org sidebar rail navigation (subdomain — paths are root-relative) */
export function getOrgRailNav(): RailNavLink[] {
  return [
    { href: '/', label: 'Home', icon: 'home' },
    { href: '/explore', label: 'Explore', icon: 'compass' },
    { href: '/creators', label: 'Creators', icon: 'users' },
    { href: '/pricing', label: 'Pricing', icon: 'tag' },
    { href: '/library', label: 'Library', icon: 'library' },
  ];
}

/**
 * The places of someone INSIDE the org (Org Home epic 4, Codex-4mxee.4.2):
 * the sidebar's and the phone dock's, the same four in the same order.
 * Watch, Listen and Read are the action bar's (and the dock's slot), not
 * places of their own. Each is its own page, as prototype H draws it:
 * - For you: the org's home page, For you inside (epic 5).
 * - Browse: the last kind view you were in, or the first with pieces
 *   (`/browse` redirects, Codex-4mxee.6.1); current in Watch, Listen, Read, a
 *   topic's page and Explore.
 * - Portals: the Portals page (Codex-4mxee.10.4, prototype H `view=portal`);
 *   it is marked current there and on a portal's own pages.
 * - Your library: the library and its History (epic 7).
 */
export function getOrgInsideNav(): RailNavLink[] {
  return [
    { href: '/', label: 'For you', icon: 'home' },
    {
      href: '/browse',
      label: 'Browse',
      icon: 'compass',
      match: ['/browse', '/watch', '/listen', '/read', '/topics', '/explore'],
    },
    {
      href: '/portals',
      label: 'Portals',
      icon: 'route',
      match: ['/portals', '/journeys'],
    },
    { href: '/library', label: 'Your library', icon: 'library' },
  ];
}

/** Whether a place is the one at `pathname`: For you only at the root. */
export function isPlaceCurrent(
  link: Pick<RailNavLink, 'href' | 'match'>,
  pathname: string
): boolean {
  const paths =
    typeof link.match === 'string'
      ? [link.match]
      : (link.match ?? [link.href.split('#')[0] ?? link.href]);
  return paths.some((path) =>
    path === '/'
      ? pathname === '/'
      : pathname === path || pathname.startsWith(`${path}/`)
  );
}

/** Platform mobile bottom nav (subset — search + more handled separately) */
export const PLATFORM_MOBILE_NAV: RailNavLink[] = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/discover', label: 'Discover', icon: 'compass' },
  { href: '/library', label: 'Library', icon: 'library' },
];

/** Org mobile bottom nav (subset — search + more handled separately) */
export function getOrgMobileNav(): RailNavLink[] {
  return [
    { href: '/', label: 'Home', icon: 'home' },
    { href: '/explore', label: 'Explore', icon: 'compass' },
    { href: '/library', label: 'Library', icon: 'library' },
  ];
}
