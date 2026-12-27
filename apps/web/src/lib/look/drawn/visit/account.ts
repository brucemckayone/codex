/**
 * What somebody signed in has everywhere, whatever space they are looking at:
 * their account, their library, and the studio where they have one. In a space
 * they have joined, You holds it all; here nothing else does.
 */
import type { LayoutUser } from '$lib/types';
import {
  hasStudioRole,
  resolveStudioHref,
} from '$lib/utils/studio-access.svelte';
import { buildPlatformUrl } from '$lib/utils/subdomain';
import * as m from '$paraglide/messages';
import type { IconName } from '../draw/icons';

export interface AccountWay {
  href: string;
  label: string;
  icon: IconName;
}

/** The account first: with no script it is where their name leads. */
export const accountWays = (
  user: LayoutUser,
  url: URL
): [AccountWay, ...AccountWay[]] => [
  {
    href: buildPlatformUrl(url, '/account'),
    label: m.nav_account(),
    icon: 'you',
  },
  {
    href: buildPlatformUrl(url, '/library'),
    label: m.nav_library(),
    icon: 'library',
  },
  ...(hasStudioRole(user)
    ? [
        {
          href: resolveStudioHref(url),
          label: m.nav_studio(),
          icon: 'studio' as const,
        },
      ]
    : []),
];
