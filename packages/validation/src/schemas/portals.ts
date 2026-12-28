import { PRICE_LIMITS } from '@codex/constants';
import type { PortalDoc, PortalPicture } from '@codex/shared-types';
import { z } from 'zod';
import { queryFlagSchema, uuidSchema } from '../primitives';
import { COVER_ENGRAVING_INKS } from '../pure/cover-engraving';
import { createSearchQuerySchema } from '../shared/search-schema';

/**
 * What the portal maker sends (`PortalDoc`, `@codex/shared-types`).
 *
 * The document is checked for its SHAPE and its size, not for whether it is
 * ready: it is saved a second after somebody stops typing, so an emptied name,
 * a price of 3p or a trailing space must all be kept as they are. What a
 * portal needs before it can go live is asked at a publish.
 *
 * The bounds are generous on purpose. An old page's words come into the
 * document as they were, and one that was refused could never be saved again.
 */

// ── The document ─────────────────────────────────────────────────────────────

/** One text: as much as today's builder can store in one section. */
const TEXT_MAX = 16_384;
/** How many of anything in a list, today's sections among them. */
const LIST_MAX = 60;
/** The whole of it. Real ones are 3 to 6 KB. */
const DOC_MAX = 262_144;

const textSchema = z
  .string()
  .max(TEXT_MAX, 'One of the texts here is longer than can be saved');
/** A page's id or a field's, from the list of pages. */
const nameSchema = z.string().min(1).max(60);

const pictureShape = {
  key: z.string().min(1).max(500),
  w: z.number().int().positive().nullable(),
  h: z.number().int().positive().nullable(),
};
const pictureSchema = z
  .object(pictureShape)
  .strict() satisfies z.ZodType<PortalPicture>;

const choiceSchema = z.union([
  textSchema,
  z.boolean(),
  z.null(),
  z.array(textSchema).max(LIST_MAX),
  z
    .array(z.object({ title: textSchema, line: textSchema }).strict())
    .max(LIST_MAX),
  pictureSchema,
]);

/** Pence as typed: a price too low to sell at is told of at a publish. */
const penceSchema = z
  .number()
  .int()
  .min(0)
  .max(PRICE_LIMITS.MAX_CENTS)
  .nullable();

const unique = (values: readonly string[]) =>
  new Set(values).size === values.length;

const stageSchema = z
  .object({
    id: uuidSchema,
    // As long as their columns, and as today's save allows.
    name: z.string().max(255),
    gloss: z.string().max(2000),
    about: z.string().max(2000),
    picture: pictureSchema.nullable(),
    practices: z
      .array(z.object({ content: uuidSchema, tryIt: z.boolean() }).strict())
      .max(200)
      .refine(
        (practices) => unique(practices.map(({ content }) => content)),
        'A stage holds a piece once'
      ),
  })
  .strict();

const fewWithin = (max: number) => (record: Record<string, unknown>) =>
  Object.keys(record).length <= max;

/** The checkout's own ids for the ways to pay (`offer-paths.ts`, in the web). */
export const PORTAL_PAY_WAY =
  /^(?:purchase|subscription-(?:monthly|annual)|tier:[0-9a-f-]{36})$/;
const payWaySchema = z.string().regex(PORTAL_PAY_WAY);

const payWordsSchema = z
  .object({
    ways: z
      .record(
        payWaySchema,
        z
          .object({
            name: textSchema,
            line: textSchema,
            points: z.array(textSchema).max(LIST_MAX),
          })
          .strict()
      )
      // One that is gone keeps its words, so there can be more than are sold.
      .refine(fewWithin(300), 'Too many ways to pay'),
    best: payWaySchema.nullable(),
    note: textSchema,
  })
  .strict();

