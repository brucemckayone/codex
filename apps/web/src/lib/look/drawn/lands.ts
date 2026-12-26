import { room } from './player/room.svelte';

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
const PIECE = 'content/[contentSlug]';

/** A page's own data, as far as the ground goes by it. */
interface GroundData {
  content?: { contentType?: string } | null;
  [other: string]: unknown;
}

/**
 * Dark: inside a portal, a recording's page (open to them or not: it never
 * turns), and any page while a film has it in cinema.
 */
export function groundOf(
  routeId: string | null | undefined,
  data?: GroundData
): 'dark' | undefined {
  if (!routeId?.startsWith(SPACE)) return undefined;
  const at = routeId.slice(SPACE.length + 1);
  const recording = at === PIECE && data?.content?.contentType === 'audio';
  return DARK.has(at) || recording || room.is === 'cinema' ? 'dark' : undefined;
}

export function landOf(routeId: string | null | undefined): string | undefined {
  if (!routeId?.startsWith(SPACE)) return undefined;
  return LANDS[routeId.slice(SPACE.length + 1)];
}
