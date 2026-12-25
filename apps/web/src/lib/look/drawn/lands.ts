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
  you: 'moon',
};

const SPACE = '/_org/[slug]/(space)';

export function landOf(routeId: string | null | undefined): string | undefined {
  if (!routeId?.startsWith(SPACE)) return undefined;
  return LANDS[routeId.slice(SPACE.length + 1)];
}