export const portalDocSchema = z
  .object({
    title: z.string().max(500),
    line: textSchema,
    forYou: textSchema,
    after: z.array(textSchema).max(LIST_MAX),
    needs: textSchema,
    guide: z
      .object({
        name: textSchema,
        role: textSchema,
        words: textSchema,
        picture: pictureSchema.nullable(),
      })
      .strict(),
    voices: z
      .array(z.object({ text: textSchema, by: textSchema }).strict())
      .max(LIST_MAX),
    faq: z
      .array(z.object({ question: textSchema, answer: textSchema }).strict())
      .max(LIST_MAX),
    off: z
      .array(z.enum(['why', 'guide', 'voices', 'faq']))
      .refine(unique, 'A part is left off once'),
    page: nameSchema.nullable(),
    choices: z
      .record(
        nameSchema,
        z
          .record(nameSchema, choiceSchema)
          .refine(fewWithin(LIST_MAX), 'Too many choices for one page')
      )
      .refine(fewWithin(LIST_MAX), 'Too many pages'),
    cover: z
      .object({ ...pictureShape, drawn: z.string().min(1).max(40).nullable() })
      .strict()
      .nullable(),
    firstPicture: pictureSchema.nullable(),
    film: uuidSchema.nullable(),
    searchWords: z
      .object({ title: z.string().max(160), line: z.string().max(320) })
      .strict(),
    stages: z
      .array(stageSchema)
      .max(100)
      .refine(
        (stages) => unique(stages.map(({ id }) => id)),
        'Two stages have the same id'
      ),
    price: z
      .object({
        once: penceSchema,
        monthly: penceSchema,
        yearly: penceSchema,
        memberships: z.array(uuidSchema).max(100),
      })
      .strict(),
    payWords: payWordsSchema,
    ours: z.array(textSchema).max(200),
    oldWords: z
      .array(
        z
          .object({ part: nameSchema, title: z.boolean(), text: textSchema })
          .strict()
      )
      .max(1000),
  })
  .strict()
  .refine(
    (doc) => JSON.stringify(doc).length <= DOC_MAX,
    'This portal holds more words than can be saved'
  ) satisfies z.ZodType<PortalDoc>;

// ── The requests ─────────────────────────────────────────────────────────────

/** `portalId`, not a bare `:id`: `procedure()` would take that for a space's. */
export const portalParamsSchema = z.object({ portalId: uuidSchema });

const spaceShape = { organizationId: uuidSchema };
/** Every request names its space; the server checks who asks. */
export const portalSpaceQuerySchema = z.object(spaceShape);

/** Closing a space: its name, typed to confirm. */
export const closeSpaceBodySchema = z.object({
  name: z.string().trim().min(1).max(255),
});

const pageShape = (limit: number) => ({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(limit).default(limit),
});

/** 1. The list. */
export const listPortalsQuerySchema = z.object({
  ...spaceShape,
  ...pageShape(50),
});

/** 2, and 11. */
export const portalPeriodQuerySchema = z.object({
  ...spaceShape,
  period: z.enum(['7d', '30d', '90d', 'all']).default('30d'),
});

/**
 * 3. A new one, from its name, or with a document of its own: that is how a
 * copy is made, by the web's server, which alone can read an old page. Its
 * stages are new ones, with ids nobody has.
 */
export const makePortalBodySchema = z.union([
  z.object({ title: z.string().trim().min(1).max(500) }).strict(),
  z.object({ doc: portalDocSchema }).strict(),
]);

/** The number the last answer gave; 0 before the first save. */
const revSchema = z.number().int().min(0);

/** 5. The whole document, a second after typing stops. */
export const savePortalDraftBodySchema = z
  .object({
    rev: revSchema,
    doc: portalDocSchema,
    /** How many changes wait, as the maker counts them, for the list. */
    changes: z.number().int().min(0).max(10_000),
  })
  .strict();

/** 6. In the address: a DELETE has no body everywhere. */
export const discardPortalDraftQuerySchema = z.object({
  ...spaceShape,
  rev: z.coerce.number().int().min(0),
});

/** 7. What is published is the draft of that number, over the portal so marked. */
export const publishPortalBodySchema = z
  .object({ rev: revSchema, liveRev: z.string().max(64) })
  .strict();

/** 8, and 9. */
export const portalSwitchBodySchema = z.object({ on: z.boolean() }).strict();

/**
 * 10. What the picture is for. Only the draft will name it. A stage's stands in
 * the stage's own folder, so that one says which.
 */
export const portalPictureKindQuerySchema = z.discriminatedUnion('for', [
  z.object({ ...spaceShape, for: z.enum(['cover', 'guide', 'choice']) }),
  z.object({ ...spaceShape, for: z.literal('stage'), stageId: uuidSchema }),
]);

/** 10, a cover's two drawings: of which cover, and in which inks. */
export const portalDrawingsQuerySchema = z.object({
  ...spaceShape,
  key: pictureShape.key,
  inks: z.string().regex(COVER_ENGRAVING_INKS),
});

/** 13. */
export const portalAddressBodySchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Use small letters, numbers and single hyphens'
      ),
  })
  .strict();

/** The chooser: every piece of the space, whoever made it. */
export const portalPiecesQuerySchema = z.object({
  ...spaceShape,
  ...pageShape(24),
  q: createSearchQuerySchema().optional(),
  kind: z.enum(['video', 'audio', 'written']).optional(),
  /** Only those in no portal yet. */
  unused: queryFlagSchema.default(false),
});
