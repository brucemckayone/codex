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

/** What the bar leaves to the Menu and the foot: today's visitors have it in the rail, on every page. */
export const quietPlaces = (): PublicPlace[] => [
  {
    href: '/creators',
    label: m.sidebar_creators(),
    line: m.drawn_menu_creators(),
  },
];

/** The place they are in. A part of a page is never one: it is marked by nothing. */
export const isAt = (place: PublicPlace, pathname: string): boolean =>
  !place.href.includes('#') && isPlaceCurrent(place, pathname);

/** Signing in itself, where nobody comes back to. */
const SIGNING_IN: ReadonlySet<string> = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
]);
export const isSigningIn = (pathname: string): boolean =>
  SIGNING_IN.has(pathname);

/**
 * Where they are, without a plan that stands in the address (`?tierId=`):
 * coming back to it signed in opens that plan's checkout, and whoever presses
 * Sign in or Join in the bar asked for neither.
 */
function hereWithoutAPlan(url: Pick<URL, 'pathname' | 'search'>): string {
  const params = new URLSearchParams(url.search);
  if (!params.has('tierId')) return url.pathname + url.search;
  params.delete('tierId');
  params.delete('billingInterval');
  return url.pathname + (params.size > 0 ? `?${params}` : '');
}

/**
 * To sign in or to join, and then back to where they are. From one of those
 * pages it is back to where they were before it, and For you if that was
 * nowhere: a plan they had pressed on the way there is still theirs to buy.
 */
export function doors(url: Pick<URL, 'pathname' | 'search'>): {
  signIn: string;
  join: string;
} {
  const here = isSigningIn(url.pathname)
    ? (new URLSearchParams(url.search).get('redirect') ?? '/')
    : hereWithoutAPlan(url);
  const back = encodeURIComponent(here);
  return {
    signIn: `/login?redirect=${back}`,
    join: `/register?redirect=${back}`,
  };
}
