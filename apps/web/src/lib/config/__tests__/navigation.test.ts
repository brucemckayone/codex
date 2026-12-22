/**
 * Personal studio navigation (Codex-2hxff.21): Sales sits between
 * Negotiations and Earnings, with the org studio's Sales icon.
 */

import { describe, expect, test } from 'vitest';
import {
  getOrgInsideNav,
  isPlaceCurrent,
  SIDEBAR_OWNER_LINKS,
  SIDEBAR_PERSONAL_LINKS,
} from '../navigation';

describe('SIDEBAR_PERSONAL_LINKS', () => {
  test('lists Sales between Negotiations and Earnings', () => {
    expect(SIDEBAR_PERSONAL_LINKS.map((link) => link.href)).toEqual([
      '/studio/negotiations',
      '/studio/sales',
      '/studio/earnings',
      '/studio/settings',
    ]);
  });

  test('reuses the org Sales link label and icon', () => {
    const personal = SIDEBAR_PERSONAL_LINKS.find(
      (link) => link.href === '/studio/sales'
    );
    const owner = SIDEBAR_OWNER_LINKS.find(
      (link) => link.href === '/studio/sales'
    );
    expect(personal).toEqual(owner);
    expect(personal?.icon).toBe('sales');
  });
});

// The places of someone inside the org (Codex-4mxee.4.2).

describe('getOrgInsideNav', () => {
  test('For you, Browse, Portals and Your library, in that order', () => {
    expect(getOrgInsideNav().map((l) => l.label)).toEqual([
      'For you',
      'Browse',
      'Portals',
      'Your library',
    ]);
  });

  test('each place is current on its own pages only', () => {
    const [forYou, browse, portals, library] = getOrgInsideNav();
    if (!forYou || !browse || !portals || !library)
      throw new Error('four places');
    expect(isPlaceCurrent(forYou, '/')).toBe(true);
    expect(isPlaceCurrent(forYou, '/explore')).toBe(false);
    expect(isPlaceCurrent(browse, '/explore')).toBe(true);
    // Portals is its own page (4mxee.10.4), and current on a portal's pages.
    expect(portals.href).toBe('/portals');
    expect(isPlaceCurrent(portals, '/portals')).toBe(true);
    expect(isPlaceCurrent(portals, '/explore')).toBe(false);
    expect(isPlaceCurrent(portals, '/journeys/descent')).toBe(true);
    expect(isPlaceCurrent(browse, '/portals')).toBe(false);
    expect(isPlaceCurrent(library, '/library')).toBe(true);
    expect(isPlaceCurrent(library, '/libraryish')).toBe(false);
  });

  // Codex-4mxee.6.1: Browse opens the kinds' own views, and a topic's page
  // is in Browse too.
  test('Browse opens the last kind view, and is current in every kind and topic', () => {
    const browse = getOrgInsideNav()[1];
    if (!browse) throw new Error('Browse');
    expect(browse.href).toBe('/browse');
    for (const path of [
      '/browse',
      '/watch',
      '/listen',
      '/read',
      '/topics/ritual',
      '/explore',
    ]) {
      expect(isPlaceCurrent(browse, path)).toBe(true);
    }
    expect(isPlaceCurrent(browse, '/watchlist')).toBe(false);
    expect(isPlaceCurrent(browse, '/library')).toBe(false);
  });
});
