/**
 * Image limits and still folder names that browser code reads too
 * (Codex-4mxee.10.17 moved them here from `image.ts`, which keeps the
 * upload checks).
 */

/**
 * Maximum image size: 5MB
 */
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

/**
 * The widest picture a still is stored at (its `xl` variant), and so the
 * widest the studio shrinks a photo to before uploading it (Codex-kk9nv.12).
 */
export const MAX_IMAGE_WIDTH = 1600;

/**
 * The most pixels the server decodes, read from the file's header before any
 * decoding (Codex-kk9nv.12). A Worker isolate has 128 MB for the JS heap and
 * Wasm together, and Photon's decode alone peaks at about 11 bytes a pixel: a
 * 12 MP phone photo needs 137 MB before a single variant is made. At
 * 1600 x 1600 the measured peak is 66 MB in the worst shape tried (a
 * 2000 x 1280 PNG made into a page image). The studio
 * shrinks every photo to fit before sending it, so only a caller that skips
 * the studio ever meets this limit.
 */
export const MAX_IMAGE_PIXELS = MAX_IMAGE_WIDTH * MAX_IMAGE_WIDTH;

/**
 * A still's folder name (Codex-kk9nv.5): `{width}x{height}-{8 hex}`, the
 * picture's upright size and a nonce. Each upload of a content thumbnail,
 * avatar, category cover or course still writes its four files into a new
 * folder named this way, so the address the row already stores carries the
 * size and no column has to (owner, 2026-10-21: "shouldnt it be prat of the
 * file name"). The nonce keeps two uploads of one size apart, which is what
 * lets every file be cached as immutable.
 *
 * The writer and every reader use this one pattern, so they cannot disagree.
 */
const STILL_FOLDER_NAME = /^([1-9]\d{0,4})x([1-9]\d{0,4})-[0-9a-f]{8}$/;

/** The folder name for one upload; `nonce` is 8 lowercase hex characters. */
export function stillFolderName(
  size: { width: number; height: number },
  nonce: string
): string {
  return `${size.width}x${size.height}-${nonce}`;
}

/**
 * The size a still folder's name records, or null for any other name. An
 * image uploaded before kk9nv.5 keeps its files directly under its base key,
 * with no size in its address.
 */
export function readStillFolderName(
  name: string
): { width: number; height: number } | null {
  const match = STILL_FOLDER_NAME.exec(name);
  if (!match) return null;
  return { width: Number(match[1]), height: Number(match[2]) };
}
