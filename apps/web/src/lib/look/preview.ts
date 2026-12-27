/**
 * The look the studio's brand page is trying on, before it is saved. The
 * brand page shows the real page in a frame and tells it what changed; only
 * that frame ever sets this. Null for everyone else, and always on the
 * server, where one value would be shared between requests.
 *
 * Every load that asks for the look depends on `LOOK_PREVIEW`, so setting it
 * and invalidating that redraws the page in the other look with no read of
 * the server.
 */
import type { Look } from '@codex/validation/pure';
import { browser } from '$app/environment';

export const LOOK_PREVIEW = 'look:preview';

let trying: Look | null = null;

/** Try a look on, or put the saved one back (null). Then invalidate `LOOK_PREVIEW`. */
export function setPreviewLook(look: Look | null): void {
  if (browser) trying = look;
}

export const previewLook = (): Look | null => trying;
