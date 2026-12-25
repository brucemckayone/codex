/** The ways a visitor has from every public page: the bar, the Menu and the foot show the same ones. */
import { isPlaceCurrent } from '$lib/config/navigation';
import * as m from '$paraglide/messages';

export interface PublicPlace {
  href: string;
  label: string;
  /** What is there, for the Menu. */
  line: string;
}

/** `membership`: the space sells one. */
export function publicPlaces(membership: boolean): PublicPlace[] {
  return [
    {
      href: '/explore',
      label: m.sidebar_explore(),
      line: m.drawn_menu_explore(),
    },
    // A visitor has no page of portals: they are in Explore, and each has its own.
    {
      href: '/explore#portals',
      label: m.portals_page_title(),
      line: m.drawn_menu_portals(),
    },
    ...(membership
      ? [
          {
            href: '/pricing',
            label: m.membership_title_none(),
            line: m.drawn_menu_membership(),
          },
        ]
      : []),
  ];
}

/** The place they are in. A part of a page is never one: it is marked by nothing. */
export const isAt = (place: PublicPlace, pathname: string): boolean =>
  !place.href.includes('#') && isPlaceCurrent(place, pathname);

/** To sign in or to join, and then back to where they are. */
export function doors(url: Pick<URL, 'pathname' | 'search'>): {
  signIn: string;
  join: string;
} {
  const back = encodeURIComponent(url.pathname + url.search);
  return {
    signIn: `/login?redirect=${back}`,
    join: `/register?redirect=${back}`,
  };
}
