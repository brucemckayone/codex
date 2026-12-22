/**
 * The Front's settings as every reader takes them (Org Home epic 12,
 * Codex-4mxee.12.3), with no schema: the Front itself reads them in the
 * browser, so they load from `@codex/validation/pure` (Codex-4mxee.10.17).
 * What the org may SAVE is `frontSettingsSchema` in `schemas/front.ts`;
 * `readFront` keeps exactly what that schema keeps, field by field, and
 * `__tests__/front-reader.test.ts` holds the two together.
 */
import type { FrontSettings } from '../schemas/front';

/** The three looks an org picks from (World leads, decided 2026-12-09). */
export const FRONT_LOOKS = ['world', 'stage', 'letter'] as const;
export type FrontLook = (typeof FRONT_LOOKS)[number];
export const DEFAULT_FRONT_LOOK: FrontLook = 'world';

/**
 * Each block's designed layouts, in H's order (the first is a block's own
 * default only where a look names none: `FRONT_LOOK_DEFAULTS`). `media` is
 * what stands behind or beside the first screen's words.
 */
export const FRONT_LAYOUTS = {
  top: ['centre', 'low', 'side'],
  media: ['world', 'picture', 'film', 'none'],
  taste: ['row', 'lead', 'list'],
  inside: ['doors', 'index'],
  portal: ['window', 'billboard', 'plate'],
  who: ['faces', 'letter'],
  proof: ['one', 'three'],
  offer: ['steps', 'table'],
  close: ['ground', 'plain'],
} as const;
export type FrontLayoutKey = keyof typeof FRONT_LAYOUTS;
export type FrontLayouts = {
  [K in FrontLayoutKey]?: (typeof FRONT_LAYOUTS)[K][number];
};

/** Each look's own layouts: what the page draws until the org picks one. */
export const FRONT_LOOK_DEFAULTS: Record<FrontLook, Required<FrontLayouts>> = {
  world: {
    top: 'centre',
    media: 'world',
    taste: 'row',
    inside: 'doors',
    portal: 'window',
    who: 'faces',
    proof: 'one',
    offer: 'steps',
    close: 'ground',
  },
  stage: {
    top: 'low',
    media: 'picture',
    taste: 'row',
    inside: 'doors',
    portal: 'billboard',
    who: 'faces',
    proof: 'one',
    offer: 'steps',
    close: 'ground',
  },
  letter: {
    top: 'side',
    media: 'picture',
    taste: 'list',
    inside: 'index',
    portal: 'plate',
    who: 'letter',
    proof: 'three',
    offer: 'table',
    close: 'plain',
  },
};

/** The button's words: "Join free", "Start watching free", or the org's own. */
export const FRONT_CTAS = ['join', 'start', 'own'] as const;
export type FrontCta = (typeof FRONT_CTAS)[number];

/** The two blocks an org may switch off ("the org's choice" in H). */
export const FRONT_SWITCHES = ['who', 'proof'] as const;
export type FrontSwitch = (typeof FRONT_SWITCHES)[number];

/** Every length the settings page counts down from. */
export const FRONT_LIMITS = {
  say: 80,
  line: 140,
  ctaWords: 18,
  pictureAlt: 120,
  notePara: 400,
  noteParas: 2,
  quote: 280,
  quoteBy: 60,
  quotes: 3,
} as const;

/**
 * Plain words: no markup and no control characters. The page escapes text
 * anyway; refusing `<` and `>` keeps a stored value from ever being markup,
 * wherever it is read later (the share card, the structured data).
 */
export const FRONT_NOT_PLAIN = /[<>\p{Cc}]/u;

// ── What only the server writes ──────────────────────────────────────────

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PICTURE_KEY = new RegExp(`^front/${UUID}/pictures/${UUID}$`);
/** A poster's colours: the web's hash of the world's colours it was drawn in. */
export const FRONT_POSTER_COLOURS = /^[0-9a-f]{16}$/;

/**
 * The folder of one uploaded Front picture: `{key}/{sm,md,lg,xl}.webp` and
 * `{key}/share.jpg`. A fresh id per upload, so nothing is ever overwritten.
 */
export function frontPictureKey(orgId: string, imageId: string): string {
  return `front/${orgId}/pictures/${imageId}`;
}

/**
 * The folder of the world's poster drawn in one set of colours:
 * `{key}/wide.webp`, `{key}/tall.webp` and `{key}/share.jpg`. One key per set
 * of colours, so what a key holds never changes and the CDN keeps it a year.
 */
export function frontPosterKey(orgId: string, colours: string): string {
  return `front/${orgId}/posters/${colours}`;
}

/** The world's poster, its two shapes and its share size (D2 figure 6). */
export const FRONT_POSTER_SIZES = {
  wide: [720, 450],
  tall: [195, 422],
  share: [1200, 630],
} as const;

