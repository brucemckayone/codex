/**
 * A page's title: what it is, then whose. On a space's own address it is the
 * space's, and nothing there names the platform it runs on.
 */
import { PLATFORM_NAME } from '@codex/constants';

/** Whose page: a space's by its name, else the platform's. */
export const ownerName = (space?: { name?: string | null } | null): string =>
  space?.name || PLATFORM_NAME;

export const pageTitle = (
  what: string,
  space?: { name?: string | null } | null
): string => `${what} | ${ownerName(space)}`;
