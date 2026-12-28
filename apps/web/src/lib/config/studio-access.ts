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
  const sections: StudioMenuSection[] = [
    { id: 'base', links: [...SIDEBAR_BASE_LINKS, SIDEBAR_ANALYTICS_LINK] },
    { id: 'admin', links: SIDEBAR_ADMIN_LINKS },
  ];
  if (role === 'owner')
    sections.push({ id: 'owner', links: SIDEBAR_OWNER_LINKS });
  return sections;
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
/** An admin may read the shares and answer the pricing questions. */
const MANAGERS_TOO = [
  '/studio/monetisation/revenue-share',
  '/studio/monetisation/pricing-faq',
];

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
