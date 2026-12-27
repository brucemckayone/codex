import { z } from 'zod';
import { createSlugSchema, priceCentsSchema, uuidSchema } from '../primitives';
import { COVER_ENGRAVING_INKS } from '../pure/cover-engraving';
import { STAGE_ABOUT_MAX_LENGTH } from '../pure/limits';
import { createSearchQuerySchema } from '../shared/search-schema';
import {
  buttonActionSchema,
  COLOUR_SCHEME_IDS,
  PAGE_STYLE_IDS,
  pageDialsSchema,
  pageFacetsSchema,
  pageLetteredSchema,
  pagePageSchema,
  pageWorldSchema,
  SECTION_SPACING_IDS,
  SECTION_TYPE_IDS,
  type SectionTypeId,
} from './landing-page';

/**
 * Journey member-surface route inputs (Codex-2pryk · Round-D · Codex-776gg).
 *
 * The validated inputs for the content-api journey routes the Round-D seam
 * calls (SPEC §11 / §14):
 *   - `/api/access/courses/:courseId/can-enter`      → {@link canEnterCourseParamsSchema}
 *   - `/api/access/content/:contentId/can-view`      → {@link canViewParamsSchema}
 *   - `/api/access/content/can-view` (POST)          → {@link canViewEachBodySchema}
 *   - `/api/journeys/content/:contentId/courses`     → {@link contentCoursesParamsSchema}
 *   - `/api/journeys/courses/by-slug`                → {@link courseBySlugQuerySchema}
 *   - `/api/journeys/courses/:courseId/dashboard`    → {@link courseParamsSchema}
 *   - `/api/journeys/courses/:courseId/practices/:contentSlug`
 *                                                    → {@link inCoursePracticeParamsSchema}
 *   - `/api/journeys/practices/completions` (POST)   → {@link recordCompletionBodySchema}
 *
 * Params use explicit ids (`courseId` / `contentId`) rather than a bare `:id`
 * so the `procedure()` org resolver never mistakes them for an org id
 * (feedback_procedure_resolver_id_param). Slug bounds mirror the schema columns
 * (`courses.slug` varchar(160), `content.slug` varchar(500)).
 */

/** `contentId` path param (uuid): the practice whose tick is taken back. */
export const practiceCompletionParamsSchema = z.object({
  contentId: uuidSchema,
});

/** `courseId` path param (uuid) — course dashboard + can-enter routes. */
export const courseParamsSchema = z.object({
  courseId: uuidSchema,
});
export type CourseParams = z.infer<typeof courseParamsSchema>;

/** `courseId` path param for the can-enter entitlement gate. */
export const canEnterCourseParamsSchema = courseParamsSchema;
export type CanEnterCourseParams = z.infer<typeof canEnterCourseParamsSchema>;

/** `contentId` path param (uuid) — can-view entitlement check. */
export const canViewParamsSchema = z.object({
  contentId: uuidSchema,
});
export type CanViewParams = z.infer<typeof canViewParamsSchema>;

/** The most pieces one ask may name: a page of cards, and some to spare. */
export const CAN_VIEW_EACH_MAX = 24;

/** The pieces a page of cards asks about at once: which are open to them. */
export const canViewEachBodySchema = z.object({
  contentIds: z.array(uuidSchema).min(1).max(CAN_VIEW_EACH_MAX),
});
export type CanViewEachBody = z.infer<typeof canViewEachBodySchema>;

/**
 * `contentId` path param (uuid) — the PUBLIC "which published course(s) contain
 * this content" cross-link read (Codex-2pryk.3.10, standalone content viewer).
 */
export const contentCoursesParamsSchema = z.object({
  contentId: uuidSchema,
});
export type ContentCoursesParams = z.infer<typeof contentCoursesParamsSchema>;

/** `(organizationId, slug)` query — resolve a course summary by its slug. */
export const courseBySlugQuerySchema = z.object({
  organizationId: uuidSchema,
  slug: createSlugSchema(160),
});
export type CourseBySlugQuery = z.infer<typeof courseBySlugQuerySchema>;

/**
 * `organizationId` query — list an org's PUBLISHED courses for the /explore
 * discovery rail (`GET /api/journeys/courses`). Fully public; the org id is the
 * only scope. No pagination: an org's published-course count is small and the
 * rail renders them all.
 */
export const listPublishedCoursesQuerySchema = z.object({
  organizationId: uuidSchema,
});
export type ListPublishedCoursesQuery = z.infer<
  typeof listPublishedCoursesQuerySchema
>;

/**
 * `organizationId` query — list the caller's enrolled courses in ONE org for the
 * member library "Your journeys" shelf. The user is derived from the session,
 * NEVER a query param (IDOR); `organizationId` only narrows the scope.
 */
