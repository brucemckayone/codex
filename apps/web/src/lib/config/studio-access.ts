/**
 * Who may open which part of a studio, said once. The menu, the quick search
 * and the frame around every page of a space's studio ask here, so a menu can't
 * lead to a page that sends the person back.
 *
 * It decides what is shown. What may be read and changed is the servers' to
 * say, and they check it themselves.
 */

import {
  SIDEBAR_ADMIN_LINKS,
  SIDEBAR_ANALYTICS_LINK,
  SIDEBAR_BASE_LINKS,
  SIDEBAR_OWNER_LINKS,
  SIDEBAR_PERSONAL_LINKS,
  type SidebarLink,
} from './navigation';

export type StudioContext = 'org' | 'personal';

export interface StudioMenuSection {
  id: 'base' | 'admin' | 'owner' | 'personal';
  links: SidebarLink[];
}

/**
 * Of the owner's part, what an admin may open too: change the plans and see the
 * payouts, but not who subscribes or buys, nor the bill (the owner's decision,
 * 28 December 2026).
 */
const MANAGERS_TOO = ['/studio/monetisation', '/studio/payouts'];

const manages = (role: string | undefined) =>
  role === 'admin' || role === 'owner';

export function studioMenu(
  role: string | undefined,
  context: StudioContext
): StudioMenuSection[] {
  if (context === 'personal')
    return [
      { id: 'base', links: SIDEBAR_BASE_LINKS },
      { id: 'personal', links: SIDEBAR_PERSONAL_LINKS },
    ];
  if (!manages(role)) return [{ id: 'base', links: SIDEBAR_BASE_LINKS }];
  const base = {
    id: 'base' as const,
    links: [...SIDEBAR_BASE_LINKS, SIDEBAR_ANALYTICS_LINK],
  };
  if (role === 'owner')
    return [
      base,
      { id: 'admin', links: SIDEBAR_ADMIN_LINKS },
      { id: 'owner', links: SIDEBAR_OWNER_LINKS },
    ];
  // No heading of the owner's over an admin's links.
  const shared = SIDEBAR_OWNER_LINKS.filter((link) =>
    MANAGERS_TOO.includes(link.href)
  );
  return [base, { id: 'admin', links: [...SIDEBAR_ADMIN_LINKS, ...shared] }];
}

const isUnder = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const FOR_MANAGERS = [
  SIDEBAR_ANALYTICS_LINK.href,
  ...SIDEBAR_ADMIN_LINKS.map((link) => link.href),
  // The portal maker. The menu's Portals leads to `/studio/journeys`.
  '/studio/portals',
];
const FOR_THE_OWNER = SIDEBAR_OWNER_LINKS.map((link) => link.href);

/**
 * Whether somebody may open this address of a space's studio. A role that isn't
 * known yet may: the studio is drawn in the browser alone, and its first render
 * can come before the role.
 *
 * @param offered They have an offer of ownership to answer, which is in Settings
 */
export function mayOpenStudio(
  pathname: string,
  role: string | undefined,
  offered = false
): boolean {
  if (role === undefined || role === 'owner') return true;
  if (offered && pathname === '/studio/settings') return true;
  const under = (href: string) => isUnder(pathname, href);
  if (FOR_THE_OWNER.some(under))
    return role === 'admin' && MANAGERS_TOO.some(under);
  return role === 'admin' || !FOR_MANAGERS.some(under);
}

/** Whether the personal studio has this address. */
export const isInPersonalStudio = (pathname: string): boolean =>
  pathname === '/studio' ||
  [...SIDEBAR_BASE_LINKS, ...SIDEBAR_PERSONAL_LINKS].some(
    ({ href }) => href !== '/studio' && isUnder(pathname, href)
  );
