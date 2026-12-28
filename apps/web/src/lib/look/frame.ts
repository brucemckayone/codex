/**
 * The frame a look draws round every page, for the org layout and nobody else
 * (`./shown` says why). It stands behind one dynamic import, so a space without
 * the look downloads none of it, and carries the names of its files once.
 */
import { browser } from '$app/environment';
import { LOOK_PREVIEW } from './preview';
import { type Depends, type Org, shownLook } from './shown';

/**
 * The pages drawn for everybody, visitors too. Each public page joins this
 * list, here and nowhere else, on the day it is drawn; until then a visitor
 * on it has today's page in the org's own brand, whole.
 *
 *   'framed'   it stands in the visitors' frame: a bar, a Menu, a foot
 *   'whole'    it is the whole window by itself, and brings its own styles
 */
const FOR_VISITORS: Readonly<Record<string, 'framed' | 'whole'>> = {
  // The front page. The same address is For you for somebody inside.
  '/_org/[slug]/(space)': 'framed',
  // A portal's sales page (portal-sales).
  '/_org/[slug]/(space)/journeys/[journeySlug]': 'whole',
  '/_org/[slug]/(space)/content/[contentSlug]': 'framed',
  '/_org/[slug]/(space)/explore': 'framed',
  // The plans.
  '/_org/[slug]/(space)/pricing': 'framed',
  // The people who make things here.
  '/_org/[slug]/(space)/creators': 'framed',
  // The last step into a portal, which its sales page leads to.
  '/_org/[slug]/(space)/journeys/[journeySlug]/checkout': 'framed',
  // An address that is not there.
  '/_org/[slug]/(space)/[...lost=address]': 'framed',
  // Back from paying. Somebody who bought for the first time is still a
  // visitor as they land: our record of it comes after them.
  '/_org/[slug]/(space)/checkout/success': 'framed',
  '/_org/[slug]/(space)/subscription/success': 'framed',
  '/_org/[slug]/(space)/journeys/[journeySlug]/checkout/success': 'framed',
};

/**
 * A portal's sales page as the portal maker shows it, beside the creator. The
 * same page as the public one, so the whole window by itself, and by one rule
 * for whoever looks: its creator is always somebody inside.
 */
const PORTAL_PREVIEW = '/_org/[slug]/(space)/brand-preview/portal';

/** Never drawn, whoever looks: the studio, and its previews of today's public pages. */
const NEVER = ['/_org/[slug]/studio', '/_org/[slug]/(space)/brand-preview'];

/** For somebody inside: the typeface, the shared styles, and the frame's parts. */
export type LookInside = Awaited<
  ReturnType<typeof import('./drawn/inside').inside>
>;
/** For a visitor on a page in their frame: the same, with their bar and foot. */
export type LookOfVisit = Awaited<
  ReturnType<typeof import('./drawn/visit').visit>
> & {
  /** A public page ends in its foot; one with an ending of its own draws it. */
  landOf?: undefined;
};
/** For a visitor on a page that is the whole window: the typeface alone. The page brings the rest. */
export interface LookAlone {
  fonts: string;
  /** The visitors' frame, for when that page fails, where it is at hand (`frameIsHere`). */
  lost?: LookOfVisit;
  sheets?: undefined;
  landOf?: undefined;
  groundOf?: undefined;
  Start?: undefined;
  End?: undefined;
  Player?: undefined;
  searchMotion?: undefined;
}
export type Look = LookInside | LookOfVisit | LookAlone;

/** Read once, and then the same object: a move redraws nothing. A read that failed is asked again at the next move. */
function once<T>(read: () => Promise<T>): () => Promise<T> {
  let kept: Promise<T> | null = null;
  return () => {
    kept ??= read().catch((error: unknown) => {
      kept = null;
      throw error;
    });
    return kept;
  };
}
/** These two keep their own, and ask at every move whether their stylesheets are still in the page (`./drawn/dressed`). */
const inside = async () => (await import('./drawn/inside')).inside();
const visit = async () => (await import('./drawn/visit')).visit();
const alone = once(
  async (): Promise<LookAlone> => ({
    fonts: (await import('./drawn/fonts')).FONTS,
  })
);

/**
 * Whether the visitors' frame costs nothing more. The server has it always. In
 * the browser it is 36 kB, and a sales page that opens has no use for it; it is
 * here when it is in the page: the server drew it round one that failed, or
 * they come from a page that stands in it.
 */
const frameIsHere = () =>
  !browser ||
  document.querySelector('.org-layout[data-frame="visit"]') !== null;
let whole: LookAlone | null = null;
async function wholeWindow(): Promise<LookAlone> {
  if (!frameIsHere()) return alone();
  const [{ fonts }, lost] = await Promise.all([alone(), visit()]);
  if (whole?.lost !== lost) whole = { fonts, lost };
  return whole;
}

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
  if (here === PORTAL_PREVIEW) return alone();
  if (NEVER.some((place) => here.startsWith(place))) return null;
  if (isInside) return inside();
  const how = FOR_VISITORS[here];
  if (!how) return null;
  return how === 'framed' ? visit() : wholeWindow();
}
