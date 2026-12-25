/**
 * The pages a look draws, read only when a page of an org with that look is
 * opened: each is a dynamic import made in the page's own load, so an org
 * without it downloads none of it, and the server still draws the page whole.
 *
 * To move a page over: draw it in `./drawn/pages`, with its stylesheet, and
 * in ITS OWN `+page.ts` return
 *   `drawn: await drawnPage(event, () => import('$lib/look/drawn/pages/<Name>.svelte'))`.
 * Its `+page.svelte` draws `data.drawn.Page` with the SAME data it hands
 * today's. The import is written in the route, never in a list here: Kit links
 * the styles of a load's dynamic imports for every org, one level deep, and
 * the org layout reads this file, so a list here would reach every page there is.
 *
 * A drawn component has NO `<style>`, for the same reason. The look's styles
 * are files in `./drawn/styles`: the shared ones as one (`look.css`), each
 * page's own beside its component (`sheet`), linked by the org layout.
 */
import type { Look as LookKey } from '@codex/validation/pure';
import type { Component } from 'svelte';
import { lookOf, mayChooseLook } from './look';
import { LOOK_PREVIEW, previewLook } from './preview';
import { sheetIsHere } from './sheet-is-here';

type Org = Parameters<typeof lookOf>[0];
type Depends = (dep: `${string}:${string}`) => void;

/**
 * The look to draw now: the one being tried on in the brand page, else the
 * saved one. A load that asks this calls `depends(LOOK_PREVIEW)` first.
 */
export function shownLook(org: Org): LookKey {
  return (mayChooseLook(org?.slug) ? previewLook() : null) ?? lookOf(org);
}

// ── A page ────────────────────────────────────────────────────────────

/** What a drawn page's file gives: the page, and the address of its stylesheet. */
interface DrawnModule<C> {
  default: C;
  /** `export { default as sheet } from '../styles/<name>.css?url'`. */
  sheet: string;
}

/** A page as the look draws it. */
export interface Drawn<C> {
  Page: C;
  /** Linked by the org layout, after the shared one. */
  sheet: string;
}

/**
 * The page as the org's look draws it, or null for today's. Its file is asked
 * for before the org is known, beside the frame's and not after it, but only
 * in a space that may have a look: nobody else waits here at all.
 */
export async function drawnPage<C extends Component<never>>(
  event: {
    depends: Depends;
    params: { slug: string };
    parent: () => Promise<{ org: Org }>;
  },
  read: () => Promise<DrawnModule<C>>
): Promise<Drawn<C> | null> {
  if (!mayChooseLook(event.params.slug)) return null;
  event.depends(LOOK_PREVIEW);
  const reading = read();
  // Its failure is told below, once it is known that the page is wanted.
  reading.catch(() => {});
  const { org } = await event.parent();
  if (shownLook(org) !== 'drawn') return null;
  const { default: Page, sheet } = await reading;
  await sheetIsHere(sheet);
  return { Page, sheet };
}

// ── The frame round every page ────────────────────────────────────────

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
export type LookInside = Awaited<ReturnType<typeof readInside>>;
/** For a visitor on a page drawn for them: the typeface alone. The page brings the rest. */
export interface LookOutside {
  fonts: string;
  sheets?: undefined;
  landOf?: undefined;
  Start?: undefined;
  End?: undefined;
  searchMotion?: undefined;
}
export type Look = LookInside | LookOutside;

/** Each read once, and then the same object: a move redraws nothing. */
let inside: ReturnType<typeof readInside> | null = null;
let outside: Promise<LookOutside> | null = null;

async function readInside() {
  const [{ FONTS, SHEETS }, { landOf }, start, end, { ripple }] =
    await Promise.all([
      import('./drawn/sheets'),
      import('./drawn/lands'),
      import('./drawn/frame/Start.svelte'),
      import('./drawn/frame/End.svelte'),
      import('./drawn/frame/ripple'),
    ]);
  await Promise.all(SHEETS.map(sheetIsHere));
  return {
    fonts: FONTS,
    sheets: SHEETS,
    landOf,
    /** What stands before the page (the panel, the top bar) and after it (the dock, the foot). */
    Start: start.default,
    End: end.default,
    /** How Search comes out of its button. */
    searchMotion: ripple,
  };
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