export const userEnrollmentsQuerySchema = z.object({
  organizationId: uuidSchema,
});
export type UserEnrollmentsQuery = z.infer<typeof userEnrollmentsQuerySchema>;

/** `(courseId, contentSlug)` path params — resolve one in-course practice. */
export const inCoursePracticeParamsSchema = z.object({
  courseId: uuidSchema,
  contentSlug: createSlugSchema(500),
});
export type InCoursePracticeParams = z.infer<
  typeof inCoursePracticeParamsSchema
>;

/**
 * Mark-complete body. `source` mirrors the `practice_completions.source` CHECK
 * (`'auto'` for a 100%-finish media signal, `'manual'` for an explicit
 * mark-complete / written practice).
 */
export const recordCompletionBodySchema = z.object({
  contentId: uuidSchema,
  source: z.enum(['auto', 'manual']),
  /**
   * The day it was first ticked, when a tick that was taken back is put back
   * (Undo). The service never takes one that is still to come.
   */
  completedAt: z.string().datetime().optional(),
});
export type RecordCompletionBody = z.infer<typeof recordCompletionBodySchema>;

/**
 * Public journey DISCOVERY list query (Codex-oi2w4) —
 * `GET /api/journeys/published`. Fully PUBLIC (`auth: 'optional'`): lists
 * PUBLISHED course-journeys for the org home "featured" rail + the Explore grid.
 * `organizationId` is resolved web-side from the request host and passed here
 * (same as the sales-page reads). `featured` (accepted only as the literal
 * `'true'`, so no boolean-coercion ambiguity) narrows to the creator-featured
 * rail; `limit` caps the page size (1–50). `q` (Codex-4mxee.3.5) finds
 * portals by their title, a stage's name or a published practice's title,
 * case-insensitively; a read carrying it skips the KV cache (an unbounded
 * value, as a content search is).
 */
export const listPublishedJourneysQuerySchema = z.object({
  organizationId: uuidSchema,
  featured: z.literal('true').optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  q: createSearchQuerySchema(),
});
export type ListPublishedJourneysQuery = z.infer<
  typeof listPublishedJourneysQuerySchema
>;

/**
 * Studio journey-insights query (Codex-2pryk · Round-D · Codex-776gg · WP-7) —
 * `GET /api/journeys/insights`. Owner/admin only via `requireOrgManagement`.
 *
 * `organizationId` is consumed ONLY by the `procedure()` org resolver; the route
 * re-derives the authoritative scope from `ctx.organizationId` (session
 * membership) and never trusts this value for authorization. `period` selects
 * the reporting window (defaults to 30 days).
 *
 * The journey key is the LANDING-PAGE id, not the course id (Codex-xo3bl). Every
 * studio journey surface addresses a journey by its landing-page id — that is
 * what `/studio/journeys/[id]/…` carries and what `listJourneys` returns — so
 * the route resolves `pageId → courses.id` via `resolveCourseIdForPage` before
 * the course-keyed aggregation runs, exactly as the curriculum routes do. This
 * field previously read `courseId`, and the client dutifully sent the page id
 * into a `courses.id` lookup: every insights request 404'd as
 * `NotFoundError('Course not found')`. Both are UUIDs, so no validation caught
 * it — the ONLY guard against re-confusing them is the parameter name.
 */
export const journeyInsightsQuerySchema = z.object({
  organizationId: uuidSchema,
  pageId: uuidSchema,
  period: z.enum(['7d', '30d', '90d', 'all']).default('30d'),
});
export type JourneyInsightsQuery = z.infer<typeof journeyInsightsQuerySchema>;

/**
 * Studio index BATCH-revenue query (Codex-9p47t) — `GET
 * /api/journeys/insights/org-revenue`. Owner/admin only via
 * `requireOrgManagement`. Returns authoritative gross revenue per journey keyed
 * by landing-page id (the figure `listJourneysForOrg` omits to avoid drift).
 * `organizationId` is consumed ONLY by the `procedure()` org resolver; the route
 * re-derives the authoritative scope from `ctx.organizationId`. No `courseId` —
 * this is org-wide. `period` defaults to 30 days (matching the badge label).
 */
export const orgJourneyRevenueQuerySchema = z.object({
  organizationId: uuidSchema,
  period: z.enum(['7d', '30d', '90d', 'all']).default('30d'),
});
export type OrgJourneyRevenueQuery = z.infer<
  typeof orgJourneyRevenueQuerySchema
>;

/**
 * ── CREATOR / STUDIO management inputs (Codex-isr02 · page-builder write path) ──
 *
 * All creator routes are `requireOrgManagement`; `organizationId` is consumed
 * ONLY by the `procedure()` org resolver (which validates the caller manages it),
 * and the handler forwards `ctx.organizationId` — never these client values — for
 * scoping. Included here purely so the resolver can pick the org off the query.
 */

