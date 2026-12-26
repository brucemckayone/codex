/** The land each place ends in, by its route. A page with an ending of its own has none. */
const LANDS: Readonly<Record<string, string>> = {
  '': 'sea',
  '[kind=kind]': 'river',
  explore: 'river',
  portals: 'cave',
  library: 'forest',
  new: 'mist',
  'content/[contentSlug]': 'mist',
  membership: 'mist',
  // Back from paying: the land of the page it leads to.
  'checkout/success': 'mist',
  'subscription/success': 'mist',
  'journeys/[journeySlug]/checkout': 'cave',
  'journeys/[journeySlug]/checkout/success': 'cave',
  you: 'moon',
  creators: 'moon',
  '[...lost=address]': 'mist',
};

const SPACE = '/_org/[slug]/(space)';

/** The pages that stand on the dark, whatever the theme: inside a portal. */
const DARK: ReadonlySet<string> = new Set(['journeys/[journeySlug]/dashboard']);

export function groundOf(
  routeId: string | null | undefined
): 'dark' | undefined {
  return routeId?.startsWith(SPACE) && DARK.has(routeId.slice(SPACE.length + 1))
    ? 'dark'
    : undefined;
}

export function landOf(routeId: string | null | undefined): string | undefined {
  if (!routeId?.startsWith(SPACE)) return undefined;
  return LANDS[routeId.slice(SPACE.length + 1)];
}
