/**
 * The frame a look draws round every page, for the org layout and nobody else
 * (`./shown` says why). It stands behind one dynamic import, so a space without
 * the look downloads none of it, and carries the names of its files once.
 */
import { LOOK_PREVIEW } from './preview';
import { type Depends, type Org, shownLook } from './shown';

/**
 * The pages drawn for everybody, visitors too. Each public page joins this
 * list, here and nowhere else, on the day it is drawn; until then a visitor
 * on it has today's page in the org's own brand, whole.
 */
const FOR_VISITORS: ReadonlySet<string> = new Set([
  // A portal's sales page (portal-sales).
  '/_org/[slug]/(space)/journeys/[journeySlug]',
]);

/** Never drawn, whoever looks: the studio, and its previews of today's public pages. */
const NEVER = ['/_org/[slug]/studio', '/_org/[slug]/(space)/brand-preview'];

/** For somebody inside: the typeface, the shared styles, and the frame's parts. */
export type LookInside = Awaited<
  ReturnType<typeof import('./drawn/inside').inside>
>;
/** For a visitor on a page drawn for them: the typeface alone. The page brings the rest. */
export interface LookOutside {
  fonts: string;
  sheets?: undefined;
  landOf?: undefined;
  groundOf?: undefined;
  Start?: undefined;
  End?: undefined;
  searchMotion?: undefined;
}
export type Look = LookInside | LookOutside;

/** Each read once, and then the same object: a move redraws nothing. */
let inside: ReturnType<typeof readInside> | null = null;
let outside: Promise<LookOutside> | null = null;

const readInside = async () => (await import('./drawn/inside')).inside();

/**
 * What the org layout needs to draw the look here; null for today's.
 *
 * THE LOOK IS ASKED FIRST. Kit runs a load again on every move once it has
 * read `route.id`, and this is the load of every page of every space: only
 * the space with the look may get as far as its route.
 */
export async function lookHere(
  event: { depends: Depends; route: { id: string | null } },
  org: Org,
  isInside: boolean
): Promise<Look | null> {
  event.depends(LOOK_PREVIEW);
  if (shownLook(org) !== 'drawn') return null;
  const here = event.route.id ?? '';
  if (NEVER.some((place) => here.startsWith(place))) return null;
  // A read that failed is asked again at the next move.
  if (isInside) {
    inside ??= readInside().catch((error: unknown) => {
      inside = null;
      throw error;
    });
    return inside;
  }
  if (!FOR_VISITORS.has(here)) return null;
  outside ??= import('./drawn/fonts').then(
    ({ FONTS }) => ({ fonts: FONTS }),
    (error: unknown) => {
      outside = null;
      throw error;
    }
  );
  return outside;
}