/** Page status enum, mirrors the `landing_pages`/`courses` status CHECK. */
export const journeyPageStatusSchema = z.enum([
  'draft',
  'published',
  'archived',
]);

/** Org-only query — create (POST) + get-for-builder (GET) org resolution. */
export const journeyOrgQuerySchema = z.object({
  organizationId: uuidSchema,
});
export type JourneyOrgQuery = z.infer<typeof journeyOrgQuerySchema>;

/** The caller's portals in one space; `paths=true` asks for their paths too. */
export const enrolledJourneysQuerySchema = journeyOrgQuerySchema.extend({
  paths: z.literal('true').optional(),
});
export type EnrolledJourneysQuery = z.infer<typeof enrolledJourneysQuerySchema>;

/**
 * A cover's drawings, sent for one cover. How they were drawn, and the key of
 * the cover they were drawn from: drawings of a cover that has changed since
 * are refused. The key is only ever compared with the stored one.
 */
export const coverEngravingQuerySchema = journeyOrgQuerySchema.extend({
  inks: z.string().regex(COVER_ENGRAVING_INKS),
  coverKey: z.string().min(1).max(500),
});
export type CoverEngravingQuery = z.infer<typeof coverEngravingQuerySchema>;

/**
 * One of a portal's own pictures: the guide's photograph, or a stage's own,
 * which has to say which stage. The cover and the hero have routes of theirs.
 */
export const portalPictureQuerySchema = z.discriminatedUnion('for', [
  journeyOrgQuerySchema.extend({ for: z.literal('guide') }),
  journeyOrgQuerySchema.extend({
    for: z.literal('stage'),
    stageId: uuidSchema,
  }),
]);
export type PortalPictureQuery = z.infer<typeof portalPictureQuerySchema>;

/** Studio index list query — org + optional status filter. */
export const journeyStudioListQuerySchema = z.object({
  organizationId: uuidSchema,
  status: journeyPageStatusSchema.optional(),
});
export type JourneyStudioListQuery = z.infer<
  typeof journeyStudioListQuerySchema
>;

/** `:pageId` path param (uuid) — get-for-builder + save routes. Explicit id name
 * (not `:id`) so the org resolver never mistakes it for an org id
 * (feedback_procedure_resolver_id_param). */
export const journeyPageParamsSchema = z.object({
  pageId: uuidSchema,
});
export type JourneyPageParams = z.infer<typeof journeyPageParamsSchema>;

/** Create-journey body — title + page type. Org comes from the resolver. */
export const createJourneyBodySchema = z.object({
  title: z.string().trim().min(1).max(500),
  pageType: z.enum(['course', 'landing']),
});
export type CreateJourneyBody = z.infer<typeof createJourneyBodySchema>;

/**
 * One SECTION design axis (`scheme`/`spacing`): a CLOSED enum that DEGRADES
 * instead of rejecting.
 *
 * `.optional().catch(undefined)` is the whole point. A future client sending an
 * axis value this deployment does not know must not fail the entire page save —
 * losing every other edit on the page to one unrecognised enum member would be a
 * far worse outcome than dropping that one value. The unknown value is stripped to
 * `undefined`, `resolveDesign` then falls back to the axis default, and the
 * creator sees the section render normally rather than a 400 they cannot explain.
 *
 * The alternative — leaving the axes unvalidated — is what `z.custom` gave us: an
 * arbitrary string reaching `resolveDesign` and being emitted as a `data-jp-*`
 * attribute value that matches no CSS rule, so the section silently renders with
 * defaults and the creator sees a control that appears to do nothing.
 *
 * The PAGE's `style` (in {@link sectionDesignSchema} below) does NOT use this
 * helper — it is the one axis that REJECTS an unrecognised value instead of
 * degrading (owner decision 2026-09-28, Codex-61zsk.29). Degrading `style`
 * would silently turn the whole page's look into Bold, which is a far bigger,
 * more visible change than one section losing an axis — worse than a failed
 * save the creator can retry, because the editor keeps their edits and
 * reports the failure rather than changing what they see.
 */
const designAxis = <const T extends readonly [string, ...string[]]>(
  values: T
) => z.enum(values).optional().catch(undefined);

