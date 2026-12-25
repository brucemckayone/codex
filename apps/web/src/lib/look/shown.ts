/**
 * Which look to draw now. Apart from the page's part (`./pages`) and the
 * frame's (`./frame`), which both ask it: a page that imported the frame's
 * would be a second way into it, and Rollup would then take what the frame
 * shares with today's layout out into files of their own, for every space.
 */
import type { Look as LookKey } from '@codex/validation/pure';
import { lookOf, mayChooseLook } from './look';
import { previewLook } from './preview';

export type Org = Parameters<typeof lookOf>[0];
export type Depends = (dep: `${string}:${string}`) => void;

/**
 * The look to draw now: the one being tried on in the brand page, else the
 * saved one. A load that asks this calls `depends(LOOK_PREVIEW)` first.
 */
export function shownLook(org: Org): LookKey {
  return (mayChooseLook(org?.slug) ? previewLook() : null) ?? lookOf(org);
}
