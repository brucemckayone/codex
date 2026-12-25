/**
 * The places of the drawn frame: the panel, the Menu and the dock show the
 * same four, in the same order. Which addresses belong to each is the app's
 * own list (`getOrgInsideNav`), so a page is never marked under one place in
 * one look and another in the other. Explore stands where today's frame has
 * Browse: everything first, then the kinds.
 */
import { getOrgInsideNav, isPlaceCurrent } from '$lib/config/navigation';
import * as m from '$paraglide/messages';
import type { IconName } from '../draw/icons';

export interface Place {
  href: string;
  label: string;
  /** What is there, for the Menu. */
  line: string;
  icon: IconName;
  /** The addresses it is marked at. */
  match: readonly string[];
}

const DRAWN: Readonly<
  Record<string, () => Omit<Place, 'match'> & { also?: readonly string[] }>
> = {
  '/': () => ({
    href: '/',
    label: m.drawn_place_for_you(),
    line: m.drawn_menu_for_you(),
    icon: 'home',
    // What is new since your last visit is a page of For you's.
    also: ['/new'],
  }),
  '/browse': () => ({
    href: '/explore',
    label: m.sidebar_explore(),
    line: m.drawn_menu_explore(),
    icon: 'explore',
  }),
  '/portals': () => ({
    href: '/portals',
    label: m.portals_page_title(),
    line: m.drawn_menu_portals(),
    icon: 'portals',
  }),
  '/library': () => ({
    href: '/library',
    label: m.nav_library(),
    line: m.drawn_menu_library(),
    icon: 'library',
  }),
};

export function drawnPlaces(): Place[] {
  return getOrgInsideNav().flatMap((link) => {
    const drawn = DRAWN[link.href]?.();
    if (!drawn) return [];
    const { also = [], ...place } = drawn;
    const own = typeof link.match === 'string' ? [link.match] : link.match;
    return [{ ...place, match: [...(own ?? [link.href]), ...also] }];
  });
}

/** The place an address belongs to, or -1: You, Membership, a piece. */
export function placeAt(places: readonly Place[], pathname: string): number {
  return places.findIndex((place) => isPlaceCurrent(place, pathname));
}