/**
 * A section's or page's v2 STYLE bag (`docs/design/landing-builder/
 * 01-contract.md` §2/§3 — BINDING) — the ONLY `design` shape a WRITE may
 * persist as of WP-9b. Mirrors `SectionDesign` in `@codex/shared-types`
 * (whose nine legacy fields now carry a `@deprecated` note). Unknown KEYS are
 * stripped by `z.object`'s default behaviour; unknown VALUES degrade via the
 * per-axis `.catch` for `scheme`/`spacing`, and REJECT for `style` (owner
 * decision 2026-09-28, Codex-61zsk.29 — see {@link designAxis} above).
 *
 * `scheme`/`spacing` are a SECTION's v2 style; `style`, `dials` and `facets`
 * are the PAGE's v2 look (this one object backs both `pageSectionSchema.design`
 * and `saveJourneyPageBodySchema.design`, exactly as it already backed both
 * roles for the nine legacy axes). A section never sets the page's keys and a
 * page never sets `scheme`/`spacing`; nothing reads the unused one for either
 * role, so the extra optional keys are harmless. The page's dials degrade
 * per dial (`landing-page.ts` `pageDialsSchema`, 03 X61), and its Type as
 * `pageFacetsSchema` says (03 X73).
 *
 * PRUNED (contract §3: "the server ... validates writes (v2 keys added by
 * WP1, legacy keys pruned by WP9)"): the nine legacy design axes
 * (`width`/`density`/`surface`/`edge`/`align`/`type`/`accent`/`motion`/`media`)
 * are gone from this schema. They are not REJECTED — a stale client sending
 * them still saves; the axis KEYS are silently stripped as unknown, exactly
 * like a key this schema never heard of always was. Reads are unaffected: an
 * existing row's legacy `design` bag is untouched by this schema (validation
 * only runs on the write path), and the web upgrades it to v2 on load
 * (`kit/model/upgrade.ts`) — so the row is pruned for real on its next save.
 * Structurally this is `landing-page.ts`'s `sectionStyleSchema` +
 * `pageDesignSchema` merged into one object; that file's doc comment called
 * itself "the standalone v2-only twin ... for any future v2-native write
 * path" — this schema is that path, now that it exists.
 */
export const sectionDesignSchema = z.object({
  scheme: designAxis(COLOUR_SCHEME_IDS),
  spacing: designAxis(SECTION_SPACING_IDS),
  // The PAGE's v2 Style REJECTS an unrecognised value instead of degrading —
  // the exception to `designAxis` above (owner decision 2026-09-28,
  // Codex-61zsk.29). Absent still passes (`.optional()`); only a
  // present-but-unknown value 400s.
  style: z
    .enum(PAGE_STYLE_IDS, {
      error: 'Unknown page Style. Refresh and choose a Style again.',
    })
    .optional(),
  dials: pageDialsSchema,
  facets: pageFacetsSchema,
});
export type SectionDesignBody = z.infer<typeof sectionDesignSchema>;

/**
 * The PAGE's design on a save: the shared bag above plus the page-only
 * `world` (Codex-4mxee.10.1), which REJECTS an unknown value
 * (`landing-page.ts` `pageWorldSchema`), `lettered` (Codex-4mxee.10.2),
 * which refuses anything but a boolean, and `page`, the sales page it draws,
 * which refuses an unknown one. Kept off {@link sectionDesignSchema} so a
 * section never carries any of them: they are stripped as unknown keys, like
 * any key that schema never heard of.
 */
export const journeyPageDesignSchema = sectionDesignSchema.extend({
  world: pageWorldSchema,
  lettered: pageLetteredSchema,
  page: pagePageSchema,
});
export type JourneyPageDesignBody = z.infer<typeof journeyPageDesignSchema>;

/**
 * A single page section — a REAL structural schema (contract amendment A5).
 *
 * This was `z.custom<PageSection>(v => typeof v === 'object' && v !== null)`: a
 * type assertion with a predicate, not a schema. It validated NOTHING structural,
 * so adding `design` to the TypeScript interface would have bought no validation
 * at all.
 *
 * TWO fields stay deliberately LOOSE, and tightening either would reject data
 * the platform already stores:
 *   - `variant` is an OPEN string. The renderer/resolver falls back to the
 *     type's default layout on an unrecognised one (that is what makes a
 *     future layout additive), and concretely: the seeded `studio-alpha` page
 *     stores `variant: "default"`, which is not a declared variant of any
 *     type. An enum here would 400 a real page on save.
 *   - `props` is a PASSTHROUGH record. Its per-type shape is owned by the renderer
 *     + editor, not by this contract, and `render/coerce.ts` already treats every
 *     field as untrusted at the read boundary.
 *
 * `type` is now the CLOSED v2 vocabulary instead (`SECTION_TYPE_IDS`,
 * `docs/design/landing-builder/01-contract.md` §2 — BINDING; WP-9b). It used
 * to be an open string for the same "renderer skips what it doesn't
 * recognise" reason `variant` still is — that stayed true for READS (an
 * existing legacy-typed row keeps rendering; the web upgrades it to v2 on
 * load, `kit/model/upgrade.ts`) but stopped being the right rule for WRITES:
 * v2 is now the only vocabulary this platform adds section types to, so a
 * save naming a type outside that closed set is a client bug — an old
 * builder build or a hand-crafted request — not a future template, and it
 * 400s rather than persisting a type the new kit will never render.
 *
 * `props` carries `.default({})` rather than being required: `.default()` only
 * widens the INPUT type while the output stays required, so the inferred body is
 * still assignable to the service input with no boundary cast — the same idiom
 * `updateJourneyOfferBodySchema` uses.
 *
 * That assignability is what replaces the old `z.custom<PageSection>` type
 * assertion, and it is CHECKED rather than asserted: the save route hands
 * `ctx.input.body` straight to `CourseJourneyService.saveJourneyPage`, whose input
 * declares `sections: PageSection[]`, so any drift between this schema and the
 * frozen contract fails `pnpm typecheck` at that call site.
 */
