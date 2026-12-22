/**
 * What a page's soft-light shaders may cost (Codex-4mxee.10.1, lane A's
 * "keep"; Codex-4mxee.10.6 shares it with the immersive view): pixels drawn
 * in one frame, and a live view's frames a second. The portals' worlds
 * (`PortalWorld/world-gl.ts`) and the immersive listening view
 * (`AudioPlayer/immersive-gl.ts`) both draw within it.
 */

/** Soft light needs few pixels: no view, and no frame, draws more than this. */
export const MAX_PIXELS = 400_000;
/** A live view's frames: 30 a second at most. */
export const LIVE_GAP_MS = 1000 / 30;
