/**
 * Journeys / Landing-Page-Builder shared contracts (Codex-2pryk.2.1 · WP-0).
 *
 * The CONTRACT BARRIER for the Landing-Page-Builder & Guided-Journeys build.
 * Everything downstream composes on the shapes frozen here:
 *   - WP-1 SCHEMA         — `landing_pages.sections` / `.brandOverrides` jsonb
 *                           `$type<>()`, the §6.1 content access policy columns,
 *                           and the `entitlements` grant row.
 *   - WP-2 RESOLVER       — implements {@link EntitlementResolver} in @codex/access.
 *   - WP-3/4/5/7 SURFACES — the FE renderer, dashboard, studio builder + reporting
 *                           mock against these + the FE aggregation in
 *                           `apps/web/src/lib/page-builder`.
 *
 * Placement: this is a CROSS-WORKER contract module. It lives in
 * `@codex/shared-types` (zero runtime deps) rather than `$lib/page-builder`
 * because BE packages — the Drizzle schema (`@codex/database`) and the resolver
 * (`@codex/access`) — cannot import an apps/web `$lib` module. `$lib/page-builder`
 * re-exports everything here so the FE still imports one inert surface (the same
 * shape as `$lib/utils/subdomain` re-exporting `@codex/urls`).
 *
 * TYPES ONLY — no runtime, no DB, no resolver implementation. Grounded in
 * `docs/design/course-journeys/SPEC.md` §4/§6 + `HARDENING.md` §G, verified against
 * the live brand-editor precedents this build clones.
 */

import type { VisitorPortal } from './portals';
import type { ContentBodySource } from './worker-types';

// ─────────────────────────────────────────────────────────────────────────────
// Page model (D1 — SPEC §4 + §4.1)
// ─────────────────────────────────────────────────────────────────────────────

/** Lifecycle status shared by `landing_pages` and `courses` (SPEC §4 / §5). */
export type PageStatus = 'draft' | 'published' | 'archived';

/**
 * Section types shipped by the course-page template (SPEC §4.1 — the prototype's
 * section set). The renderer maps a KNOWN type → Svelte component and SKIPS
 * unknown types (forward-compatible), so the stored {@link PageSection.type} is a
 * widenable `string`, not this union — this catalogue constrains only what the
 * BUILDER may add and what the default template ships. A future page type
 * (retreat, …) registers its own section-type set.
 */
export type CourseSectionType =
  | 'hero'
  | 'introVideo'
  | 'ache'
  | 'turn'
  | 'reel'
  | 'map'
  | 'feel'
  | 'proof'
  | 'guide'
  | 'faq'
  | 'invite';

/**
 * Per-section config bag — section-type-specific copy/props (headline, mediaId,
 * testimonial ids, …). The exact PER-TYPE prop schema is owned by the WP-3
 * renderer + WP-5 editor; the frozen contract fixes only the envelope.
 */
export type SectionProps = Record<string, unknown>;

/**
 * The DESIGN-LANGUAGE axes a section renders through
 * (`docs/design/journey-sections/02-axis-contract.md`; research §2.2 + §2.6).
 *
 * Nine ORTHOGONAL axes, each a closed enum, each independent of the section's
 * `variant`. A variant is a COMPOSITION (which boxes exist, in what arrangement);
 * an axis is a LANGUAGE knob (how wide, how dense, how loud) that applies to
 * every composition of every type. Splitting them is what stops the variant
 * namespace exploding — `hero.centered` vs `hero.left` differ only in `align`,
 * so promoting the axis DELETES the variant pair.
 *
 * DELIBERATELY ABSENT: colour, typeface, radius and global density. Those are the
 * BRAND layer ({@link BrandTokenOverrides} + `journey-palette.css`) — already
 * creator-editable and already auto-contrasted. An axis that re-states the brand
 * layer is a second source of truth for one thing (research §2.7).
 *
 * Every field is optional and every unknown value is IGNORED — forward-compatible
 * exactly as {@link PageSection.variant} already is. A value this build does not
 * know resolves to the axis DEFAULT rather than reaching the DOM, so the renderer
 * never emits an attribute that matches no CSS rule.
 *
 * SUPERSEDED (`docs/design/landing-builder/01-contract.md` §2/§3 — BINDING,
 * WP-9b): these nine axes are the LEGACY vocabulary the page-kit Style system
 * (below) replaces for all new work. `@codex/validation`'s `sectionDesignSchema`
 * no longer accepts them on a WRITE — they are kept here, still typed and still
 * optional, only because an existing row's `design` bag may still carry them
 * until its next save; the web upgrades such a row to v2 on load
 * (`kit/model/upgrade.ts`). Each is marked `@deprecated` below.
 */
export interface SectionDesign {
  /**
   * Content measure: `narrow` 46ch · `text` 64ch · `wide` 78ch · `full` bleed.
   * @deprecated legacy axis — read-only, upgraded on load
   */
  width?: 'narrow' | 'text' | 'wide' | 'full';
  /**
   * Vertical-rhythm multiplier, applied ON TOP of the org's brand density.
   * @deprecated legacy axis — read-only, upgraded on load
   */
  density?: 'compact' | 'regular' | 'airy' | 'vast';
  /**
   * Section backdrop: none / tinted / panelled / inverted / media-backed.
   * @deprecated legacy axis — read-only, upgraded on load
   */
  surface?: 'bare' | 'tint' | 'panel' | 'invert' | 'media';
  /**
   * Border weight FUSED with elevation — they co-vary, so one axis owns both.
   * @deprecated legacy axis — read-only, upgraded on load
   */
  edge?: 'none' | 'hairline' | 'soft' | 'heavy' | 'offset';
  /**
   * Text/box alignment, and it deletes ~8 alignment-only variants. `end` is
   * contract B4's first ASYMMETRIC value: the column moves to the inline end
   * while the text stays left-aligned, because a right-ragged body column is a
   * readability regression. WIDENING ONLY — every persisted `start`/`center`
   * stays valid.
   * @deprecated legacy axis — read-only, upgraded on load
   */
  align?: 'start' | 'center' | 'end';
  /**
   * Type-scale character, from utilitarian to display-led.
   * @deprecated legacy axis — read-only, upgraded on load
   */
  type?: 'restrained' | 'balanced' | 'expressive' | 'monumental';
  /**
   * How the ember accent is spent. `none` still leaves a price-bearing CTA filled.
   * @deprecated legacy axis — read-only, upgraded on load
   */
  accent?: 'text' | 'fill' | 'edge' | 'glow' | 'none';
  /**
   * Reveal choreography. `none` is an authored value, not just reduced-motion.
   * @deprecated legacy axis — read-only, upgraded on load
   */
  motion?: 'none' | 'fade' | 'rise' | 'stagger' | 'drift';
  /**
   * How media sits in the section. Inert on the types that carry no media.
   * @deprecated legacy axis — read-only, upgraded on load
   */
  media?: 'bleed' | 'frame' | 'mask' | 'inset' | 'none';

  // ── Page-kit v2 (docs/design/landing-builder/01-contract.md §2/§3 — BINDING,
  // supersedes the nine axes above for new work). `scheme?`/`spacing?` are a
  // SECTION's v2 style; `style?` is the PAGE's v2 look. Both land on this one
  // interface because `PageBuilderState.design` already reuses `SectionDesign`
  // for the page-level bag exactly as `pageSectionSchema.design` reuses
  // `sectionDesignSchema` for both roles — a section never sets `style` and a
  // page never sets `scheme`/`spacing`. The string unions are duplicated from
  // `kit/model/ids.ts` rather than imported: that file is a `$lib` module a
  // BE-safe foundation package cannot depend on, and the nine legacy axes
  // above are already duplicated the same way against `SECTION_DESIGN_VALUES`
  // in `section-catalog.ts`. Legacy axis fields are unchanged and still valid.
  /** A section's v2 colour scheme. Mirrors `ColourSchemeId` in `kit/model/ids.ts`. */
  scheme?: 'base' | 'soft' | 'contrast' | 'brand' | 'accent' | 'atmosphere';
  /** A section's v2 vertical rhythm. Mirrors `SectionSpacingId` in `kit/model/ids.ts`. */
  spacing?: 'compact' | 'regular' | 'spacious';
  /** A page's v2 Style. Mirrors `PageStyleId` in `kit/model/ids.ts`. Page-only. */
  style?:
    | 'bold'
    | 'clean'
    | 'soft'
    | 'cinematic'
    | 'path'
    | 'poster'
    | 'studio'
    | 'quiet';
  /** A page's dials; an unset dial is the Style's. Mirrors `PageDials` in `kit/model/ids.ts`. Page-only. */
  dials?: {
    colour?: 'muted' | 'vivid';
    corners?: 'brand' | 'rounder';
    spacing?: 'compact' | 'spacious';
    drama?: 'calmer' | 'louder';
    motion?: 'still' | 'gentle';
  };
  /** Another Style's Type on the page; unset is the Style's own. Mirrors `PageFacets` in `kit/model/ids.ts`. Page-only. */
  facets?: {
    type?: 'bold' | 'poster' | 'soft' | 'quiet';
  };
  /**
   * The world a portal stands on (Codex-4mxee.10.1); unset is Mist. Page-only:
   * a save strips it from a section (`journeyPageDesignSchema`).
   */
  world?: PortalWorldId;
  /**
   * Whether the portal's cover carries its own lettering (Codex-4mxee.10.2;
   * prototype H `lettered`); unset is false. Page-only, as `world` is: a save
   * strips it from a section (`journeyPageDesignSchema`).
   */
  lettered?: boolean;
  /**
   * Which sales page the portal draws; unset is 'gathering'. Page-only, as
   * `world` is: a save strips it from a section (`journeyPageDesignSchema`).
   */
  page?: PortalPageId;
}

