/**
 * The pages an org's look draws in place of today's, each read only when the
 * org has that look: a dynamic `import()` in a route's load, so an org
 * without it downloads none of it, and the server still draws the page whole.
 *
 * To move a page over: draw it in `./drawn/pages`, name it here, and have
 * the route's load return `drawn: await drawnPage(org, '<name>')`; its
 * `+page.svelte` draws `data.drawn` with the SAME data it hands today's.
 *
 * A drawn component has NO `<style>`: Kit links the styles of everything a
 * page imports, dynamic imports too, so one would reach every org. Its
 * styles are files in `./drawn/styles`, linked by the frame (`./drawn/sheets`).
 */
import type { Component } from 'svelte';
import { lookOf } from './look';

type Org = Parameters<typeof lookOf>[0];

const PAGES = {
  forYou: () => import('./drawn/pages/ForYou.svelte'),
} as const;

export type DrawnName = keyof typeof PAGES;
type DrawnPage<K extends DrawnName> = Awaited<
  ReturnType<(typeof PAGES)[K]>
>['default'];

/** The page as the org's look draws it, or null for today's. */
export async function drawnPage<K extends DrawnName>(
  org: Org,
  name: K
): Promise<DrawnPage<K> | null> {
  if (lookOf(org) !== 'drawn') return null;
  const page: { default: Component<never> } = await PAGES[name]();
  return page.default as DrawnPage<K>;
}

/** What the frame needs for the look: its styles and its typeface. Null for today's. */
export async function drawnFrame(org: Org) {
  if (lookOf(org) !== 'drawn') return null;
  const [{ FONTS, SHEETS }, { landOf }] = await Promise.all([
    import('./drawn/sheets'),
    import('./drawn/lands'),
  ]);
  return { sheets: SHEETS, fonts: FONTS, landOf };
}
