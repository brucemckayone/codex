/**
 * An org installs as its own app (Codex-4mxee.10.5; prototype H's "Add <org>
 * to your home screen. Opens like an app, with <org>'s own icon and name.";
 * owner, 2026-12-15: "make it true").
 *
 * Each org's address serves its own web app manifest (`/manifest.webmanifest`)
 * and touch icon (`/app-icon.png`): its name, its home, its brand's colours,
 * and its logo as the icon WHEN THE LOGO CAN BE ONE. A logo can be one when it
 * is a PNG (iOS draws its home-screen icon from `apple-touch-icon`, a PNG, not
 * from the manifest) that is square and at least `APP_ICON_MIN_PX` (Chrome
 * draws its icon from 192; iOS from 180). A wordmark, an SVG, a WebP or a
 * small logo cannot: the platform's icon stands in, and the You page's line
 * leaves "icon" out, so it never says something false.
 */

/** The smallest square an installed icon is drawn from (Chrome: 192; iOS: 180). */
export const APP_ICON_MIN_PX = 192;
/** How far from square a logo may be and still be an icon. */
const SQUARE_SLACK = 0.02;
/** Where the org's address serves its touch icon (`routes/_org/[slug]/app-icon.png`). */
export const ORG_APP_ICON_PATH = '/app-icon.png';
/** Where the org's address serves its manifest (`routes/_org/[slug]/manifest.webmanifest`). */
export const ORG_MANIFEST_PATH = '/manifest.webmanifest';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** A PNG's size from its header (IHDR is always the first chunk); null for anything else. */
export function pngSize(
  bytes: Uint8Array
): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  if (!PNG_SIGNATURE.every((byte, i) => bytes[i] === byte)) return null;
  const type = String.fromCharCode(
    bytes[12] ?? 0,
    bytes[13] ?? 0,
    bytes[14] ?? 0,
    bytes[15] ?? 0
  );
  if (type !== 'IHDR') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

/** A logo that can stand as a home-screen icon: square (near enough), and big enough. */
export function servesAsIcon({
  width,
  height,
}: {
  width: number;
  height: number;
}): boolean {
  if (Math.min(width, height) < APP_ICON_MIN_PX) return false;
  return Math.abs(width - height) <= Math.max(width, height) * SQUARE_SLACK;
}

/** The org's own icon: its logo, at its own size. */
export interface OrgAppIcon {
  width: number;
  height: number;
}

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

export interface OrgManifest {
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: 'standalone';
  background_color: string;
  theme_color?: string;
  icons: ManifestIcon[];
}

/** The platform's own icons (static/manifest.json's), for an org whose logo cannot be one. */
const PLATFORM_ICONS: ManifestIcon[] = [
  {
    src: '/icon-192.png',
    sizes: '192x192',
    type: 'image/png',
    purpose: 'any maskable',
  },
  {
    src: '/icon-512.png',
    sizes: '512x512',
    type: 'image/png',
    purpose: 'any maskable',
  },
];

/**
 * The page's ground with no brand background: org-brand.css draws
 * `--color-background: var(--brand-bg, white)`.
 */
const DEFAULT_GROUND = '#ffffff';

/** A brand colour as the brand editor saves it (hex); anything else is not written. */
const hex = (value: string | null | undefined): string | null =>
  value && /^#[0-9a-f]{3,8}$/i.test(value) ? value : null;

export function orgManifest(
  org: {
    name: string;
    brandColors?: { primary?: string; background?: string | null };
  },
  icon: OrgAppIcon | null
): OrgManifest {
  const theme = hex(org.brandColors?.primary);
  return {
    name: org.name,
    short_name: org.name,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: hex(org.brandColors?.background) ?? DEFAULT_GROUND,
    ...(theme ? { theme_color: theme } : {}),
    icons: icon
      ? [
          {
            src: ORG_APP_ICON_PATH,
            sizes: `${icon.width}x${icon.height}`,
            type: 'image/png',
            purpose: 'any',
          },
        ]
      : PLATFORM_ICONS,
  };
}