/** A guide's credentials: the builder's `instructor` field (`CREDENTIAL_MAX` in the web kit). */
const GUIDE_CREDENTIAL_MAX = 60;
const guideCredentialsSchema = z
  .array(
    z
      .unknown()
      .refine(
        (entry) =>
          typeof entry !== 'string' ||
          entry.trim().length <= GUIDE_CREDENTIAL_MAX,
        `A credential can be at most ${GUIDE_CREDENTIAL_MAX} characters`
      )
  )
  .max(6, 'At most six credentials')
  .optional();

export const pageSectionSchema = z
  .object({
    // Capped like every other string here; the builder mints uuids (36 chars).
    id: z.string().min(1).max(100),
    type: z.enum(SECTION_TYPE_IDS as [SectionTypeId, ...SectionTypeId[]]),
    enabled: z.boolean(),
    variant: z.string().max(60).optional(),
    name: z.string().max(200).optional(),
    design: sectionDesignSchema.optional(),
    // BOUNDED, not merely typed (Codex-us9ay residual 1). `props` is a passthrough
    // record by design — its per-type shape belongs to the renderer + editor, and
    // `render/coerce.ts` treats every field as untrusted at the read boundary — but
    // "no shape" was being read as "no size", so a management-role client could
    // write an arbitrarily large document into `landing_pages.sections`.
    //
    // A SERIALISED-BYTE cap rather than a key count: the cost is the jsonb we store
    // and re-serialise on every builder load, and a key count bounds neither one
    // long string nor a deep nested array. 16KB is ~70x the largest section this
    // platform has ever stored (measured: 228 bytes across all 28 stored sections),
    // so it cannot reject a real page while still refusing a pasted document.
    //
    // The `.default({})` stays OUTERMOST-in-effect: `.refine` appends a check rather
    // than wrapping, so the INPUT type is still widened (the key is optional for the
    // caller) while the OUTPUT stays required — which is what keeps the inferred body
    // assignable to the service's `sections: PageSection[]` with no boundary cast.
    props: z
      .record(z.string(), z.unknown())
      .default({})
      .refine(
        (props) => JSON.stringify(props).length <= 16_384,
        'Section props are too large (16KB limit)'
      ),
  })
  .superRefine((section, ctx) => {
    // A guide's credentials are short facts (Codex-4mxee.10.2; the owner's
    // answer 5 to prototype H's round P5): at most six, each at most 60
    // characters, as the builder's field and its reader allow. A portal's
    // page shows three at a glance.
    if (section.type === 'instructor') {
      const credentials = guideCredentialsSchema.safeParse(
        section.props.credentials
      );
      if (!credentials.success) {
        for (const issue of credentials.error.issues) {
          ctx.addIssue({
            code: 'custom',
            message: issue.message,
            path: [
              'props',
              'credentials',
              ...issue.path.map((p) => (typeof p === 'number' ? p : String(p))),
            ],
          });
        }
      }
      return;
    }
    // The one prop this schema DOES shape (03 X64): a Button's action decides
    // where a visitor is sent, so a link that is not https, or an action
    // outside the proven set, is refused here rather than trusted to the
    // renderer alone. The editor only ever writes a valid one.
    if (section.type !== 'button' || section.props.action === undefined) return;
    const action = buttonActionSchema.safeParse(section.props.action);
    if (action.success) return;
    for (const issue of action.error.issues) {
      ctx.addIssue({
        code: 'custom',
        message: issue.message,
        path: ['props', 'action', ...issue.path.map(String)],
      });
    }
  });

/**
 * Page-level SEO / share metadata (`PageBuilderState.seo`) — the SEO panel's
 * write, and what the public sell page's `<svelte:head>` reads for its meta
 * title + description.
 *
 * Bounds are the SEO-practical ones, not the column's: a title over ~60 chars and
 * a description over ~160 are already truncated by search engines, so 160/320
 * leaves generous room while still refusing a pasted essay. Both are
 * `.optional()` and neither carries `.min(1)` — CLEARING a field is expressed as
 * the EMPTY STRING, which must persist so the head's `||` fallbacks resume
 * deriving from the page title / course lede. Rejecting `''` would leave a
 * creator unable to undo their own override.
 *
 * `.trim()` (a transform that keeps the ZodString type) is safe here for the same
 * reason it is on `title` below; `.transform()`/`.default()` are not, per the note
 * on the body schema.
 *
 * `.strict()`, and it declares ALL THREE keys of `PageSeo` rather than only the
 * two the panel edits today. The bag ROUND-TRIPS — the builder loads it whole
 * from `getJourneyForBuilder` and sends it whole back — so a key this schema
 * dropped would be silently lost on the next save, and a key it rejected would
 * make an otherwise-valid page unsaveable. `shareImageId` therefore persists
 * already; what is missing is a CONTROL for it, and the panel says so.
 */
