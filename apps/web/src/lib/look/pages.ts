/**
 * The pages an org's look draws in place of today's, each read only when the
 * org has that look: a dynamic `import()` in a route's load, so an org
 * without it downloads none of it, and the server still draws the page whole.
 *
 * To move a page over: draw it in `./drawn/pages`, name it here, and have
 * the route's load return `drawn: await drawnPage(event, org, '<name>')`; its
 * `+page.svelte` draws `data.drawn` with the SAME data it hands today's.
 *
 * A drawn component has NO `<style>`: Kit links the styles of everything a
 * page imports, dynamic imports too, so one would reach every org. Its
 * styles are files in `./drawn/styles`, linked by the frame (`./drawn/sheets`).
 */
import type { Component } from 'svelte';
import { lookOf, mayChooseLook } from './look';
import { LOOK_PREVIEW, previewLook } from './preview';

type Org = Parameters<typeof lookOf>[0];
type Depends = (dep: `${string}:${string}`) => void;

/**
 * The look to draw now: the one being tried on in the brand page, else the
 * saved one. A load that asks this calls `depends(LOOK_PREVIEW)` first.
 */
export function shownLook(org: Org) {
  return (mayChooseLook(org?.slug) ? previewLook() : null) ?? lookOf(org);
}

const PAGES = {
  forYou: () => import('./drawn/pages/ForYou.svelte'),
} as const;

export type DrawnName = keyof typeof PAGES;
type DrawnPage<K extends DrawnName> = Awaited<
  ReturnType<(typeof PAGES)[K]>
>['default'];

/** The page as the org's look draws it, or null for today's. */
export async function drawnPage<K extends DrawnName>(
  { depends }: { depends: Depends },
  org: Org,
  name: K
): Promise<DrawnPage<K> | null> {
  depends(LOOK_PREVIEW);
  if (shownLook(org) !== 'drawn') return null;
  const page: { default: Component<never> } = await PAGES[name]();
  return page.default as DrawnPage<K>;
}

/** The frame's parts, read once and then the same object: a move redraws nothing. */
let frame: ReturnType<typeof readFrame> | null = null;

async function readFrame() {
  const [{ FONTS, SHEETS }, { landOf }, start, end, { ripple }] =
    await Promise.all([
      import('./drawn/sheets'),
      import('./drawn/lands'),
      import('./drawn/frame/Start.svelte'),
      import('./drawn/frame/End.svelte'),
      import('./drawn/frame/ripple'),
    ]);
  return {
    sheets: SHEETS,
    fonts: FONTS,
    landOf,
    Start: start.default,
    End: end.default,
    /** How Search comes out of its button. */
    searchMotion: ripple,
  };
}

/** The studio keeps the platform's own dress, whatever its space wears. */
const STUDIO = '/_org/[slug]/studio';

/**
 * The frame round every page, for the look: its styles, its typeface, and what
 * stands before the page (`Start`: the panel, the top bar) and after it
 * (`End`: the dock, the bar at the foot). Null for today's, and in the studio,
 * which sits under the same layout and never draws it.
 *
 * THE LOOK IS ASKED FIRST. Kit runs a load again on every move once it has
 * read `route.id`, and this is the load of every page of every space: only
 * the space with the look may get as far as its route.
 */
export async function drawnFrame(
  event: { depends: Depends; route: { id: string | null } },
  org: Org
) {
  event.depends(LOOK_PREVIEW);
  if (shownLook(org) !== 'drawn') return null;
  if (event.route.id?.startsWith(STUDIO)) return null;
  // A read that failed is asked again at the next move.
  frame ??= readFrame().catch((error: unknown) => {
    frame = null;
    throw error;
  });
  return frame;
}
