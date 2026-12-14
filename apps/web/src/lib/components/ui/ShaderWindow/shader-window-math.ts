/** A box on the page, in CSS px (a `getBoundingClientRect()`). */
type CssRect = Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>;

/** `drawImage`'s nine-argument rectangles: from the source's backing store
 *  (`s*`) into the window's (`d*`). */
interface ShaderPatch {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * The part of the shader's canvas that sits behind a window, and where in the
 * window it lands.
 *
 * Both rects are in CSS px. Each is mapped into its own backing store by its
 * own scale (`sourceWidth / sourceRect.width`, and the same for height), so a
 * source drawn at DPR 2 and a window drawn at 1x line up. The source is taken
 * to fill its rect (no `object-fit` crop), as the org landing's canvas does.
 * Any part of the window beyond the source canvas is clipped off both
 * rectangles alike, so what is copied still lands where it belongs; that part
 * of the window gets nothing. Null when nothing overlaps, or when any size is
 * not positive (nothing to copy from or into).
 */
export function computeShaderPatch({
  windowRect,
  sourceRect,
  sourceWidth,
  sourceHeight,
  targetWidth,
  targetHeight,
}: {
  windowRect: CssRect;
  sourceRect: CssRect;
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
}): ShaderPatch | null {
  const sizes = [
    windowRect.width,
    windowRect.height,
    sourceRect.width,
    sourceRect.height,
    sourceWidth,
    sourceHeight,
    targetWidth,
    targetHeight,
  ];
  // `!(size > 0)` also refuses NaN.
  if (sizes.some((size) => !(size > 0))) return null;

  // The overlap, in CSS px.
  const left = Math.max(windowRect.left, sourceRect.left);
  const top = Math.max(windowRect.top, sourceRect.top);
  const right = Math.min(
    windowRect.left + windowRect.width,
    sourceRect.left + sourceRect.width
  );
  const bottom = Math.min(
    windowRect.top + windowRect.height,
    sourceRect.top + sourceRect.height
  );
  if (right <= left || bottom <= top) return null;

  const toSourceX = sourceWidth / sourceRect.width;
  const toSourceY = sourceHeight / sourceRect.height;
  const toTargetX = targetWidth / windowRect.width;
  const toTargetY = targetHeight / windowRect.height;
  return {
    sx: (left - sourceRect.left) * toSourceX,
    sy: (top - sourceRect.top) * toSourceY,
    sw: (right - left) * toSourceX,
    sh: (bottom - top) * toSourceY,
    dx: (left - windowRect.left) * toTargetX,
    dy: (top - windowRect.top) * toTargetY,
    dw: (right - left) * toTargetX,
    dh: (bottom - top) * toTargetY,
  };
}

/** A patch's light and shade, 0 to 1. */
interface ShaderLevels {
  lo: number;
  hi: number;
}

/** The share of pixels each end may pass: the odd bright or dark one. */
const LEVELS_TAIL = 0.05;

/**
 * The light and shade of a copied patch (RGBA bytes): its pixels' lightness
 * (Rec. 709 weights on the encoded channels) at the 5th and the 95th
 * percentile. Null for no pixels.
 */
export function shaderLevels(rgba: ArrayLike<number>): ShaderLevels | null {
  const count = Math.floor(rgba.length / 4);
  if (count === 0) return null;
  const light: number[] = [];
  for (let i = 0; i < count; i++) {
    const at = i * 4;
    light.push(
      (0.2126 * rgba[at] + 0.7152 * rgba[at + 1] + 0.0722 * rgba[at + 2]) / 255
    );
  }
  light.sort((a, b) => a - b);
  const pick = (share: number) =>
    light[Math.min(count - 1, Math.max(0, Math.round(share * (count - 1))))];
  return { lo: pick(LEVELS_TAIL), hi: pick(1 - LEVELS_TAIL) };
}

/**
 * A CSS filter that stretches a patch's levels to the full range: brightness
 * `a`, then contrast `k` about mid-grey, so `k(a·lo − ½) + ½ = 0` and
 * `k(a·hi − ½) + ½ = 1`. It never stretches by more than `maxGain`: a
 * narrower range is widened about its middle (kept inside 0 to 1) first, so a
 * flat patch stays soft rather than banding. The stretch multiplies the
 * channels' differences, so the colour too; `saturate` takes that back.
 */
export function levelsFilter({ lo, hi }: ShaderLevels, maxGain = 4): string {
  const span = Math.max(hi - lo, 1 / maxGain);
  const from = Math.min(Math.max((lo + hi - span) / 2, 0), 1 - span);
  const contrast = 1 + (2 * from) / span;
  const brightness = 1 / (contrast * span);
  const saturation = span;
  return `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${saturation.toFixed(3)})`;
}