export const pageSeoSchema = z
  .object({
    title: z.string().trim().max(160).optional(),
    description: z.string().trim().max(320).optional(),
    shareImageId: uuidSchema.nullable().optional(),
  })
  .strict();
export type PageSeoBody = z.infer<typeof pageSeoSchema>;

/** One brand value: a CSS colour, a font family name, a small token value. */
const brandValueSchema = z.string().max(200);

/** A brand editor token-override map (`tokenOverrides` / `darkTokenOverrides`). */
const brandTokenMapSchema = z
  .record(z.string().regex(/^[a-z0-9-]{1,64}$/), brandValueSchema.nullable())
  .refine(
    (map) => Object.keys(map).length <= 100,
    'Too many token overrides (100 limit)'
  );

/**
 * A page's brand overrides (`BrandTokenOverrides`) — BOUNDED. This was
 * `z.custom()`, which checks nothing: any JSON of any size persisted, and was
 * re-served in every public page payload (Codex-61zsk review).
 *
 * Sizes and shapes only, never a colour or font grammar. The values are CSS
 * values the brand controls write (hex colours, family names, small numbers),
 * and the bag round-trips — the builder loads it whole and sends it whole back
 * — so a grammar stricter than what rendering accepts would make an
 * otherwise-valid page unsaveable. What stops a value breaking out of its CSS
 * declaration is the renderer's own check at the sink
 * (`apps/web/src/lib/page-builder/render/brand-overrides.ts`), which also
 * covers rows stored before this schema existed.
 *
 * Unknown keys are STRIPPED, not rejected, unlike {@link pageSeoSchema}: every
 * key the renderer reads is declared here, so a stripped key is one nothing
 * could show, and rejecting it would lock a creator out of a page they can see.
 */
export const brandTokenOverridesSchema = z.object({
  primaryColor: brandValueSchema.optional(),
  secondaryColor: brandValueSchema.nullable().optional(),
  accentColor: brandValueSchema.nullable().optional(),
  backgroundColor: brandValueSchema.nullable().optional(),
  fontBody: brandValueSchema.nullable().optional(),
  fontHeading: brandValueSchema.nullable().optional(),
  radius: z.number().min(0).max(10).optional(),
  density: z.number().min(0).max(10).optional(),
  logoUrl: z.string().max(2048).nullable().optional(),
  tokenOverrides: brandTokenMapSchema.optional(),
  darkOverrides: z
    .object({
      primaryColor: brandValueSchema.optional(),
      secondaryColor: brandValueSchema.nullable().optional(),
      accentColor: brandValueSchema.nullable().optional(),
      backgroundColor: brandValueSchema.nullable().optional(),
    })
    .nullable()
    .optional(),
  darkTokenOverrides: brandTokenMapSchema.nullable().optional(),
});

/**
 * Save-journey-page body — the editable page record (frozen `JourneyPageRecord`
 * minus the server-owned `organizationId`/`publishedAt`, which the service
 * derives). `sections` is validated structurally by {@link pageSectionSchema},
 * `brandOverrides` by {@link brandTokenOverridesSchema}; both infer types
 * assignable to the service input with no boundary cast.
 *
 * `.strict()` because this endpoint does NOT own the whole builder draft. The
 * pricing panel's `offer` belongs to `updateJourneyOfferBodySchema` — under Zod's
 * default strip it was accepted, discarded, and reported as "Page saved". A key
 * this endpoint cannot honour must 400.
 *
 * `seo` IS now declared (Codex-2j8nq): migration 0090 added the
 * `landing_pages.seo` jsonb column and `saveJourneyPage` writes it, so this is a
 * key the endpoint can honour. It was deliberately absent before — under
 * `.strict()` a declared-but-unpersistable field is WORSE than a rejected one,
 * because the save accepts it, discards it and reports success. That is why the
 * SEO panel's two meta fields shipped DISABLED rather than as live inputs.
 * `.optional()`, and the service treats absent as LEAVE ALONE (never as clear) —
 * see {@link pageSeoSchema} on how clearing is expressed.
 *
 * `design` (the PAGE-level look) IS now declared — F-B2 added the
 * `landing_pages.design` column, the service write and the `SavePagePayload`
 * field, so the key this endpoint accepts is a key it can honour. It stayed out of
 * F-A deliberately: under `.strict()` a declared-but-unpersistable field is worse
 * than a rejected one, because the save would accept it, discard it, and report
 * "Page saved".
 *
 * It is `.optional()` and the service treats absent as LEAVE ALONE, never as
 * clear — a client that predates the axes must not wipe a page's stored look.
 */
