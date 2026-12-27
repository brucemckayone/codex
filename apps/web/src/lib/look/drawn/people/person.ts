/**
 * Somebody who makes things here, as the look tells them: what they do, their
 * own words, and where else they are. Pure.
 */
import type { getPublicCreators } from '$lib/remote/org.remote';

/** One of the space's people, as its one public list has them. */
export type Maker = Awaited<
  ReturnType<typeof getPublicCreators>
>['items'][number];

/** What they do, in their first sentence; and the rest of what they say. */
export function wordsOf(bio: string | null | undefined): {
  say: string;
  about: string;
} {
  const [say = '', ...rest] = (bio?.trim() ?? '').split(/(?<=[.!?])\s+/);
  return { say, about: rest.join(' ') };
}

const PLACES = ['website', 'instagram', 'youtube', 'twitter'] as const;

/** Where else they are. Only an address that leaves for the web is a link. */
export const linksOf = (
  links: Maker['socialLinks']
): { to: (typeof PLACES)[number]; href: string }[] =>
  PLACES.flatMap((to) => {
    const href = links?.[to];
    return href && /^https?:\/\//i.test(href) ? [{ to, href }] : [];
  });

/** To all they made here. A space's own address has no page for a person. */
export const madeBy = (username: string): string =>
  `/explore?creator=${encodeURIComponent(username)}`;
