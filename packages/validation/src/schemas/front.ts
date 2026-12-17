/**
 * The Front's settings: the page that sells an org (Org Home epic 12,
 * Codex-4mxee.12.3; D2 decision 1, decided 2026-12-09).
 *
 * ONE COLUMN, ITS OWN RULES. `branding_settings.front` holds a JSON object,
 * beside `token_overrides` and not inside it: a stored override must be one
 * CSS value, so a headline such as "Don't wait" would be refused there, and
 * every new override key has to be kept out of the CSS by name.
 *
 * TWO WRITERS, kept apart by the shape:
 * - the org writes the look, each block's layout, the words, the button, the
 *   picture's words, the switches, the note and the quotes, through the
 *   brand save (`frontJsonSchema`, strict: anything else is refused);
 * - the server alone writes `picture` (the front-picture upload) and `poster`
 *   (the front-poster upload). The save keeps whatever the row already holds
 *   for them, so no browser can point the Front at a picture it did not
 *   upload.
 *
 * Every bound is H's (`home/kit/front.js`, `settings.js`): 80, 140 and 18
 * characters for the headline, its line and the button's own words, 120 for
 * the picture's words, up to three quotes.
 *
 * Every reader goes through `readFront`, which keeps each good field and
 * drops each bad one, so a value an older rule allowed never blanks the page.
 */
import { z } from 'zod';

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
const NOT_PLAIN = /[<>\p{Cc}]/u;
const words = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !NOT_PLAIN.test(s), 'Words only: no markup');

const layoutsSchema = z
  .object({
    top: z.enum(FRONT_LAYOUTS.top),
    media: z.enum(FRONT_LAYOUTS.media),
    taste: z.enum(FRONT_LAYOUTS.taste),
    inside: z.enum(FRONT_LAYOUTS.inside),
    portal: z.enum(FRONT_LAYOUTS.portal),
    who: z.enum(FRONT_LAYOUTS.who),
    proof: z.enum(FRONT_LAYOUTS.proof),
    offer: z.enum(FRONT_LAYOUTS.offer),
    close: z.enum(FRONT_LAYOUTS.close),
  })
  .partial()
  .strict();

const quoteSchema = z
  .object({
    text: words(FRONT_LIMITS.quote).pipe(z.string().min(1)),
    by: words(FRONT_LIMITS.quoteBy).pipe(z.string().min(1)),
    // The org ticks that it has the person's permission (D2 decision 3).
    permission: z.literal(true),
  })
  .strict();

/** What the org writes, through the brand save. Strict: nothing else. */
export const frontSettingsSchema = z
  .object({
    look: z.enum(FRONT_LOOKS),
    layouts: layoutsSchema,
    say: words(FRONT_LIMITS.say),
    line: words(FRONT_LIMITS.line),
    cta: z.enum(FRONT_CTAS),
    ctaWords: words(FRONT_LIMITS.ctaWords),
    pictureAlt: words(FRONT_LIMITS.pictureAlt),
    off: z
      .array(z.enum(FRONT_SWITCHES))
      .max(FRONT_SWITCHES.length)
      .refine((l) => new Set(l).size === l.length, 'Each switch once'),
    note: z.array(words(FRONT_LIMITS.notePara)).max(FRONT_LIMITS.noteParas),
    quotes: z.array(quoteSchema).max(FRONT_LIMITS.quotes),
  })
  .partial()
  .strict();
export type FrontSettings = z.infer<typeof frontSettingsSchema>;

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

const pictureSchema = z
  .object({
    key: z.string().regex(PICTURE_KEY),
    w: z.number().int().positive(),
    h: z.number().int().positive(),
  })
  .strict();
const posterSchema = z
  .object({ colours: z.string().regex(FRONT_POSTER_COLOURS) })
  .strict();
export type FrontPicture = z.infer<typeof pictureSchema>;
export type FrontPoster = z.infer<typeof posterSchema>;

/** The whole stored value: the org's settings and the server's two uploads. */
export type StoredFront = FrontSettings & {
  picture?: FrontPicture;
  poster?: FrontPoster;
};

/**
 * The brand save's `front` field: a JSON object string, or null to clear the
 * org's settings (the uploads are kept, by the service). Absence changes
 * nothing.
 */
export const frontJsonSchema = z
  .string()
  .max(16_384)
  .nullable()
  .optional()
  .superRefine((json, ctx) => {
    if (json === null || json === undefined) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'front must be JSON' });
      return;
    }
    const result = frontSettingsSchema.safeParse(parsed);
    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({
          code: 'custom',
          message: issue.message,
          path: ['front', ...issue.path.map(String)],
        });
      }
    }
  });

/** Each field's own rule, for the field-by-field read. */
const FIELD_RULES: Record<keyof StoredFront, z.ZodType> = {
  ...frontSettingsSchema.shape,
  picture: pictureSchema,
  poster: posterSchema,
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
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {};
  }
  const source = parsed as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [field, rule] of Object.entries(FIELD_RULES)) {
    if (field === 'layouts') continue;
    const result = rule.safeParse(source[field]);
    if (result.success && result.data !== undefined) out[field] = result.data;
  }
  if (typeof source.layouts === 'object' && source.layouts !== null) {
    const layouts: Record<string, string> = {};
    for (const [block, value] of Object.entries(source.layouts)) {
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