export const saveJourneyPageBodySchema = z
  .object({
    id: uuidSchema,
    pageType: z.string().min(1).max(30),
    // A plain (transform-free) required slug validator — NOT `createSlugSchema`,
    // whose `.transform().pipe()` makes SvelteKit's `command()` infer the field as
    // OPTIONAL, breaking assignability to the (required-slug) service input. Same
    // format rule, validated not rewritten (the builder sends an already-slugified
    // value); a malformed slug is rejected rather than silently coerced.
    slug: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Slug must be lowercase letters, numbers and hyphens (no leading/trailing hyphen)'
      ),
    title: z.string().trim().min(1).max(500),
    status: journeyPageStatusSchema,
    subjectType: z.string().max(30).nullable(),
    subjectId: uuidSchema.nullable(),
    brandOverrides: brandTokenOverridesSchema.nullable(),
    // CAPPED (Codex-us9ay residual 1). An unbounded array on a jsonb column is an
    // unbounded write; the idiom is already in this file at
    // `saveCurriculumStageSchema` (`.max(100)`). 60 is ~5x the eleven-entry
    // catalogue, so a real page — the largest stored today has FOUR sections —
    // cannot hit it, while 500 duplicated sections now 400 instead of persisting.
    sections: z.array(pageSectionSchema).max(60),
    design: journeyPageDesignSchema.optional(),
    seo: pageSeoSchema.optional(),
    // The revision the copy was made from (Codex-61zsk.18): honoured, the
    // save is refused (412) once the stored page has moved on. Optional: a
    // caller that writes what it just read sends none and is not checked.
    revision: z
      .string()
      .regex(/^[0-9a-f]{32}$/)
      .optional(),
  })
  .strict();
export type SaveJourneyPageBody = z.infer<typeof saveJourneyPageBodySchema>;

/**
 * Journey OFFER body — the page's ways-in + their prices (`PATCH
 * /api/journeys/studio/journeys/:pageId/offer`). Prices are pence, GBP
 * (`priceCentsSchema`); `null` means "no price set".
 *
 * Deliberately `.strict()`: pricing is a commerce mutation, so an unrecognised
 * key is a client bug that must 400 rather than be silently dropped (the failure
 * mode that made the pricing panel swallow input while reporting success).
 *
 * The toggles carry `.default(false)` so the persisted bag is always TOTAL —
 * every path is explicitly on or off, never absent-and-therefore-ambiguous.
 * `.default()` only widens the INPUT type (the field becomes optional for the
 * caller) while the output stays required, so the inferred body is still
 * assignable to the service input with no boundary cast.
 *
 * The cross-field rule — an ENABLED path needs a price — lives in
 * `CourseJourneyService.updateJourneyOffer` as a typed `ValidationError`, not
 * here: it is a business invariant (an enabled-but-priceless path silently
 * collapses the checkout to "not open for enrolment"), and keeping it out of Zod
 * avoids wrapping the object in a `ZodEffects` that `command()` mis-infers.
 */
export const updateJourneyOfferBodySchema = z
  .object({
    tiersEnabled: z.boolean().default(false),
    subscriptionEnabled: z.boolean().default(false),
    subscriptionPriceCents: priceCentsSchema,
    oneOffEnabled: z.boolean().default(false),
    oneOffPriceCents: priceCentsSchema,
  })
  .strict();
export type UpdateJourneyOfferBody = z.infer<
  typeof updateJourneyOfferBodySchema
>;

/**
 * Journey SELL-MEDIA body — the four `media_items` refs the sales page's
 * `introVideo` / `reel` / `guide` sections resolve their primary content from
 * (`PATCH /api/journeys/studio/journeys/:pageId/media`; Codex-eqh0z).
 *
 * A TOTAL write, mirroring {@link updateJourneyOfferBodySchema}: every slot
 * carries `.nullable().default(null)`, so an omitted slot CLEARS rather than
 * being ambiguously absent, and the persisted row always says exactly which
 * slots are filled. This is what makes "clear a video" expressible at all — a
 * PATCH-merge shape could only ever set, never unset.
 *
 * `.strict()` for the same reason the offer body is: a key this endpoint cannot
 * honour is a client bug that must 400, not be silently dropped (the failure
 * mode that had the builder's `media` control writing a decorative string).
 *
 * The cover is deliberately NOT here — it is a still image, uploaded as
 * multipart to `POST …/cover`, not a `media_items` id.
 *
 * NOTE for callers: SvelteKit's `command()` infers a `.nullable()` field as
 * OPTIONAL, so the remote wrapper must re-supply `?? null` per slot (the same
 * quirk `updateJourneyOffer`'s remote documents).
 */
