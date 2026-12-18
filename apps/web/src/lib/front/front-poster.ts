/**
 * The Front's uploads by address (Codex-4mxee.12.1, 12.3; D2 decision 2):
 * the org's own picture and the world's baked poster, both stored by KEY on
 * the assets bucket (`@codex/validation` `frontPictureKey`, `frontPosterKey`)
 * and turned into URLs here against the host public info names
 * (`mediaBaseUrl`). PURE.
 *
 * THE POSTER IS KEYED BY ITS COLOURS. A poster is a frame of the org's world,
 * and the world is drawn from the brand's colours (its shader's own, when it
 * set them). So the poster's name is a hash of exactly those inputs: a brand
 * change makes a new name, the old poster is never shown for the new colours,
 * and the page needs no other signal to know a poster is stale. The studio
 * bakes under the same hash (12.3's studio side), so both read this function.
 */
import {
  FRONT_POSTER_SIZES,
  readFront,
  type StoredFront,
} from '@codex/validation/pure';
import { parseStoredOverrides } from '$lib/front/stored-overrides';

/** What the world's colours are made from, as the org's public info carries them. */
export interface PosterInputs {
  primary: string | null | undefined;
  secondary: string | null | undefined;
  accent: string | null | undefined;
  background: string | null | undefined;
  /** The brand's token overrides: the shader's own colours and their switch. */
  overrides: Readonly<Record<string, unknown>>;
}

const SHADER_KEYS = [
  'shader-use-custom-colors',
  'shader-color-primary',
  'shader-color-secondary',
  'shader-color-accent',
] as const;

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const MASK = 0xffffffffffffffffn;

/** FNV-1a, 64 bits, as 16 hex digits: short, stable, the same on both sides. */
function fnv64(text: string): string {
  let hash = FNV_OFFSET;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= BigInt(byte);
    hash = (hash * FNV_PRIME) & MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

const norm = (v: unknown): string =>
  typeof v === 'string' ? v.trim().toLowerCase() : '';

/**
 * The poster's colours name: the brand's four colours and, when the shader
 * uses its own, the shader's three, in a fixed order. Off, the shader's
 * stored colours do not change the world, so they do not change the name.
 */
export function posterColours(i: PosterInputs): string {
  const own = norm(i.overrides['shader-use-custom-colors']) === '1';
  const parts = [i.primary, i.secondary, i.accent, i.background].map(norm);
  if (own) {
    for (const key of SHADER_KEYS.slice(1)) parts.push(norm(i.overrides[key]));
  }
  return fnv64(`${own ? 'own' : 'brand'}|${parts.join('|')}`);
}

/** The brand as it is stored: its four colours and its token overrides' JSON. */
export interface StoredBrand {
  primary: string | null | undefined;
  secondary: string | null | undefined;
  accent: string | null | undefined;
  background: string | null | undefined;
  tokenOverrides: string | null | undefined;
}

/**
 * {@link posterColours} from the brand as it is stored: the page reads it
 * from the org's public info, the studio from its own settings, and the two
 * are the same row, so they name the same poster.
 */
export function brandPosterColours(b: StoredBrand): string {
  return posterColours({
    ...b,
    overrides: parseStoredOverrides(b.tokenOverrides),
  });
}

/**
 * The colours the studio should bake a poster for, or null when the saved
 * poster is already for the saved colours.
 */
export function posterToBake(settings: {
  primaryColorHex: string | null;
  secondaryColorHex: string | null;
  accentColorHex: string | null;
  backgroundColorHex: string | null;
  tokenOverrides: string | null;
  front: string | null;
}): string | null {
  const colours = brandPosterColours({
    primary: settings.primaryColorHex,
    secondary: settings.secondaryColorHex,
    accent: settings.accentColorHex,
    background: settings.backgroundColorHex,
    tokenOverrides: settings.tokenOverrides,
  });
  return readFront(settings.front).poster?.colours === colours ? null : colours;
}

export interface PosterUrls {
  wide: string;
  tall: string;
  share: string;
}

/**
 * The baked poster for these colours, or null: no host, none baked, or one
 * baked for colours the brand no longer has.
 */
export function posterOf(
  front: Pick<StoredFront, 'poster'>,
  orgId: string,
  colours: string,
  base: string | null | undefined
): PosterUrls | null {
  if (!base || front.poster?.colours !== colours) return null;
  const at = `${base}/front/${orgId}/posters/${colours}`;
  return {
    wide: `${at}/wide.webp`,
    tall: `${at}/tall.webp`,
    share: `${at}/share.jpg`,
  };
}

/** The poster's two shapes' sizes, for the boxes that hold them. */
export const POSTER_BOX = {
  wide: FRONT_POSTER_SIZES.wide,
  tall: FRONT_POSTER_SIZES.tall,
} as const;

export interface PictureUrls {
  /** The still a box draws with no srcset (800 wide). */
  src: string;
  srcset: string;
  w: number;
  h: number;
  /** Its link-preview copy, 1200 by 630. */
  share: string;
}

// The widths every still is written at (`processStillVariants`, as page images).
const PICTURE_WIDTHS = { sm: 200, md: 400, lg: 800, xl: 1600 } as const;

/** The org's own Front picture by its stored key, or null with none or no host. */
export function pictureOf(
  front: Pick<StoredFront, 'picture'>,
  base: string | null | undefined
): PictureUrls | null {
  const pic = front.picture;
  if (!base || !pic) return null;
  const at = `${base}/${pic.key}`;
  const seen = new Set<number>();
  const srcset: string[] = [];
  for (const [variant, nominal] of Object.entries(PICTURE_WIDTHS)) {
    const width = Math.min(nominal, pic.w);
    if (seen.has(width)) continue;
    seen.add(width);
    srcset.push(`${at}/${variant}.webp ${width}w`);
  }
  return {
    src: `${at}/lg.webp`,
    srcset: srcset.join(', '),
    w: pic.w,
    h: pic.h,
    share: `${at}/share.jpg`,
  };
}
