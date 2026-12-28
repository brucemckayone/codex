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

/**
 * The widest a shared link's picture is made: Open Graph's 1200. A narrower
 * picture keeps its own width.
 */
export const SHARE_PICTURE_WIDTH = 1200;

/** The things a link to which shows a picture: a piece, a portal (its course), a topic. */
export const SHARED_KINDS = ['piece', 'portal', 'topic'] as const;
export type SharedKind = (typeof SHARED_KINDS)[number];

/**
 * What a shared link's picture is called when its folder's name records no
 * size: a frame of the film, or an upload from before Codex-kk9nv.5. Such a
 * folder can be written again, so its address says nothing of which picture it
 * is, and may be kept for an hour only.
 */
export const UNSIZED_SHARE_NAME = 'picture';

/**
 * The name a shared link's picture goes by: its folder's own, so a new picture
 * is a new address, or {@link UNSIZED_SHARE_NAME}.
 */
export function sharePictureName(folder: string): string {
  const name = folder.slice(folder.lastIndexOf('/') + 1);
  return readStillFolderName(name) ? name : UNSIZED_SHARE_NAME;
}

/** Where content-api answers with it, from the folder its picture is in. */
export function sharePicturePath(
  kind: SharedKind,
  id: string,
  folder: string
): string {
  return `/api/content/public/share/${kind}/${id}/${sharePictureName(folder)}.jpg`;
}

/**
 * The size a shared link's picture has, read back from its address; null for
 * one whose name records none.
 */
export function sharePictureSize(
  path: string
): { width: number; height: number } | null {
  const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.jpg$/, '');
  const size = readStillFolderName(name);
  if (!size) return null;
  const width = Math.min(SHARE_PICTURE_WIDTH, size.width);
  return { width, height: Math.round(width / (size.width / size.height)) };
}

/**
 * The box a logo has in an email, in the reader's pixels: every one is this
 * high, and none is wider. Its file is three times that, for sharp screens.
 */
export const EMAIL_LOGO = { height: 60, width: 190, scale: 3 } as const;

/** Where the small copy of a space's logo is kept, beside the logo. */
export function emailLogoKey(organizationId: string): string {
  return `logos/${organizationId}/email.png`;
}

/**
 * Where content-api answers with a space's logo as an email shows it, or null
 * for a space whose logo no email can: none saved, or a kind we make no small
 * copy of (an SVG). Known from the row alone, so no email waits for a picture.
 *
 * `savedAt` is only there to make a new logo a new address, since mail
 * programs keep a picture by its address: whatever it says, the answer is the
 * logo the space has now.
 */
export function emailLogoPath(
  organizationId: string,
  logo: { r2Path: string | null; savedAt: Date }
): string | null {
  if (!logo.r2Path || !/\.(png|jpg|webp)$/.test(logo.r2Path)) return null;
  const version = Math.floor(logo.savedAt.getTime() / 1000).toString(36);
  return `/api/content/public/email-logo/${organizationId}/${version}.png`;
}