export const updateJourneySellMediaBodySchema = z
  .object({
    introVideoMediaId: uuidSchema.nullable().default(null),
    previewVideoMediaId: uuidSchema.nullable().default(null),
    guideVideoMediaId: uuidSchema.nullable().default(null),
    guidePortraitMediaId: uuidSchema.nullable().default(null),
    // A27 (Codex-wqxv4): the hero still and the guide's signature. Same
    // total-write, `.nullable().default(null)` treatment as the four above, so an
    // omitted slot CLEARS. Both are `media_items` refs. The hero's still is the
    // picked item's thumbnail; the signature's is never read, as that slot is
    // retired (Codex-61zsk.47), but it is still sent back, so it is kept.
    heroMediaId: uuidSchema.nullable().default(null),
    signatureMediaId: uuidSchema.nullable().default(null),
  })
  .strict();
export type UpdateJourneySellMediaBody = z.infer<
  typeof updateJourneySellMediaBodySchema
>;

/**
 * Journey FEATURED flag body — "feature this portal on the org homepage"
 * (`PATCH /api/journeys/studio/journeys/:pageId/featured`).
 *
 * `landing_pages.featured` has been readable since `listPublishedJourneys` shipped
 * (it filters on the column for the home rail and orders featured-first), but
 * nothing ever WROTE it — the flag was reachable only by raw SQL or a seed, so the
 * home rail could never be curated from the studio. This body is that write.
 *
 * A SEPARATE body from {@link saveJourneyPageBodySchema} deliberately, for the
 * reason that schema's own doc-comment records: it is `.strict()` and shared with
 * the builder's autosave, so adding `featured` there would either 400 every
 * existing save (which omits the key) or, under a non-strict widening, accept and
 * silently discard it while reporting "Page saved" — the exact silent-drop bug
 * `offer` and `seo` already caused. A distinct route gets a distinct body.
 *
 * `.strict()` for the same reason the offer/sell-media bodies are: an unrecognised
 * key is a client bug that must 400 rather than be dropped. No `.default()` —
 * featuring is an explicit two-state intent, so an absent `featured` is a
 * malformed request, not "false".
 */
export const setJourneyFeaturedBodySchema = z
  .object({
    featured: z.boolean(),
  })
  .strict();
export type SetJourneyFeaturedBody = z.infer<
  typeof setJourneyFeaturedBodySchema
>;

/**
 * ── STUDIO curriculum-editor inputs (Codex-03cwh · admin two-pane editor) ──
 *
 * The two-pane curriculum editor is owner/admin (`requireOrgManagement`). The
 * route addresses a journey by its landing-page `:pageId` (path param) and
 * takes `organizationId` in the query — consumed ONLY by the `procedure()` org
 * resolver; the handler forwards `ctx.organizationId` and resolves the subject
 * course from the page. A practice is a JOIN to a `content` row (never free
 * text), so its only editable field here is which content it points at.
 */

/** One practice in the save body — a reference to an existing content row. */
export const saveCurriculumPracticeSchema = z.object({
  contentId: uuidSchema,
});

/**
 * One stage in the save body. `id` is the persisted stage id for an existing
 * stage, or `null` for a stage the editor just added (the server assigns its
 * id). Bounds mirror the `course_stages` columns (`name` varchar(255); `gloss`
 * is `text`, capped defensively). A `contentId` may not repeat WITHIN a stage
 * (the `stage_practices` PK is `(stageId, contentId)`).
 */
export const saveCurriculumStageSchema = z.object({
  id: uuidSchema.nullable(),
  name: z.string().trim().min(1).max(255),
  gloss: z.string().trim().max(2000).nullable(),
  // A stage's own words and picture (portal round P4, Codex-4mxee.3.4). Left
  // out = keep what the stage has, so an editor that does not send them yet
  // never clears them; `null` clears. `about` is "a little more" than the
  // gloss: 320 characters (the round's limit). `mediaId` must be a media item
  // of this org's members (the service checks it, as the course's media).
  about: z.string().trim().max(STAGE_ABOUT_MAX_LENGTH).nullable().optional(),
  mediaId: uuidSchema.nullable().optional(),
  practices: z
    .array(saveCurriculumPracticeSchema)
    .max(200)
    .refine((ps) => new Set(ps.map((p) => p.contentId)).size === ps.length, {
      message: 'A practice can only appear once per stage',
    }),
});

/** Bulk-save body — the whole desired curriculum, reconciled server-side. */
export const saveCurriculumBodySchema = z.object({
  stages: z.array(saveCurriculumStageSchema).max(100),
});
export type SaveCurriculumBody = z.infer<typeof saveCurriculumBodySchema>;