/** The Front picture the server stored: its folder and its upright size. */
export type FrontPicture = { key: string; w: number; h: number };
/** The world's poster the server drew: the colours it was drawn in. */
export type FrontPoster = { colours: string };

/** The whole stored value: the org's settings and the server's two uploads. */
export type StoredFront = FrontSettings & {
  picture?: FrontPicture;
  poster?: FrontPoster;
};

// ── The field-by-field read ──────────────────────────────────────────────

/** One field's rule: the value as the save schema hands it back, or undefined when it refuses it. */
type Rule = (value: unknown) => unknown;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The save schema's `words(max)`: trimmed, then at most `max` long and plain. */
const words =
  (max: number, min = 0): Rule =>
  (value) => {
    if (typeof value !== 'string') return undefined;
    const text = value.trim();
    return text.length >= min &&
      text.length <= max &&
      !FRONT_NOT_PLAIN.test(text)
      ? text
      : undefined;
  };

const oneOf =
  (options: readonly string[]): Rule =>
  (value) =>
    typeof value === 'string' && options.includes(value) ? value : undefined;

const matching =
  (pattern: RegExp): Rule =>
  (value) =>
    typeof value === 'string' && pattern.test(value) ? value : undefined;

/** A whole number above zero (`z.number().int().positive()`). */
const count: Rule = (value) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    ? value
    : undefined;

/** At most `max` items, each kept by `item`; one refused item refuses the list. */
const listOf =
  (item: Rule, max: number): Rule =>
  (value) => {
    if (!Array.isArray(value) || value.length > max) return undefined;
    const kept = value.map(item);
    return kept.includes(undefined) ? undefined : kept;
  };

/** `.strict()`: only these keys, every one kept by its rule. */
const strictObject =
  (shape: Record<string, Rule>): Rule =>
  (value) => {
    if (!isPlainObject(value)) return undefined;
    if (Object.keys(value).some((key) => !Object.hasOwn(shape, key))) {
      return undefined;
    }
    const out: Record<string, unknown> = {};
    for (const [key, rule] of Object.entries(shape)) {
      const kept = rule(value[key]);
      if (kept === undefined) return undefined;
      out[key] = kept;
    }
    return out;
  };

/** Each switch at most once. */
const switches: Rule = (value) => {
  const kept = listOf(oneOf(FRONT_SWITCHES), FRONT_SWITCHES.length)(value);
  return Array.isArray(kept) && new Set(kept).size === kept.length
    ? kept
    : undefined;
};

/**
 * Each field's own rule, in the save schema's order (so a read writes its
 * keys in the order the schema-based read did). Every field of the stored
 * value but `layouts`, which is read block by block below: a field the save
 * schema gains and this map lacks is a type error here.
 */
const FIELD_RULES: Record<Exclude<keyof StoredFront, 'layouts'>, Rule> = {
  look: oneOf(FRONT_LOOKS),
  say: words(FRONT_LIMITS.say),
  line: words(FRONT_LIMITS.line),
  cta: oneOf(FRONT_CTAS),
  ctaWords: words(FRONT_LIMITS.ctaWords),
  pictureAlt: words(FRONT_LIMITS.pictureAlt),
  off: switches,
  note: listOf(words(FRONT_LIMITS.notePara), FRONT_LIMITS.noteParas),
  quotes: listOf(
    strictObject({
      text: words(FRONT_LIMITS.quote, 1),
      by: words(FRONT_LIMITS.quoteBy, 1),
      // The org ticks that it has the person's permission (D2 decision 3).
      permission: (value) => (value === true ? true : undefined),
    }),
    FRONT_LIMITS.quotes
  ),
  picture: strictObject({
    key: matching(PICTURE_KEY),
    w: count,
    h: count,
  }),
  poster: strictObject({ colours: matching(FRONT_POSTER_COLOURS) }),
};

/**
 * The stored value as every reader takes it: each field kept only if it
 * passes its own rule, each layout only if it is one of its block's. Never
 * throws; nothing, or a string that is not a JSON object, reads as `{}`.
 */
export function readFront(raw: string | null | undefined): StoredFront {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!isPlainObject(parsed)) return {};
  const out: Record<string, unknown> = {};
  for (const [field, rule] of Object.entries(FIELD_RULES)) {
    const kept = rule(parsed[field]);
    if (kept !== undefined) out[field] = kept;
  }
  if (typeof parsed.layouts === 'object' && parsed.layouts !== null) {
    const layouts: Record<string, string> = {};
    for (const [block, value] of Object.entries(parsed.layouts)) {
      const allowed = FRONT_LAYOUTS[block as FrontLayoutKey] as
        | readonly string[]
        | undefined;
      if (allowed && typeof value === 'string' && allowed.includes(value)) {
        layouts[block] = value;
      }
    }
    if (Object.keys(layouts).length > 0) out.layouts = layouts;
  }
  return out as StoredFront;
}