/**
 * A portal's cover drawn as an engraving, for a paper ground and a dark one:
 * two public addresses, each 960 by 640 with a clear ground. Both, or null
 * when the cover has not been drawn, and then the photograph is shown. A new
 * cover starts with none. `inks` says how they were drawn, for the studio.
 */
export interface CoverEngraving {
  paper: string;
  dark: string;
  inks: string;
}

/** A portal's sales page. Mirrors `PORTAL_PAGE_IDS` in `@codex/validation`. */
export type PortalPageId =
  | 'through'
  | 'gathering'
  | 'light'
  | 'touch'
  | 'around'
  | 'between'
  | 'unfold'
  | 'letters';

/** A portal's world. Mirrors `PORTAL_WORLD_IDS` in `@codex/validation` and `kit/model/ids.ts`. */
export type PortalWorldId = 'mist' | 'depths' | 'water' | 'night';

/**
 * A FULLY RESOLVED {@link SectionDesign} — every LEGACY axis populated,
 * because the renderer emits one `data-jp-<axis>` attribute per axis and an
 * absent value would emit an EMPTY attribute that matches no CSS rule.
 *
 * Produced by `resolveDesign(section, page)` in
 * `apps/web/src/lib/page-builder/section-catalog.ts`, which resolves per axis
 * (section override → page default → axis default) and drops unknown values.
 * This is the shape a section component receives as its `design` prop.
 *
 * `Omit`s the three page-kit v2 keys (`scheme`/`spacing`/`style`) —
 * DELIBERATELY, not an oversight. `Required<SectionDesign>` would otherwise
 * demand all three on every literal typed as `ResolvedSectionDesign`
 * (`design-vocabulary.ts`'s eight presets, `section-catalog.ts`'s own
 * `SECTION_DESIGN_DEFAULTS`, and every `*Section.svelte.test.ts` fixture —
 * none of which is page-kit code and none of which this contract's WP may
 * touch). `resolveDesign()` has no v2 concept at all; the v2 resolution
 * (`scheme`/`spacing`/`style`) is `kit/model/resolve.ts`'s (WP2) entirely
 * separate function, over the entirely separate `SectionStyle`/`PageDesign`
 * types in `kit/model/types.ts`.
 */
export type ResolvedSectionDesign = Required<
  Omit<SectionDesign, 'scheme' | 'spacing' | 'style'>
>;

/**
 * One composable section INSTANCE (SPEC §4.1). Order is array position;
 * on/off is {@link PageSection.enabled}; copy/config is {@link PageSection.props}.
 * `type` is a widenable `string` (not {@link CourseSectionType}) so the renderer
 * can skip an unknown section type without a decode error (forward-compatible).
 */
export interface PageSection {
  readonly id: string;
  type: string;
  enabled: boolean;
  /**
   * Which composition of {@link PageSection.type} the renderer draws (SPEC §4.1 —
   * "options per component"). OPTIONAL + widenable `string`: the renderer/catalog
   * supplies a per-type default when unset, and an unknown variant falls back to
   * the type's default composition (forward-compatible, like {@link PageSection.type}).
   */
  variant?: string;
  /**
   * Optional builder display label for the outline row + inspector title (e.g.
   * "Hero", "Hero copy" for a duplicate). Unset → the type's catalogue label.
   * Purely editorial; the public renderer ignores it.
   */
  name?: string;
  /**
   * PER-SECTION design-axis overrides (`02-axis-contract.md`). Each axis set here
   * wins over the page-level look; each axis left unset inherits it, and then the
   * axis default. Per-axis (not all-or-nothing) inheritance is the point: a real
   * page genuinely wants a `vast` hero above a `compact` FAQ.
   */
  design?: SectionDesign;
  props: SectionProps;
}

/**
 * Per-page brand overrides (D6 — "inherit by default, override per-page").
 * Structurally MIRRORS the brand-editor's editable state
 * (`apps/web/src/lib/brand-editor/types.ts` `BrandEditorState`) so the page
 * builder reuses the same colour/token controls; every field is optional — an
 * unset field inherits the org brand.
 *
 * Kept a STANDALONE structural type (deliberately NOT `Partial<BrandEditorState>`)
 * so this cross-worker contract carries no apps/web `$lib` dependency. It is an
 * EXACT structural mirror of the brand editor's editable state, every field made
 * optional (D6). The mirror is enforced at COMPILE TIME, not by convention: see
 * the drift guard in `apps/web/src/lib/page-builder/brand-overrides-guard.ts`,
 * which fails `pnpm typecheck` if this type and `BrandEditorState` diverge on any
 * shared key. **A future edit to either type must keep them structurally equal.**
 * Backs `landing_pages.brandOverrides` jsonb `$type<BrandTokenOverrides>()`.
 */
export interface BrandTokenOverrides {
  primaryColor?: string;
  secondaryColor?: string | null;
  accentColor?: string | null;
  backgroundColor?: string | null;
  fontBody?: string | null;
  fontHeading?: string | null;
  radius?: number;
  density?: number;
  logoUrl?: string | null;
  /** Per-token fine-tune overrides. null value = auto-derive from primary. */
  tokenOverrides?: Record<string, string | null>;
  /**
   * Dark-theme colour overrides. null = auto-derive from light values.
   * Structural mirror of the brand editor's `Partial<ThemeColors> | null`.
   */
  darkOverrides?: {
    primaryColor?: string;
    secondaryColor?: string | null;
    accentColor?: string | null;
    backgroundColor?: string | null;
  } | null;
  /** Dark-theme fine-tune overrides (parallel to tokenOverrides). */
  darkTokenOverrides?: Record<string, string | null> | null;
}

/**
 * The page-builder DOCUMENT MODEL — the editable draft a builder session mutates
 * and the {@link PagePreviewMessage} preview payload streams to the framed page
 * (SPEC §4 / §9). Analogue of the brand editor's `BrandEditorState`: it holds the
 * EDITABLE page fields only — the persisted row's `id` / `organizationId` /
 * `creatorId` / timestamps live on the row, not the draft. The builder store
 * (WP-5) wraps this in a `saved` / `pending` runes spine cloned from
 * `brand-editor-store.svelte.ts`.
 */
export interface PageBuilderState {
  /** 'course' now; 'retreat' etc. later (D1). */
  pageType: string;
  slug: string;
  title: string;
  status: PageStatus;
  /** 'course' → the domain object this page presents (polymorphic; §4). */
  subjectType: string | null;
  /** → `courses.id` (validated in the service layer; §4). */
  subjectId: string | null;
  brandOverrides: BrandTokenOverrides | null;
  /**
   * Page-level SEO / share metadata (optional; unset → derive from `title` and
   * the course lede). The builder's SEO panel writes it, `saveJourneyPage`
   * persists it, and the public sales page reads it in `<svelte:head>` from the
   * AWAITED envelope — never from a streamed promise, because the head is
   * flushed long before one settles. Backs the `landing_pages.seo` jsonb column
   * added in migration 0090 (Codex-2j8nq).
   *
   * ABSENT means "the client said nothing about SEO" and the service leaves the
   * stored bag alone; an EMPTY STRING is how a creator clears an override.
   */
  seo?: PageSeo;
  /**
   * The page's offer summary — which ways-in are presented (optional). Additive
   * WP-5 editor field for the Pricing builder mode. The AUTHORITATIVE access rule
   * still lives on the course/content policy (SPEC §6.1); this is the page's
   * presentation of it. Backs `landing_pages.offer` jsonb.
   */
  offer?: PageOffer;
  /**
   * The page's LOOK — the design-axis defaults every section inherits
   * (`02-axis-contract.md`). A section's own {@link PageSection.design} overrides
   * this PER AXIS; anything neither sets falls to the axis default.
   *
   * PLACEMENT (deviation from research §2.6, deliberate): the research puts this
   * on `JourneyCoursePage`. That type is the public READ ENVELOPE
   * (`{ page, course, stages, testimonials }`) — it is assembled per request and
   * persists nothing, so a `design` there could never be saved or loaded. The
   * page-level look is stored state, so it belongs on the page draft, exactly
   * beside `seo` and `offer`, and reaches the renderer as `coursePage.page.design`.
   * Backs the `landing_pages.design` jsonb column added in F-B.
   */
  design?: SectionDesign;
  /** Ordered, typed, toggleable (§4.1). */
  sections: PageSection[];
}

/** Page-level SEO / social-share metadata (D1 · WP-5 editor-additive). */
export interface PageSeo {
  /** Meta title; unset → the page `title`. */
  title?: string;
  description?: string;
  /** → a media item id for the 1200×630 share image. */
  shareImageId?: string | null;
}

/**
 * The page's presentation of the journey's ways-in (D1 · WP-5 editor-additive).
 * NOT the source of truth for access — that is the per-content
 * {@link ContentAccessPolicy} + tiers (SPEC §6.1); this only drives what the
 * sales page shows. Prices are pence, GBP.
 */
