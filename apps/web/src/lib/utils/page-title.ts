/**
 * A page's title: what it is, then whose. On a space's own address it is the
 * space's, and nothing there names the platform it runs on.
 */

/** What the platform is called where people read it. */
export const PLATFORM_NAME = 'Revelations';

/** Whose page: a space's by its name, else the platform's. */
export const ownerName = (space?: { name?: string | null } | null): string =>
  space?.name || PLATFORM_NAME;

export const pageTitle = (
  what: string,
  space?: { name?: string | null } | null
): string => `${what} | ${ownerName(space)}`;
