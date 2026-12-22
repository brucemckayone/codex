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
 * Every reader goes through `readFront` (`pure/front.ts`, zod-free, since the
 * Front reads it in the browser), which keeps each good field and drops each
 * bad one, so a value an older rule allowed never blanks the page.
 */
import { z } from 'zod';
import {
  FRONT_CTAS,
  FRONT_LAYOUTS,
  FRONT_LIMITS,
  FRONT_LOOKS,
  FRONT_NOT_PLAIN,
  FRONT_SWITCHES,
} from '../pure/front';

const words = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !FRONT_NOT_PLAIN.test(s), 'Words only: no markup');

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

/**
 * What the org writes, through the brand save. Strict: nothing else.
 * `readFront` is pinned to it by `__tests__/front-reader.test.ts`: change a
 * field here and that test fails until the reader follows.
 */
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