export interface PageOffer {
  tiersEnabled?: boolean;
  subscriptionEnabled?: boolean;
  subscriptionPriceCents?: number | null;
  oneOffEnabled?: boolean;
  oneOffPriceCents?: number | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Access & entitlements (D2 — SPEC §6, the greenfield core)
// ─────────────────────────────────────────────────────────────────────────────

/** What an entitlement grants a right OVER (SPEC §6.2). Extensible: 'page' | 'bundle'. */
export type ResourceType = 'content' | 'course';

/**
 * The source of a STORED entitlement grant row (SPEC §6.2). These are the only
 * values ever inserted; use this union for the DB write-path CHECK.
 */
export type StoredEntitlementSource =
  | 'content_purchase'
  | 'course_purchase'
  | 'course_subscription'
  | 'grant';

/**
 * Every source the RESOLVER may report, including the derived one.
 *
 * `tier_subscription` is RESOLVER-OUTPUT-ONLY (SPEC §6.2 [H]): tier access is
 * DERIVED live from the user's active `subscriptions` row + the tier→resource
 * mappings, never materialised as a row — so tier changes take effect instantly
 * and can't strand a stale grant. Keep `tier_subscription` OUT of any DB
 * write-path CHECK; it appears only in resolver output. Persisted rows are typed
 * {@link StoredEntitlementSource}.
 */
export type EntitlementSource = StoredEntitlementSource | 'tier_subscription';

/**
 * Per-content access POLICY (SPEC §6.1) — separable, non-exclusive flags that
 * REPLACE the single `content.accessType` enum. Stored on `content` (WP-1),
 * read by the resolver (WP-2).
 *
 * `courseOnly=true` suppresses EVERY standalone path regardless of the other
 * flags — the content is reachable ONLY via a course entitlement.
 * `isPurchasable` and `isTierGated` may combine (a paid film that is also in
 * tiers). `isTierGated` excludes `isFree`, `isFollowerGated`, `isTeamOnly` and
 * `courseOnly` (Codex-2hxff.91, invariants I2 and I4).
 *
 * The legacy `accessType` CHECK maps (HARDENING §H2): `free`→`isFree`,
 * `paid`→`isPurchasable`, `subscribers`→`isTierGated`,
 * `followers`→`isFollowerGated`, `team`→`isTeamOnly`.
 */
export interface ContentAccessPolicy {
  isFree: boolean;
  /** Paired with {@link ContentAccessPolicy.priceCents} for a one-off content purchase. */
  isPurchasable: boolean;
  priceCents: number | null;
  /**
   * The subscribers-only switch (Codex-2hxff.91): the tier arm applies. It is
   * the GATE; {@link ContentAccessPolicy.includedInTierIds} only says WHICH
   * tiers open it. Gated with no tier ticked is CLOSED (buyers, granted users,
   * course owners and the team only), never free.
   */
  isTierGated: boolean;
  /**
   * The EXACT set of the org's tiers that include this content
   * (`content_tier_access`), ordered by tier `sortOrder`. A set, not a ladder:
   * a dearer tier is NOT implied. `[]` when not gated, or gated and closed.
   * Inactive tiers are included (their existing subscribers keep access).
   */
  includedInTierIds: string[];
  courseOnly: boolean;
  /** [H2] Free to org followers / opt-in (was accessType 'followers'). */
  isFollowerGated: boolean;
  /** [H2] Management/staff-only (was accessType 'team'); also covered by the resolver role-bypass. */
  isTeamOnly: boolean;
}

/**
 * A granted right (SPEC §6.2 — the `entitlements` grant record).
 *
 * `userId` is TEXT, not uuid ([H] — `users.id` is `text('id')`). A STORED row
 * carries a {@link StoredEntitlementSource}; the resolver may synthesise a
 * DERIVED `tier_subscription` grant that is never persisted (see
 * {@link EntitlementSource}).
 */
export interface Entitlement {
  id: string;
  /** TEXT — `users.id` is `text('id')`, not uuid ([H]). */
  userId: string;
  /** `null` for an orgless sale: a creator's own content outside any organisation. */
  organizationId: string | null;
  resourceType: ResourceType;
  resourceId: string;
  source: EntitlementSource;
  /** purchase id / subscription id / course_subscription id. */
  sourceRef: string | null;
  /** ISO-8601 timestamp. */
  grantedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

/**
 * The two-question access resolver (SPEC §6.3). WP-2 IMPLEMENTS this interface in
 * `@codex/access` (co-located with `getStreamingUrl`, which gates on `canView`);
 * WP-0 freezes only the SIGNATURE. The implementation folds in the arms the SPEC
 * pseudocode omits but live code requires (HARDENING §B.6): the management-role
 * bypass (owner/admin/creator see all org content) and the orgless-content-with-
 * tier fail-closed deny.
 *
 * `userId` is `null` for anonymous visitors (public sales pages / free content).
 * Both questions are DB-backed and authorization-sensitive → async, per-request,
 * and NEVER cross-user cached (SPEC §12 / `cache/CLAUDE.md`).
 *
 *   - {@link EntitlementResolver.canView} — may the user open this content
 *     ANYWHERE? Gates `getStreamingUrl`.
 *   - {@link EntitlementResolver.canEnterCourse} — may the user open this course's
 *     DASHBOARD / journey? Course-scoped, so shared content never leaks course
 *     access.
 *
 * The `?notenrolled` surface state (SPEC §6.3 / §14.2) is
 * `canView && !canEnterCourse` — computed by the caller from the two answers, so
 * no third method is needed.
 *
 * {@link EntitlementResolver.canEnterCoursesBatch} resolves MANY courses in ONE
 * query — REQUIRED for a dashboard/library grid to avoid N+1 on Neon HTTP
 * (HARDENING §D / §E / §12).
 */
export interface EntitlementResolver {
  canView(userId: string | null, contentId: string): Promise<boolean>;
  canEnterCourse(userId: string | null, courseId: string): Promise<boolean>;
  canEnterCoursesBatch(
    userId: string | null,
    courseIds: readonly string[]
  ): Promise<ReadonlyMap<string, boolean>>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Monetization — the course offer (SPEC §7, owned by WP-6)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * One of the three ways a course can be acquired (SPEC §7). Discriminates the
 * pricing panel on the sales-page builder and the offer surface on the course
 * landing page.
 *
 *   - `purchase`       — one-off, permanent (`courses.priceCents`).
 *   - `subscription`   — course-specific recurring (`course_subscription_plans`).
 *   - `tier`           — included in one or more org subscription tiers
 *                        (`course_tier_access`, exact tier match, not min-tier).
 */
export type CourseAccessPath = 'purchase' | 'subscription' | 'tier';

/** One org tier that unlocks a course (SPEC §7 tier-access path). */
export interface CourseTierOffer {
  tierId: string;
  tierName: string;
  /** Lowest active price across intervals, in GBP pence — for "from £X" copy. */
  priceMonthly: number;
  priceAnnual: number;
}

/**
 * The complete monetization offer for one course (SPEC §7) — every acquisition
 * path a viewer can take, plus whether they ALREADY hold access. Returned by the
 * offer read (WP-6), consumed by the sales page + course landing.
 *
 * A path is present in `paths` only when it is actually purchasable/enterable
 * (published course + configured price/plan/tier). `entitled=true` means the
 * viewer already holds a live entitlement (any source) and should see "enter"
 * rather than "buy". Amounts are GBP integer pence.
 */
export interface CourseOffer {
  courseId: string;
  organizationId: string;
  /** Ordered subset of the three paths, only those currently available. */
  paths: CourseAccessPath[];
  /** One-off purchase, when `courses.priceCents` is set. */
  purchase: { priceCents: number } | null;
  /** Course-specific subscription, when an active plan exists. */
  subscription: {
    planId: string;
    priceMonthly: number;
    priceAnnual: number;
  } | null;
  /** Org tiers that include this course (exact grants). */
  tiers: CourseTierOffer[];
  /** True when the viewer already holds a live entitlement over the course. */
  entitled: boolean;
}

/**
 * A course's offer as every viewer sees it: all of {@link CourseOffer} but
 * `entitled`, which is each viewer's own (Codex-4mxee.10.18 step 8). This is
 * the part that may be cached; `entitled` never is.
 */
export type SharedCourseOffer = Omit<CourseOffer, 'entitled'>;

/**
 * The cache the shared offer is read through, keyed by the stable course id
 * (Codex-4mxee.10.18 step 8; worker-utils `courseOfferCache`, which the
 * service registry hands to every service that reads or writes an input of
 * the offer). A structural contract, so a service needs no cache package.
 *
 * Every write to an input says so once it has committed:
 * - `changed`: the courses whose offer it changed (a course's price, its
 *   subscription plan, its tiers);
 * - `changedInOrg`: every course of the org (a tier's name, prices or
 *   contents, which any of the org's courses may carry). Awaited: it reads
 *   the org's courses before the request's database is let go. Never throws.
 */
export interface CourseOfferCache {
  read(
    courseId: string,
    fetch: () => Promise<SharedCourseOffer>
  ): Promise<SharedCourseOffer>;
  changed(courseIds: Iterable<string>): void;
  changedInOrg(organizationId: string): Promise<void>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Member surfaces — dashboard + in-course player (SPEC §11 / §14, owned by WP-4)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The FE-facing projections the course DASHBOARD and IN-COURSE PLAYER consume
 * (SPEC §11 / §14) — NOT the raw Drizzle rows. Round-D (Codex-776gg) wires the
 * web→worker plumbing that produces these: `CourseJourneyService` (@codex/access)
 * returns them, the content-api journey routes serialise them, and the web
 * `api.access.*` client hands them to the FE unchanged.
 *
 * These are the CONTRACT-HOME copies of the shapes authored for the WP-4 mock in
 * `apps/web/src/lib/journeys/types.ts`. That FE module is a universal ($lib) type
 * bag the components/store/seam import directly; this cross-worker mirror lets the
 * BE packages — which cannot import an apps/web `$lib` module — produce the exact
 * same shapes. The two are STRUCTURALLY IDENTICAL by design (a future edit to
 * either must keep them equal), so the Phase-2 seam swap is a no-op for callers.
 */

/**
 * Practice content type (SPEC §14.3). Drives the D-E completion boundary:
 * `video`/`audio` auto-complete on genuine 100% finish; `written` is an explicit
 * "Mark complete". Mirrors `content.contentType`.
 */
export type PracticeContentType = 'video' | 'audio' | 'written';

/** How a `practice_completions` row was written (SPEC §11 / schema CHECK). */
export type CompletionSource = 'manual' | 'auto';

/** A summary of a course, enough to render chrome + build URLs. */
export interface JourneyCourseSummary {
  id: string;
  slug: string | null;
  title: string;
  organizationSlug: string | null;
  /**
   * One-line course framing (the sell lede), surfaced on the member dashboard
   * header. Optional/additive: summary builders that don't need it (e.g. the
   * gate's by-slug resolver) may omit it.
   */
  lede?: string | null;
}

/**
 * The PUBLISHED course(s) that include a given content item as a practice —
 * resolved via `stage_practices → course_stages → courses` (Codex-2pryk.3.10,
 * standalone content viewer). Powers the journey cross-link on the standalone
 * content page: the breadcrumb signpost (F19), the "part of a journey" context,
 * and the free-content upsell (F20).
 *
 * Fully PUBLIC read — scoped to PUBLISHED, non-deleted courses (via non-deleted
 * stages), so it never leaks a draft/archived course. `courses` is empty when
 * the item belongs to no published course (→ the cross-link is omitted
 * gracefully). A content item can sit in more than one course; the FE renders
 * the primary (first) one.
 */
export interface ContentCourseLinks {
  courses: ContentCourseLink[];
}

/**
 * One published course a piece is a practice in, with its cover and where the
 * piece sits in it (Codex-4mxee.9, the piece page's portal rows: "Practice 5
 * of 26, in stage III"). The fields past {@link JourneyCourseSummary} were
 * added for that page; a reader of the summary alone is unaffected.
 *
 * Counted as the course's public page counts its curriculum: live
 * (non-deleted) stages by their order, each holding its PUBLISHED,
 * non-deleted practices by theirs. So a draft practice or a deleted stage
 * never moves `position` or `total`, and a deleted stage's name never shows.
 * The same for every session: nothing here is per viewer.
 */
export interface ContentCourseLink extends JourneyCourseSummary {
  /** The course's cover (its `md` rendition on the public CDN), or null. */
  coverImageUrl: string | null;
  /** The cover drawn as an engraving ({@link CoverEngraving}). OPTIONAL-additive. */
  coverEngraving?: CoverEngraving | null;
  /**
   * The live stage the piece first sits in: its place among the course's
   * live stages, from 1, and its name. Null when the piece is not itself a
   * published practice in a live stage of the course.
   */
  stage: { number: number; name: string } | null;
  /** The piece's place among the course's published practices, from 1; null when `stage` is. */
  position: number | null;
  /** How many published practices the course's live stages hold. */
  total: number;
  /**
   * One-off purchase price in GBP pence (`courses.priceCents`), as the
   * portal card and the sales page show it; null when it is not sold alone.
   */
  priceCents: number | null;
  /**
   * The membership tiers that include the course (`course_tier_access`), by
   * tier `sortOrder`, as {@link JourneyCardView.includedInTierIds}: what it
   * takes, never whether it is open to you. A deleted tier is left out.
   */
  includedInTierIds: string[];
}

/**
 * A portal a piece is a practice in, as its own editor lists it
 * (Codex-a6ofh.2.5, mockup W5): "Also in the portal X · stage 2. Change that
 * in the portal." Unlike {@link ContentCourseLinks} it is the creator's own
 * read, so a draft portal counts too; a deleted course or stage does not.
 */
export interface ContentPortalUse {
  courseId: string;
  /** The portal's page, whose curriculum holds its stages; null when no page presents the course. */
  pageId: string | null;
  /** What the studio calls the portal: its page's title, else its course's. */
  title: string;
  /** Each stage the piece is in, by its place in the course, from 1. */
  stageNumbers: number[];
}

export interface ContentPortalUses {
  uses: ContentPortalUse[];
  /**
   * Whether any portal holds it, also one the creator may not see (they left
   * the org's team), so `uses` being empty never reads as "in none".
   */
  inPortal: boolean;
}

/**
 * A published course as it surfaces in DISCOVERY — the /explore "Journeys" rail
 * (SPEC §8.5). The minimal PUBLIC projection needed to render a journey card and
 * link to its sales page: no curriculum, no entitlement, no signed media. Same
 * public-chrome surface as {@link JourneyCoursePage} (NO `canView`; HARDENING §E
 * course-sell row), just the list shape. Returned by
 * `CourseJourneyService.listPublishedCourses`.
 */
export interface CourseCardSummary {
  id: string;
  /** Org-scoped COURSE slug (`courses.slug`) — not the sales-page URL basis. */
  slug: string;
  title: string;
  /** Eyebrow line above the title (`courses.kicker`), or null. */
  kicker: string | null;
  /** Short tagline / lede (`courses.lede`), or null. */
  lede: string | null;
  /** The guide's display name (`courses.guide.name`), or null. */
  guideName: string | null;
  /** One-off purchase price in GBP pence (`courses.priceCents`); null = not sold standalone. */
  priceCents: number | null;
  /**
   * The published landing page that SELLS this course (`landing_pages.id`), or
   * null when none was found. The sales-page URL basis is the PAGE
   * (`/journeys/{pageSlug}` resolves `landing_pages.slug`), so link builders MUST
   * prefer these over `slug`/`id` — linking by the course slug is what made
   * /explore and the org-landing rail resolve to different URLs (Codex-xzwl5).
   */
  pageId: string | null;
  /** Org-scoped PAGE slug — the sales-page URL basis (`/journeys/{pageSlug}`). */
  pageSlug: string | null;
  /**
   * Public CDN URL for the course cover (`courses.coverImageKey` → `md.webp`),
   * or null when the creator has not uploaded one. Never the raw R2 key. The
   * card MUST render its typographic fallback on null (Codex-eqh0z).
   */
  coverImageUrl: string | null;
  /** The cover drawn as an engraving ({@link CoverEngraving}). OPTIONAL-additive. */
  coverEngraving?: CoverEngraving | null;
  /**
   * The world the creator chose on the page that sells it
   * (`landing_pages.design.world`, Codex-4mxee.10.3); null when none was
   * chosen or there is no published page, which reads as Mist. The same for
   * every viewer. OPTIONAL-additive: an older worker omits it.
   */
  world?: PortalWorldId | null;
  /**
   * Whether its cover carries its own lettering
   * (`landing_pages.design.lettered`, Codex-4mxee.10.2): its title then stands
   * below the picture in the brand's colour, and the picture fades less far.
   * False when unset or there is no published page. OPTIONAL-additive.
   */
  lettered?: boolean;
}

/**
 * One practice (a `content` row inside a stage), as the member surfaces read it.
 * `durationSeconds` is present for media (drives the resume + finish signal).
 */
export interface JourneyPractice {
  contentId: string;
  slug: string | null;
  title: string;
  contentType: PracticeContentType;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  sortOrder: number;
  /**
   * An article's reading time in seconds, by the public list's rule
   * (`articleReadingSeconds`, @codex/content); null for any other kind or an
   * article with nothing written. The dashboard's read alone sets it, so an
   * article counts toward a portal's time to go (Codex-4mxee.10.4).
   * OPTIONAL-additive: other reads and an older worker omit it.
   */
  readingSeconds?: number | null;
}

/** An ordered stage (a "gate") with its concurrent practice pool (SPEC §5). */
export interface JourneyStage {
  id: string;
  name: string;
  gloss: string | null;
  /**
   * The stage's "a little more" (`course_stages.about`, at most 320
   * characters), or null (Codex-4mxee.3.4). OPTIONAL-additive: an older
   * worker omits it.
   */
  about?: string | null;
  /**
   * The stage's picture: its media item's still (`thumbnailKey`) as a CDN
   * URL, or null with no media, a deleted one or no CDN base. Never a raw
   * key. OPTIONAL-additive, as {@link about}.
   */
  imageUrl?: string | null;
  sortOrder: number;
  practices: JourneyPractice[];
}

/** The current user's enrollment in a course (SPEC §11). */
export interface JourneyEnrollment {
  courseId: string;
  enrolledAt: string;
  lastActivityAt: string | null;
  /** The day of the tick that finished it; it stays when practices are added. */
  completedAt: string | null;
  /**
   * On the dashboard's read only: going in would write something, because
   * nobody has recorded this person in the portal yet, or because everything
   * in it is done and it has no finished day. The inside asks for the entry
   * when this is true, once it is on screen. Absent: an older worker, or
   * another read. Do not ask.
   */
  needsEntry?: boolean;
}

/** A portal somebody has just finished, and the day of their last tick in it. */
export interface FinishedPortal {
  courseId: string;
  title: string;
  completedAt: string;
}

/** What going into a portal answers. */
export interface PortalEntry {
  enrolledAt: string;
  /** True once: this was the first time they went in. */
  first: boolean;
  /** This portal, when going in is what settled that it was finished. */
  finished: FinishedPortal[];
}

/**
 * A completion the SERVER knows about — the `practice_completions` row, the
 * SOURCE OF TRUTH for course progress (SPEC §11 / D-E).
 */
export interface PracticeCompletionRecord {
  contentId: string;
  completedAt: string;
  source: CompletionSource;
}

/** What ticking a practice off answers. */
export interface PracticeTick extends PracticeCompletionRecord {
  /** False for a repeat: it was ticked already, here or on another device. */
  first: boolean;
  /** The portals this tick has just finished: none for a repeat. */
  finished: FinishedPortal[];
}

/**
 * Everything the dashboard needs after the `canEnterCourse` gate passes:
 * enrollment, the ordered curriculum, and the server-known completions.
 */
export interface CourseDashboardData {
  course: JourneyCourseSummary;
  enrollment: JourneyEnrollment;
  stages: JourneyStage[];
  /**
   * What was taken out of the portal since and is still theirs: the stages it
   * stood in, holding only that. No part of the path, so never counted in how
   * far they have come. Left out when there is nothing.
   */
  kept?: JourneyStage[];
  completions: PracticeCompletionRecord[];
}

/** One row of the in-course playlist rail (the whole course sequence, flattened). */
export interface PlaylistEntry {
  contentId: string;
  slug: string | null;
  title: string;
  contentType: PracticeContentType;
  stageId: string;
  stageName: string;
  sortOrder: number;
}

/** A topic a practice is in, by its name and its address in the space. */
export interface PracticeTopic {
  name: string;
  slug: string;
}

/**
 * Everything the in-course player needs after `canEnterCourse` (+ `canView` for
 * the stream) pass. `streamingUrl` / `waveformUrl` are signed R2 URLs for media;
 * `null` for `written` practices (their body renders from `body`).
 */
export interface InCoursePracticeData {
  course: JourneyCourseSummary;
  stage: { id: string; name: string };
  practice: JourneyPractice;
  /** Signed HLS URL — media only; null for written / when stream not viewable. */
  streamingUrl: string | null;
  waveformUrl: string | null;
  /**
   * A `written` practice's body AS STORED: TipTap JSON (what the editor
   * writes) or legacy markdown. The web renders it as the standalone content
   * page does (Codex-woj7k). `null` for media.
   */
  body: ContentBodySource | null;
  /**
   * @deprecated The pre-Codex-woj7k field: the markdown column alone, which
   * the web only sanitised. Still sent for ONE release so a web build older
   * than this worker (content-api deploys first) keeps showing what it
   * showed. Read `body`. Remove once the matching web has shipped
   * (Codex-sb3sr).
   */
  bodyHtml: string | null;
  /**
   * It is on the path and does not open: it is for the team and they are not
   * in it, or its film is not ready to play yet. No text and no stream. Absent
   * or null otherwise, and from an older worker.
   */
  shut?: 'team' | 'notReady' | null;
  /**
   * The piece's own description, as stored, and the live topics of its own
   * space it is in. Withheld with its words when it is for the team. An older
   * worker omits both.
   */
  description?: string | null;
  topics?: PracticeTopic[];
  /** Resume position for media (seconds). */
  initialProgressSeconds: number;
  /** How often they started it again; an older worker omits it. */
  restarts?: number;
  /** The whole course sequence, for the playlist rail + prev/next. */
  playlist: PlaylistEntry[];
  /** Server-known completions across the course (hydrates the store). */
  completions: PracticeCompletionRecord[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Member library "Your journeys" shelf (SPEC §8.4 — the WP-11 enrolled-courses read)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Per-course progress rollup for the member library "Your journeys" shelf
 * (SPEC §8.4 / §11). The SAME `practice_completions ⋈ stage_practices` rollup the
 * dashboard computes, summarised to the numbers a journey card renders.
 */
export interface EnrolledCourseProgress {
  /** Completed practices across the whole course. */
  done: number;
  /** Total published practices in the course. */
  total: number;
  /** Integer 0–100; `0` when the course has no practices. */
  percent: number;
  /**
   * Card status: no practices done (or none exist) → `not-started`; every
   * practice done → `completed`; otherwise `in-progress`.
   */
  status: 'not-started' | 'in-progress' | 'completed';
  /** Most recent completion timestamp (ISO), or `null` when nothing is done. */
  lastCompletedAt: string | null;
  /**
   * First incomplete practice in course order (stage → practice sortOrder) — the
   * "Continue" / resume target. `null` when the course is complete or empty.
   */
  nextPracticeSlug: string | null;
  /** Title of {@link nextPracticeSlug} — the "Next · …" resume label. */
  nextPracticeTitle: string | null;
}

/**
 * One enrolled course as the member LIBRARY "Your journeys" shelf reads it
 * (SPEC §8.4): the course chrome, the caller's enrollment, the enrollment
 * `source` (drives the access-source badge), and the progress rollup. Returned by
 * `CourseJourneyService.listEnrolledCourses`, STRICTLY scoped to
 * `(userId, organizationId)` — never another user's enrollments.
 */
export interface EnrolledCourseSummary {
  course: {
    id: string;
    slug: string | null;
    title: string;
    organizationSlug: string | null;
    kicker: string | null;
    lede: string | null;
    /** The course guide's display name (`courses.guide.name`), or `null`. */
    guideName: string | null;
    /**
     * Public CDN URL for the course cover (`courses.coverImageKey` resolved
     * against `R2_PUBLIC_URL_BASE`), or `null` when the creator uploaded none or
     * the worker has no configured CDN base. Never a raw R2 key.
     *
     * Added by Codex-tnwnu: the library's journey cards had no cover field at
     * all, so they were the only journey surface structurally unable to render a
     * photo and were permanently stuck on the typographic fallback.
     */
    coverImageUrl: string | null;
    /** The cover drawn as an engraving ({@link CoverEngraving}). OPTIONAL-additive. */
    coverEngraving?: CoverEngraving | null;
  };
  enrollment: JourneyEnrollment;
  /**
   * The `course_enrollments.source` (e.g. `course_purchase`, `course_subscription`,
   * `tier_subscription`, `first_access`) — mapped to the card's access badge.
   */
  enrollmentSource: string;
  progress: EnrolledCourseProgress;
  /**
   * Set while an open payment dispute holds back the caller's grant to this
   * course and nothing else opens it (Codex-2hxff.60): the card reads
   * "Paused: payment dispute", exactly when the course's lessons show the
   * dispute notice. The kind only, never a date. `null` otherwise, and absent
   * when it could not be read.
   */
  disputeHold?: 'purchase_dispute' | 'subscription_dispute' | null;
  /**
   * May they go in now? False once the membership or the plan that let them in
   * has ended: the card stays, with their progress. OPTIONAL-additive.
   */
  open?: boolean;
  /**
   * The way back in: its price, and the plans that include it. Left out when
   * the dispute holds could not be read, and by an older worker: offer nothing.
   */
  priceCents?: number | null;
  includedInTierIds?: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Public sales-page read-model (SPEC §4/§5/§10 — the WP-3 course-sell surface)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Cross-worker mirror of the FE public sales read-model
 * (`apps/web/src/lib/page-builder/journey-queries.ts`). The content-api produces
 * these shapes; the FE `$lib/page-builder` types are the structurally-identical
 * mirror the renderer consumes (BE packages cannot import an apps/web `$lib`
 * type — same dual-home pattern as {@link JourneyCourseSummary} ↔
 * `$lib/journeys/types`). Additive-only against the WP-0 freeze; a change here
 * MUST keep the FE mirror structurally equal.
 */

/** One practice on the PUBLIC sales page — no completion or stream (public shell). */
export interface JourneyPracticeView {
  contentId: string;
  slug: string | null;
  title: string;
  contentType: PracticeContentType;
  sortOrder: number;
  /**
   * The practice's length in seconds, from its media item: null for a written
   * practice or media whose duration was never probed. OPTIONAL-additive: an
   * older worker deployment omits it and the curriculum names the kind alone.
   */
  durationSeconds?: number | null;
  /**
   * The practice's picture as a full CDN URL (the `lg` variant): the creator's
   * own thumbnail, else its film's frame, else null (Codex-61zsk.52). The same
   * public object its own content page shows. OPTIONAL-additive: an older
   * worker omits it and the "What's inside" cards draw their brand tile.
   */
  thumbnailUrl?: string | null;
  /** Completion — dashboard / in-course only; omitted on the public sales page. */
  completed?: boolean;
}

/** An ordered stage with its practice pool, as the public sales page reads it. */
export interface JourneyStageView {
  id: string;
  name: string;
  gloss: string | null;
  /** As {@link JourneyStage.about}. OPTIONAL-additive. */
  about?: string | null;
  /** As {@link JourneyStage.imageUrl}. OPTIONAL-additive. */
  imageUrl?: string | null;
  /**
   * The stage's own picture, uploaded for it, or null. Beside `imageUrl`, which
   * is a frame of its film; a page that wants a photograph draws this one and
   * falls back as it likes. OPTIONAL-additive.
   */
  pictureUrl?: string | null;
  /**
   * The stage's clip (Codex-4mxee.10.2; prototype H P4): the PUBLIC 30 s
   * preview playlist of its media item, never the full stream, when that item
   * is a video whose preview has transcoded; else null. The sales page plays
   * it muted and looped while its chapter is on screen, `imageUrl` its poster.
   * OPTIONAL-additive.
   */
  clipUrl?: string | null;
  sortOrder: number;
  practices: JourneyPracticeView[];
}

/** The course chrome + rollups shown on the sales page (SPEC §5). */
export interface JourneyCourseView {
  id: string;
  slug: string;
  title: string;
  kicker: string | null;
  lede: string | null;
  status: PageStatus;
  /** One-off purchase price; null = not sold standalone (§5). */
  priceCents: number | null;
  stageCount: number;
  practiceCount: number;
  /**
   * Public CDN URL for the course cover, or null when there is no cover (or no
   * configured URL base). Never a raw R2 key.
   *
   * THIS IS THE SELL PAGE'S SHARE IMAGE. It is the only image the page can put
   * in `<svelte:head>`: the hero's still arrives on the STREAMED `sellPreview`
   * promise, which the head has structurally already flushed past, so before
   * this field every share of a journey rendered as a bare text card. The `md`
   * (400px) variant, the same one {@link JourneyCardView.coverImageUrl} serves,
   * so one column has one resolved meaning everywhere.
   *
   * OPTIONAL-additive (like `CourseSellPreview.guidePortraitUrl`): an older
   * worker deployment simply omits it and the head emits no `og:image`.
   */
  coverImageUrl?: string | null;
  /**
   * Where content-api answers with the picture a link to this portal shows
   * (`sharePicturePath`): its path there, or null with no picture. Said by the
   * public page's route alone, so absent from every other read and from an
   * older worker.
   */
  sharePath?: string | null;
  /** The cover drawn as an engraving ({@link CoverEngraving}). OPTIONAL-additive. */
  coverEngraving?: CoverEngraving | null;
  /**
   * UPLOADED hero-image CDN URL (`courses.heroImageKey` → `lg.webp`), or null
   * when the creator has uploaded no hero image (Codex-490z7, A32). Rides the
   * AWAITED envelope for the SAME reason {@link coverImageUrl} does (Codex-61zsk.6
   * · WP-6): the hero still otherwise arrives only on the STREAMED
   * `CourseSellPreview.heroImageUrl`, which a first-paint `<img>` cannot wait
   * on without becoming the page's LCP bottleneck.
   *
   * THE UPLOAD ONLY, deliberately NOT `CourseSellPreview.heroImageUrl`'s full
   * A32 fallback chain (which also resolves a hero VIDEO's poster frame via a
   * `media_items` join) — the same "upload only" split
   * {@link JourneySellMedia.heroImageUrl} already documents, kept cheap here on
   * purpose: this field costs no extra join, because `heroImageKey` is a plain
   * column already read for {@link coverImageUrl}. A hero that is a video with
   * no uploaded still stays exactly as fast as before (the streamed poster
   * frame), it just cannot join the awaited envelope too.
   *
   * OPTIONAL-additive (like {@link CourseSellPreview.heroImageUrl}): an older
   * worker deployment simply omits it and the hero block keeps reading the
   * streamed field.
   */
  heroImageUrl?: string | null;
  /**
   * Which films the STREAMED `CourseSellPreview` can carry, known at first
   * paint (Codex-61zsk.40). See {@link JourneyFilmsAttached}.
   *
   * OPTIONAL-additive: an older worker omits it and the blocks keep their
   * stream-settled behaviour.
   */
  filmsAttached?: JourneyFilmsAttached;
}

/**
 * Which films a course's streamed `CourseSellPreview` can carry (Codex-61zsk.40).
 * The films ride the stream, so without this the server cannot tell a section
 * with a film on its way from one with none: a hero whose only media is a video
 * drew its words alone and re-framed once the video arrived (an above-the-fold
 * shift), and the film sections were sent whole, then folded away.
 *
 * ONE-SIDED, by design. Each flag reads the course's own columns, with no join:
 * the media ref is set, the course is PUBLISHED and a CDN base is configured,
 * the gates `getCourseSellPreview` applies before it resolves anything. So
 * `false` means the stream CANNOT carry that film, and the page draws without it
 * from the first paint. `true` means it probably will. A film that then fails to
 * resolve (its preview never transcoded) still folds after load.
 *
 * Keyed by the streamed field each one predicts.
 */
export interface JourneyFilmsAttached {
  /** `courses.introVideoMediaId` → `CourseSellPreview.intro`. */
  intro: boolean;
  /** `courses.previewVideoMediaId` → `CourseSellPreview.reel`. */
  reel: boolean;
  /** `courses.heroMediaId` → `heroClip`, and its poster as `heroImageUrl`. */
  hero: boolean;
}

/** One testimonial rendered by the `proof` section. */
export interface JourneyTestimonialView {
  id: string;
  quote: string;
  authorName: string;
  authorContext: string | null;
  sortOrder: number;
}

/** A persisted landing page = the editable {@link PageBuilderState} + row identity. */
export interface JourneyPageRecord extends PageBuilderState {
  id: string;
  organizationId: string;
  publishedAt: string | null;
  /**
   * The page's revision as read (Codex-61zsk.18): a save that names it is
   * refused (412) once another save has changed the page. Server-owned, so
   * never part of the editable {@link PageBuilderState}.
   */
  revision?: string;
  /** Published from the portal maker, which alone changes it. For the builder. */
  inMaker?: true;
}

/**
 * A studio-index row (Codex-isr02 · creator management view). One journey/page a
 * creator owns, with `live` course rollups. Mirrors the FE-frozen `JourneyListItem`
 * (`apps/web/.../page-builder/journey-queries.ts`) — the same parallel-def pattern
 * `JourneyPageRecord` uses, since BE packages cannot import an apps/web module.
 * Course-only rollups are `null` for a plain (non-course) landing page.
 */
export interface JourneyListItem {
  id: string;
  pageType: string;
  subjectType: string | null;
  slug: string;
  title: string;
  status: PageStatus;
  tagline: string | null;
  stageCount: number | null;
  practiceCount: number | null;
  enrolledCount: number | null;
  /** `live` provenance (completed one-off purchases for the subject course). */
  revenueCents: number | null;
  /**
   * Creator-flagged for the org-homepage "featured" rail (`landing_pages.featured`
   * — the same column {@link JourneyCardView.featured} carries on the public side).
   * Surfaced on the studio index so the featured toggle can render its CURRENT
   * state; without it the control would have to guess, and every studio render
   * would show an un-featured portal as off.
   *
   * Orthogonal to `status`: `listPublishedJourneys` filters `status = 'published'`
   * independently, so a featured DRAFT is a harmless stored intent with no public
   * effect until the page publishes.
   */
  featured: boolean;
  updatedAt: string;
  /**
   * Public CDN URL for the subject course's cover (`courses.coverImageKey` →
   * `md.webp`), or null when there is no cover, no configured URL base, or the
   * page has no subject course. Never a raw R2 key.
   *
   * The SAME variant {@link JourneyCardView.coverImageUrl} serves, deliberately:
   * the studio row's thumbnail exists so a creator can tell their portals apart
   * AND check the image the public card renders, so the two must resolve one
   * column to one meaning. A studio-only variant would preview something the
   * product never shows.
   *
   * OPTIONAL-additive (like {@link CourseSellPreview.heroImageUrl}): the web app
   * and the workers deploy separately, so a worker predating this field omits the
   * key and the studio row renders its typographic fallback tile rather than a
   * broken `<img>`. Readers therefore treat `undefined` as "no cover" (`?? null`).
   */
  coverImageUrl?: string | null;
  /** The cover drawn as an engraving ({@link CoverEngraving}). OPTIONAL-additive. */
  coverEngraving?: CoverEngraving | null;
  /** As {@link JourneyPageRecord.inMaker}. */
  inMaker?: true;
}

// ─────────────────────────────────────────────────────────────────────────────
// STUDIO curriculum-editor read-model (Codex-03cwh — admin two-pane editor)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * One practice as the STUDIO CURRICULUM EDITOR reads it — a SUPERSET of the
 * public {@link JourneyPracticeView}. A practice IS a join to a `content` row
 * (`stage_practices.contentId`), so the editor inspector's media-slot needs the
 * linked content's picker metadata (title/type/thumbnail/publish status) that
 * the public sales view deliberately omits. Additive against the WP-0 freeze; the
 * FE mirror in `apps/web/src/lib/page-builder/journey-queries.ts` MUST stay
 * structurally equal.
 */
export interface EditorPracticeView {
  /** The linked `content` row id (the join's `contentId`). */
  contentId: string;
  /** Public slug of the linked content; null when unslugged. */
  slug: string | null;
  /** Linked content title — the media-slot label + tree row text. */
  title: string;
  contentType: PracticeContentType;
  /** Publish status of the LINKED CONTENT (draft ⇒ not yet member-visible). */
  status: PageStatus;
  /** Poster/thumbnail for the media-slot; null when the content has none. */
  thumbnailUrl: string | null;
  /**
   * Runtime of the linked media, or `null` for a written practice / media with no
   * probed duration. Drives the builder map's "≈ N min in all" cue, which read a
   * flat 0 while this field was absent — an under-claim on every course.
   */
  durationSeconds: number | null;
  /**
   * Saving this curriculum would take the piece out of the public library: it
   * is there today, and the save closes it to everybody outside a portal
   * (`leavesLibraryOnSave`, @codex/constants). OPTIONAL-additive.
   */
  leavesLibrary?: boolean;
  sortOrder: number;
}

/** An ordered stage with its practice pool, as the studio editor reads it. */
export interface EditorStageView {
  id: string;
  name: string;
  gloss: string | null;
  /** As {@link JourneyStage.about}. OPTIONAL-additive. */
  about?: string | null;
  /**
   * The stage's media item (`course_stages.media_id`), for the picker, or
   * null. Kept when the item is deleted, as the course's own media refs are.
   * OPTIONAL-additive.
   */
  mediaId?: string | null;
  /** As {@link JourneyStage.imageUrl}. OPTIONAL-additive. */
  imageUrl?: string | null;
  /** As {@link JourneyStageView.pictureUrl}. OPTIONAL-additive. */
  pictureUrl?: string | null;
  sortOrder: number;
  practices: EditorPracticeView[];
}

/**
 * The full admin curriculum payload the studio editor loads for one course:
 * ordered non-deleted stages, each with its ordered practices + picker metadata.
 * The content-library PICKER options are read separately (the reused org
 * content-list endpoint) — this payload is only the CURRENT curriculum.
 */
export interface EditorCurriculum {
  courseId: string;
  /** As {@link JourneyPageRecord.inMaker}. */
  inMaker?: true;
  /**
   * Somebody new could join today: the portal has a price, a plan on sale, or
   * a membership that includes it. It says nothing of people already in it.
   * OPTIONAL-additive.
   */
  joinable?: boolean;
  stages: EditorStageView[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Member-facing DISCOVERY read-model (Codex-oi2w4 — home / explore / library)
// ─────────────────────────────────────────────────────────────────────────────

/** Progress state of an enrolled journey (library shelf + continue rail). */
export type JourneyProgressStatus = 'not-started' | 'in-progress' | 'completed';

/**
 * A journey as a PUBLIC discovery card (Codex-oi2w4 — the org home "featured
 * journeys" rail + the Explore grid). A PUBLISHED, course-type landing page
 * joined to its PUBLISHED subject course, plus the member-visible curriculum
 * rollups. Fully PUBLIC: carries no per-user state and no `canView`. Mirrored
 * FE-side in `apps/web/.../page-builder/journey-queries.ts` (structurally
 * identical by design — the same dual-home pattern as {@link JourneyListItem}).
 */
export interface JourneyCardView {
  /** The landing-page (journey portal) id. */
  pageId: string;
  /** Org-scoped landing-page slug → the public sell page (`/journeys/:slug`). */
  slug: string;
  title: string;
  /** Course eyebrow above the title (e.g. "Foundation course"). */
  kicker: string | null;
  /** Course lede — the one-line invitation under the title. */
  tagline: string | null;
  /** Subject course id + slug (build the dashboard / enrol URL). */
  courseId: string;
  courseSlug: string;
  /** One-off purchase price in GBP pence; null = membership-only / not sold standalone. */
  priceCents: number | null;
  /**
   * The least it is sold for by the month or the year, in pence, for a card of
   * a portal that has no one-off price; null when it isn't sold so. By the
   * month wherever there are both. OPTIONAL-additive: an older worker omits it.
   */
  planPrice?: { pence: number; every: 'month' | 'year' } | null;
  stageCount: number;
  /**
   * The live stages' names, in their order: exactly the stages `stageCount`
   * counts (Codex-4mxee.12). The Front draws them under its lead portal (H
   * `p.stages`). OPTIONAL-additive: absent from an older reader or a list
   * cached before it, and empty for a journey with no stages.
   */
  stageNames?: string[];
  /** MEMBER-visible (published, non-deleted) practice count — matches the sell page. */
  practiceCount: number;
  /** Creator-flagged for the home "featured" rail (`landing_pages.featured`). */
  featured: boolean;
  /**
   * Public CDN URL for the course cover (`courses.coverImageKey` → `md.webp`),
   * or null when the creator has not uploaded one. Never the raw R2 key. The
   * card MUST render its typographic fallback on null (Codex-eqh0z).
   */
  coverImageUrl: string | null;
  /** The cover drawn as an engraving ({@link CoverEngraving}). OPTIONAL-additive. */
  coverEngraving?: CoverEngraving | null;
  /**
   * The membership tiers that include this portal (`course_tier_access`),
   * by tier `sortOrder`; `[]` when none does (Codex-4mxee.3.4). Public, as a
   * piece's `includedInTierIds` is: what a thing costs, never whether it is
   * open to you. A deleted tier is left out.
   *
   * OPTIONAL-additive: an older worker omits it.
   */
  includedInTierIds?: string[];
  /**
   * The portal's topics, worked out from its practices (D1 decision 6): the
   * slugs of the org's non-deleted categories that its PUBLISHED practices
   * carry (the practices {@link practiceCount} counts), in the org's topic
   * order. Nothing is stored. OPTIONAL-additive.
   */
  categorySlugs?: string[];
  /**
   * The world the creator chose for this portal (`landing_pages.design.world`
   * of the page this card is, Codex-4mxee.10.3); null when none was chosen,
   * which reads as Mist. The same for every viewer. OPTIONAL-additive.
   */
  world?: PortalWorldId | null;
  /**
   * Whether its cover carries its own lettering
   * (`landing_pages.design.lettered`, Codex-4mxee.10.2): its title then stands
   * below the picture in the brand's colour, and the picture fades less far.
   * False when unset or there is no published page. OPTIONAL-additive.
   */
  lettered?: boolean;
}

/**
 * The practice an enrolled person does next in a portal (Codex-4mxee.3.4):
 * the first PUBLISHED practice, in course order (stage, then practice), that
 * they have not completed. The same curriculum the card's counts read, so a
 * "next" is always one of the practices counted.
 */
export interface JourneyNextPractice {
  contentId: string;
  /** Null for an unslugged piece; link by `contentId` then. */
  slug: string | null;
  title: string;
  contentType: PracticeContentType;
  /** Length of its media, or null (written, or never probed). */
  durationSeconds: number | null;
  stageId: string;
  stageName: string;
  /** 1-based position of its stage among the portal's stages ("Stage II"). */
  stageNumber: number;
}

/**
 * The journey's SELL MEDIA — the six media refs the sales page's `hero`,
 * `introVideo`, `reel` and `guide` sections resolve their primary content from,
 * plus the still cover (Codex-eqh0z). All seven are creator-owned and
 * independently clearable.
 *
 * Every id here is a `media_items` ref (they reuse the transcoding pipeline;
 * SPEC §10). The cover is NOT — `media_items` is CHECK-constrained to
 * ('video','audio'), so a still image cannot live there; it is an R2 key on
 * `courses`, resolved to a CDN URL here.
 *
 * `heroMediaId` / `signatureMediaId` are contract amendment A27 (Codex-wqxv4).
 * Because of that same video/audio CHECK, the STILL each names is the picked
 * item's `thumbnailKey` — the identical resolution `guidePortraitMediaId` has
 * always used, projected by `getCourseSellPreview`'s `toStill`.
 */
export interface JourneySellMedia {
  /** The subject course these refs live on (`landing_pages.subjectId`). */
  courseId: string;
  /** 30s intro film — the `introVideo` section's clip. */
  introVideoMediaId: string | null;
  /** Practice reel — the `reel` section's clip. */
  previewVideoMediaId: string | null;
  /** The guide's talking-head clip. */
  guideVideoMediaId: string | null;
  /** The guide's portrait still (`courses.guide.portraitMediaId`). */
  guidePortraitMediaId: string | null;
  /**
   * The HERO still (`courses.heroMediaId`, A27) — the image `hero.full-bleed`
   * and `hero.poster` are named after. Before A27 there was no hero image slot
   * at all, so `hero.split` rendered a synthetic radial-gradient plate and the
   * `media` design axis had nothing to act on in the page's loudest section.
   */
  heroMediaId: string | null;
  /**
   * The retired "Signature film" (`courses.signatureMediaId`, A27): loaded and
   * saved so nothing picked is lost, never read for the sign-off
   * (Codex-61zsk.47). The signature is `signatureImageUrl`'s upload.
   */
  signatureMediaId: string | null;
  /** Cover CDN URL (`md.webp`), or null when no cover is uploaded. */
  coverImageUrl: string | null;
  /**
   * The stored key of that cover, for the studio alone: drawings are sent with
   * the key of the cover they were drawn from. OPTIONAL-additive.
   */
  coverKey?: string | null;
  /** The cover drawn as an engraving ({@link CoverEngraving}). OPTIONAL-additive. */
  coverEngraving?: CoverEngraving | null;
  /**
   * UPLOADED hero-image CDN URL (`courses.heroImageKey` → `lg.webp`), or null
   * when the creator has uploaded no hero image (Codex-490z7, A32).
   *
   * `lg`, not `md` like the cover: a cover fills a card, a hero paints edge to
   * edge.
   *
   * This is the UPLOAD ONLY — deliberately NOT A32's public fallback chain. The
   * builder panel's Replace / Remove affordances act on the uploaded file, so if
   * this resolved a video's poster frame too, the panel would offer a "Remove"
   * that removes nothing. `CourseSellPreview.heroImageUrl` owns the chain.
   *
   * OPTIONAL-additive (like {@link CourseSellPreview.heroImageUrl}): a worker
   * deployment predating A32 simply omits the key, and the panel renders its
   * empty state rather than crashing on a missing field.
   */
  heroImageUrl?: string | null;
  /**
   * UPLOADED signature-image CDN URL (`courses.signatureImageKey` → `md.webp`),
   * or null when the creator has uploaded no signature (Codex-wqxv4's named-slot
   * half).
   *
   * `md`, not `lg` like the hero and not `sm`: the letter paints the mark at a
   * height derived from the heading size, so a wide signature lands around
   * 200–400 CSS px — see `ImageProcessingService.processCourseSignature`.
   *
   * The UPLOAD ONLY, for the identical reason as {@link heroImageUrl}: the
   * panel's Replace / Remove act on the uploaded file, so a value that could also
   * be a video's poster frame would offer a Remove that removes nothing.
   * Publicly the signature is this upload too (`CourseSellPreview.signatureUrl`).
   *
   * OPTIONAL-additive, same deployment-skew reason as the two above.
   */
  signatureImageUrl?: string | null;
  /** As {@link CourseSellPreview.guidePictureUrl}. OPTIONAL-additive. */
  guidePictureUrl?: string | null;
  /**
   * The media this space's pickers can offer whose film a visitor sees only as
   * the 30-second preview, because a content item that is anything but plainly
   * free uses it (owner P10). The panel says so under a film slot holding one.
   *
   * The set covers what the film pickers can hold: this course's film slots
   * and the viewer's own library (what the picker lists), so a film picked but
   * not yet saved is named too. Read once with the panel. The paid-use test is
   * the one the public stream applies (`paidUse` in `@codex/access`
   * `sales-films.ts`), so the note and the page agree.
   *
   * OPTIONAL-additive: an older worker omits it, and no note shows. The write's
   * echo omits it too; the panel keeps what it read.
   */
  previewOnlyMediaIds?: string[];
  /**
   * The items in the offered slots (intro, reel, guide video, hero, guide
   * portrait) whose media was DELETED (Codex-6sbn1). The slot keeps its id, so
   * a restore heals it, and a save that sends it back unchanged goes through;
   * this only labels it, so the panel can say "Media missing" rather than
   * mistake it for another member's item. Named by title: the route is the
   * org's owners' and admins' only. The retired signature film is left out.
   *
   * OPTIONAL-additive: an older worker omits it. The read and the write's echo
   * both carry it.
   */
  missingMedia?: { id: string; title: string }[];
}

/**
 * A journey the CURRENT USER is enrolled in (Codex-oi2w4 — the library "Your
 * journeys" shelf + "Jump back in" continue rail). The discovery card plus the
 * user's progress rollup and status. Per-user: the route reads `userId` from the
 * session, never the client. Its counts, `practiceCount` included, are of the
 * practices on their path: a practice taken down after it was out stays there
 * for somebody in the portal, while the public card counts what is out today.
 */
export interface EnrolledJourneyCard extends JourneyCardView {
  /** Completed practices (from `practice_completions`) for this user. */
  completedPractices: number;
  /** Every practice on their path; the same number as `practiceCount`. */
  totalPractices: number;
  /** 0–100, integer; 0 when there are no practices on it yet. */
  percent: number;
  status: JourneyProgressStatus;
  enrolledAt: string;
  lastActivityAt: string | null;
  /**
   * The day they finished (drives the `completed` status). It stays when
   * practices are added, so there can be one still to do.
   */
  completedAt: string | null;
  /**
   * What this person does next here, or null when every practice on the path
   * is done or there are none (Codex-4mxee.3.4). OPTIONAL-additive: an older
   * worker omits it.
   */
  nextPractice?: JourneyNextPractice | null;
  /**
   * May they go in now? False for one they were in whose membership or plan
   * has ended: it stays on the shelf with their progress, and says so. Only
   * when the paths were asked for; absent from an older worker too.
   */
  open?: boolean;
  /**
   * Its stages and their ticks, as its own page reads them
   * ({@link CourseDashboardData}); null when it is closed to them. Only when
   * the paths were asked for.
   */
  path?: Pick<CourseDashboardData, 'stages' | 'completions'> | null;
  /**
   * With `open` false: an open payment dispute holds back the grant that let
   * them in ({@link EnrolledCourseSummary.disputeHold}), or null when none
   * does. Offer a price or a plan for a closed portal only when this is null:
   * absent, it is not known. Only when the paths were asked for.
   */
  disputeHold?: EnrolledCourseSummary['disputeHold'];
}

/**
 * The practices in one published portal, by name, in the order of its path:
 * what Search finds a portal by. The names its sales page shows to anyone.
 */
export interface PortalPracticeNames {
  pageId: string;
  practices: string[];
}

/** Public sales/landing page envelope (SSR shell+stream). No `canView` on the shell. */
export interface JourneyCoursePage {
  page: JourneyPageRecord;
  course: JourneyCourseView;
  stages: JourneyStageView[];
  testimonials: JourneyTestimonialView[];
  /**
   * Its creator took it off sale, and its page says so: nothing on it sells,
   * and it is in no list. Left out of one that is on sale.
   */
  offSale?: true;
  /**
   * What its page is drawn from once it was published from the portal maker. Then
   * `page.sections`, `testimonials` and the course's `kicker`, its old page's,
   * are empty. Left out until then.
   */
  maker?: VisitorPortal;
  /**
   * The CDN base a page-kit block resolves a page-image `ImageRef` against
   * (`resolvePageImageUrl`, contract amendment A3 of
   * `docs/design/landing-builder/01-contract.md`, Codex-61zsk.10/.6) — the
   * SAME env-owned `R2_PUBLIC_URL_BASE` {@link JourneyCourseView.coverImageUrl}
   * and {@link JourneyCourseView.heroImageUrl} already resolve against,
   * echoed here so the web never needs its own copy of the value. Null with
   * no configured base.
   *
   * OPTIONAL-additive: an older worker deployment omits it and every
   * page-image block renders its designed empty state.
   */
  mediaBaseUrl?: string | null;
}

/**
 * One public preview clip (SPEC §10). The sales page shows the existing 30s
 * `preview.m3u8` — resolved from `mediaItems.hlsPreviewKey` to a public CDN URL,
 * NO signing, NO `canView` (HARDENING §E course-sell row). Structurally mirrors
 * the FE `PreviewMedia` (`$lib/page-builder/render`).
 */
export interface CourseSellPreviewClip {
  /** HLS manifest URL for the 30s public preview clip. */
  playlistUrl: string;
  /** Optional decorative poster shown before play. */
  posterUrl: string | null;
  /**
   * The whole media's length (seconds), advisory. What the preview plays is
   * `previewSeconds`.
   */
  durationSeconds: number | null;
  /**
   * The FULL film may be asked for (owner P10, "Full film unless it's paid"):
   * the media is ready, and no content item that is anything but plainly free
   * uses it. A press then asks `GET /api/access/courses/:courseId/films/:film/stream`,
   * which re-checks and mints a 10-minute signed stream. ADVISORY: a UI hint
   * only, never the gate. Set on the three films a press can ask for (`intro`,
   * `reel`, `guideClip`); the hero's loop never carries it.
   *
   * OPTIONAL-additive: an older worker deployment omits it, and every film
   * stays the preview.
   */
  fullFilm?: boolean;
  /**
   * What the media is, so the page can say "watch" or "listen" and give an
   * audio clip its listening card (Codex-61zsk.73).
   *
   * OPTIONAL-additive: an older worker deployment omits it, and the page
   * names no kind.
   */
  mediaType?: 'video' | 'audio';
  /**
   * How long the public preview runs, as the transcoder cuts it: from a
   * tenth of the way in, for up to 30 seconds (`previewLength`). Null when
   * the media's length is unknown.
   *
   * OPTIONAL-additive: an older worker deployment omits it, and a clip that
   * plays its preview says no length.
   */
  previewSeconds?: number | null;
}

/**
 * The STREAMED sell-preview payload of the sales page: the public intro-film and
 * reel clips. Either clip is null when the course has no such media (or its
 * preview has not transcoded). Mirrors the FE `SellPreview`.
 */
export interface CourseSellPreview {
  /** The intro-film clip (the `introVideo` section → `courses.introVideoMediaId`). */
  intro: CourseSellPreviewClip | null;
  /** The practice-preview clip (the `reel` section → `courses.previewVideoMediaId`). */
  reel: CourseSellPreviewClip | null;
  /**
   * The guide's PORTRAIT still — a public CDN URL resolved from the thumbnail of
   * `courses.guide.portraitMediaId` (contract amendment A15).
   *
   * Why it lands here rather than on {@link JourneyCourseView}: this is the
   * media-resolution payload, media ids already resolve to public CDN URLs in
   * exactly one place (`getCourseSellPreview`), and a portrait is not SEO-critical
   * so it belongs off the awaited critical path. Before this the builder's
   * portrait picker wrote `guide.portraitMediaId` and NOTHING public read it, so
   * the guide section could only ever render its letter monogram.
   *
   * OPTIONAL-additive (like `PageBuilderState.seo`): an older worker deployment
   * simply omits it, and the section falls back to the monogram.
   */
  guidePortraitUrl?: string | null;
  /**
   * The guide's talking-head clip (→ `courses.guideVideoMediaId`) — the second
   * builder-written, publicly-unread media slot A15 closes. Resolved through the
   * SAME public `hlsPreviewKey` path as `intro`/`reel`; null when the course has
   * no guide video or its preview has not transcoded.
   */
  guideClip?: CourseSellPreviewClip | null;
  /**
   * The HERO still — a public CDN URL, resolved down A32's FALLBACK CHAIN
   * (contract amendments A27 · Codex-wqxv4, and A32 · Codex-490z7):
   *
   *   `courses.heroImageKey` (an uploaded image, `lg.webp`)
   *     ?? `courses.heroMediaId`'s poster frame (that item's `thumbnailKey`)
   *       ?? nothing — the section draws its synthetic plate
   *
   * ORDERED, not merely additive. An uploaded image is an explicit creator
   * choice; a poster frame is a by-product of transcoding, so the choice wins.
   *
   * THIS FIELD IS THE SEAM, and it is why A32 needed no change above this line: a
   * section consumes `heroImageUrl` without knowing which link produced it. The
   * second link exists because `media_items` is CHECK-constrained to
   * ('video','audio') — so before A32 the only "hero image" reachable was a
   * video's poster, which is exactly the gap A32 closes without removing.
   *
   * This is what makes the `media` design axis (`bleed`/`frame`/`mask`/`inset`)
   * mean something on the hero — before A27, every hero composition had only a
   * synthetic gradient plate to draw.
   *
   * OPTIONAL-additive (like {@link CourseSellPreview.guidePortraitUrl}): an older
   * worker deployment omits it and the hero falls back to its synthetic plate.
   */
  heroImageUrl?: string | null;
  /**
   * The HERO clip — the SAME `courses.heroMediaId` item as {@link
   * CourseSellPreview.heroImageUrl}, resolved through `toClip` instead of
   * `toStill` so the hero can PLAY it rather than only draw its poster frame.
   *
   * Until this field the manifest was discarded at the projection boundary: a
   * creator uploaded a video, `toStill` reduced it to its `thumbnailKey`, and the
   * hero had no way to reach the playable preview it already had. `heroImageUrl`
   * stays for the still-only modes and as the poster for the playing ones, so the
   * two are complements, not alternatives.
   *
   * Null when the course has no hero media or its preview has not transcoded —
   * the same condition `intro`/`reel`/`guideClip` use.
   *
   * OPTIONAL-additive (like {@link CourseSellPreview.guidePortraitUrl}): an older
   * worker deployment omits it and the hero falls back to the still, then to its
   * synthetic plate.
   */
  heroClip?: CourseSellPreviewClip | null;
  /**
   * The guide's SIGNATURE mark — a public CDN URL, or null when there is none,
   * which leaves `guide.letter` signed with the typeset name alone.
   *
   * The UPLOADED mark only (`signatureImageKey`, a PNG/JPEG/WebP, `md.webp`;
   * Codex-61zsk.47). `media_items` is CHECK-constrained to ('video','audio'), so
   * the only signature A27's `signatureMediaId` could express was a frame of a
   * FILM of a signature, and the sign-off drew that photo where a mark belongs.
   * It used to stand in when nothing was uploaded; it no longer does, and the
   * column keeps what was picked, unread.
   */
  signatureUrl?: string | null;
  /**
   * The guide's photograph, uploaded, or null. `guidePortraitUrl` is a frame of
   * a film of theirs; a page that wants a photograph draws this one and falls
   * back as it likes. OPTIONAL-additive.
   */
  guidePictureUrl?: string | null;
}
