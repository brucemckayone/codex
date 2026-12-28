/**
 * Journey remote-function CONTRACTS (Codex-2pryk.2.1 · WP-0).
 *
 * The frozen signatures + return types for the SvelteKit remote functions that
 * feed the journey surfaces (HARDENING §G item d). WP-3/4/5/7 IMPLEMENT these as
 * `query()` / `command()` in apps/web `*.remote.ts` files (mirroring
 * `$lib/remote/library.remote.ts`); until then FE surfaces mock against these
 * shapes and BE knows what to produce.
 *
 * These are READ-MODEL ENVELOPES. The load-bearing, frozen parts are the
 * function names, their params, the top-level return shape, and the access
 * fields (`canView`/`canEnterCourse`, `via`). The nested presentational fields
 * are grounded in the prototype (`docs/design/course-journeys/prototype/`) +
 * FRONTEND-MAP §E and MAY be extended by WP-3/WP-4 as surfaces are built —
 * additive only.
 *
 * INERT + public-bundle safe: types only, no component imports — lives under
 * `$lib/page-builder` (CE-4 boundary gate scanned root).
 */
import type {
  CoverEngraving,
  PageBuilderState,
  PageStatus,
  VisitorPortal,
} from '@codex/shared-types';

// ── Shared read-model atoms ──────────────────────────────────────────────────

/**
 * The canonical access-source lexicon (pins the drift HARDENING §A flagged:
 * "members"/"via membership"/"subscribers"/"Included" collapse to ONE set mapped
 * to SPEC §6.1). This is the library's "why can I see this" signal.
 */
export type LibraryAccessSource =
  | 'free'
  | 'purchased'
  | 'included_in_tier'
  | 'part_of_course';

/** Practice/content kinds (`content.contentType`), presented per-type by surfaces. */
export type JourneyContentType = 'video' | 'audio' | 'written';

export interface JourneyPracticeView {
  contentId: string;
  slug: string | null;
  title: string;
  contentType: JourneyContentType;
  /** Flat practice index within the course (`stage.sortOrder` ⋈ `practice.sortOrder`). */
  sortOrder: number;
  /**
   * The practice's length in seconds, from its media item: null for a written
   * practice or media whose duration was never probed. OPTIONAL-additive: an
   * older worker deployment omits it and the curriculum names the kind alone.
   */
  durationSeconds?: number | null;
  /**
   * The practice's picture as a full CDN URL (the `lg` variant): the creator's
   * own thumbnail, else its film's frame, else null (Codex-61zsk.52).
   * OPTIONAL-additive: an older worker omits it and a card draws its tile.
   */
  thumbnailUrl?: string | null;
  /** Completion — dashboard / in-course only; omitted on the public sales page. */
  completed?: boolean;
}

export interface JourneyStageView {
  id: string;
  name: string;
  gloss: string | null;
  sortOrder: number;
  practices: JourneyPracticeView[];
}

/**
 * STUDIO curriculum-editor mirror (Codex-03cwh) — the structural twin of the BE
 * `EditorPracticeView` (`@codex/shared-types`). A SUPERSET of
 * {@link JourneyPracticeView}: the editor inspector's media-slot needs the
 * linked content's picker metadata (title/type/thumbnail/publish status) the
 * public view omits, and the editor shows DRAFT-content practices too.
 */
export interface EditorPracticeView {
  contentId: string;
  slug: string | null;
  title: string;
  contentType: JourneyContentType;
  /** Publish status of the LINKED CONTENT (draft ⇒ not yet member-visible). */
  status: PageStatus;
  thumbnailUrl: string | null;
  /**
   * Runtime of the linked media; `null` for a written practice or unprobed media.
   * Feeds the builder map's "≈ N min in all" cue.
   */
  durationSeconds: number | null;
  /**
   * Whether a curriculum save would take this piece out of the public library:
   * the server's own rule, never worked out here. OPTIONAL-additive: left out,
   * nothing is said.
   */
  leavesLibrary?: boolean;
  sortOrder: number;
}

/** An ordered stage with its practice pool, as the studio editor reads it. */
export interface EditorStageView {
  id: string;
  name: string;
  gloss: string | null;
  /** Its longer words for the sales page, or null. OPTIONAL-additive. */
  about?: string | null;
  /** Its own picture for the sales page, or null. OPTIONAL-additive. */
  pictureUrl?: string | null;
  sortOrder: number;
  practices: EditorPracticeView[];
}

/** The full admin curriculum the studio editor loads for one course. */
export interface EditorCurriculum {
  courseId: string;
  /**
   * Whether anybody can join the portal now: it has a price, a plan on sale or
   * a membership that includes it. OPTIONAL-additive: left out, nothing is
   * claimed.
   */
  joinable?: boolean;
  /** As {@link JourneyPageRecord.inMaker}. */
  inMaker?: true;
  stages: EditorStageView[];
}

/**
 * One "Choose from your library" PICKER option (Codex-03cwh). A projection of
 * the org's existing content the editor can attach as a practice — sourced from
 * the reused content-list read, NOT a new endpoint. Shaped so a picked option
 * drops straight into an {@link EditorPracticeView} (by `contentId`).
 */
export interface CurriculumContentOption {
  contentId: string;
  title: string;
  contentType: JourneyContentType;
  /** Publish status — the picker flags drafts (attachable, but not yet live). */
  status: PageStatus;
  thumbnailUrl: string | null;
  /**
   * Whether a curriculum save would take this piece out of the public library:
   * the server's own rule, never worked out here. OPTIONAL-additive: left out,
   * nothing is said.
   */
  leavesLibrary?: boolean;
}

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
  /** That cover drawn as an engraving, or null. OPTIONAL-additive. */
  coverEngraving?: CoverEngraving | null;
  /**
   * UPLOADED hero-image CDN URL (`courses.heroImageKey` → `lg.webp`), null
   * when unset (Codex-490z7, A32). Rides the AWAITED envelope (Codex-61zsk.6
   * · WP-6) so the hero `<img>` is in the SSR HTML for LCP, instead of only
   * on the streamed `SellPreview.heroImageUrl`. UPLOAD ONLY — deliberately
   * not the streamed field's full poster-frame fallback chain; see
   * `@codex/shared-types` `JourneyCourseView.heroImageUrl` for the reasoning.
   * OPTIONAL-additive: an older worker omits it and the hero keeps reading
   * the streamed field.
   */
  heroImageUrl?: string | null;
  /**
   * Which films the streamed `sellPreview` can carry, known at first paint
   * (Codex-61zsk.40). ONE-SIDED: `false` means that film cannot arrive, so a
   * block draws without it from the first paint; `true` means it probably
   * will. See `@codex/shared-types` `JourneyFilmsAttached`. OPTIONAL-additive:
   * an older worker omits it and the blocks wait for the stream as before.
   */
  filmsAttached?: {
    /** The intro film, `sellPreview.intro`. */
    intro: boolean;
    /** The practice reel, `sellPreview.reel`. */
    reel: boolean;
    /** The hero's media item: `sellPreview.heroClip` and its poster still. */
    hero: boolean;
  };
}

export interface JourneyTestimonialView {
  id: string;
  quote: string;
  authorName: string;
  authorContext: string | null;
  sortOrder: number;
}

/** A persisted landing page = the editable {@link PageBuilderState} + its row identity. */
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
  /**
   * It was published from the portal maker, and is changed there from then on:
   * today's builder is refused, so it is never shown for this one.
   */
  inMaker?: true;
}

/** Progress rollup = `practice_completions ⋈ stage_practices`, scoped to the enrollment (§11). */
export interface JourneyProgress {
  completed: number;
  total: number;
  /** 0–100, integer. */
  pct: number;
}

// ── Return shapes, per surface ───────────────────────────────────────────────

/** Public sales/landing page (SSR shell+stream). No `canView` on the shell. */
export interface JourneyCoursePage {
  page: JourneyPageRecord;
  course: JourneyCourseView;
  stages: JourneyStageView[];
  testimonials: JourneyTestimonialView[];
  /**
   * The CDN base a page-kit block resolves a page-image `ImageRef` against
   * (`resolvePageImageUrl`, contract A3 · Codex-61zsk.10/.6) — the SAME
   * `R2_PUBLIC_URL_BASE` `course.coverImageUrl`/`heroImageUrl` resolve
   * against. Null with no configured base. OPTIONAL-additive.
   */
  mediaBaseUrl?: string | null;
  /** Its creator took it off sale: nothing on the page sells. */
  offSale?: true;
  /** There once it was published from the portal maker (`asPublished`). */
  maker?: VisitorPortal;
}

/** Studio home / index row, with `live` reporting rollups. */
export interface JourneyListItem {
  id: string;
  pageType: string;
  subjectType: string | null;
  slug: string;
  title: string;
  status: PageStatus;
  tagline: string | null;
  /** Course-only rollups — null for a plain landing page. */
  stageCount: number | null;
  practiceCount: number | null;
  enrolledCount: number | null;
  /** `live` provenance (purchases + subscriptions). */
  revenueCents: number | null;
  /**
   * Creator-flagged for the org homepage's "Editor's picks"
   * (`landing_pages.featured`). Present so the studio index's feature toggle can
   * render its CURRENT state — without it the control has to assume "off" and
   * would show an already-featured portal as un-featured.
   *
   * Orthogonal to `status`: the public read filters `status = PUBLISHED`
   * independently, so a featured DRAFT is stored intent with no public effect.
   */
  featured: boolean;
  updatedAt: string;
  /**
   * Public CDN URL for the subject course's cover (`courses.coverImageKey` →
   * `md.webp`), or null when there is no cover, no configured CDN base, or the
   * page has no subject course. Never a raw R2 key.
   *
   * The SAME variant {@link JourneyCardView.coverImageUrl} serves, deliberately:
   * the studio row's thumbnail is there so a creator can tell their portals apart
   * AND check the image a visitor will see, so the two must resolve one column to
   * one meaning. A studio-only variant would preview something the product never
   * renders.
   *
   * OPTIONAL-additive (like {@link JourneySellMedia.heroImageUrl}): apps/web and
   * the workers deploy separately, so a worker predating this field omits the key
   * and the row renders its typographic fallback tile rather than a broken
   * `<img>`. Readers therefore treat `undefined` as "no cover" (`?? null`).
   *
   * ── THIS TYPE HAS A TWIN, AND THE TWIN IS NOT CHECKED BY THE COMPILER ────────
   * `@codex/shared-types` `JourneyListItem` is the shape the content-api actually
   * serialises; this is the FE-frozen mirror the studio consumes, and nothing in
   * the build makes them agree (a BE package cannot import an apps/web `$lib`
   * type, which is why the pair exists — see the file header). A field added to
   * one and forgotten on the other is silent: the worker sends it and the FE
   * cannot see it, or the FE renders a key that never arrives.
   *
   * `studio/journeys/__tests__/journey-list-item-parity.test.ts` asserts
   * bidirectional assignability between the two under `pnpm typecheck`, so a
   * one-sided addition now fails the gate instead of shipping.
   */
  coverImageUrl?: string | null;
  /** That cover drawn as an engraving, or null. OPTIONAL-additive. */
  coverEngraving?: CoverEngraving | null;
  /** Published from the portal maker, which alone changes it. */
  inMaker?: true;
}

/**
 * Progress state of an enrolled journey (library shelf + continue rail).
 * FE mirror of `@codex/shared-types` `JourneyProgressStatus`.
 */
export type JourneyProgressStatus = 'not-started' | 'in-progress' | 'completed';

/**
 * A journey as a PUBLIC discovery card (Codex-oi2w4 — the org home "featured
 * journeys" rail + the Explore grid). FE mirror of `@codex/shared-types`
 * `JourneyCardView` (structurally identical by design). Fully public — no
 * per-user state.
 */
export interface JourneyCardView {
  pageId: string;
  /** Org-scoped landing-page slug → the public sell page (`/journeys/:slug`). */
  slug: string;
  title: string;
  kicker: string | null;
  tagline: string | null;
  courseId: string;
  courseSlug: string;
  /** One-off purchase price in GBP pence; null = membership-only. */
  priceCents: number | null;
  stageCount: number;
  /**
   * The live stages' names, in their order: exactly the stages `stageCount`
   * counts (Codex-4mxee.12). The Front draws them under its lead portal (H
   * `p.stages`). OPTIONAL-additive: absent from an older reader or a list
   * cached before it, and empty for a journey with no stages.
   */
  stageNames?: string[];
  practiceCount: number;
  featured: boolean;
  /**
   * Public CDN URL for the course cover, or null when the creator has not
   * uploaded one. Never a raw R2 key. `JourneyCard` MUST render its typographic
   * fallback on null, with no layout shift (Codex-eqh0z).
   */
  coverImageUrl: string | null;
  /**
   * That cover drawn as an engraving, for a paper ground and a dark one; null
   * until it has been, and then the photograph shows. OPTIONAL-additive: an
   * older worker omits it.
   */
  coverEngraving?: CoverEngraving | null;
  /**
   * The membership tiers that include this portal, as `@codex/shared-types`
   * has it (Codex-4mxee.3.4): what a card reads to say "Included with
   * membership" rather than a price. OPTIONAL-additive.
   */
  includedInTierIds?: string[];
  /**
   * The world its creator chose for the portal (Codex-4mxee.10.1): `mist`,
   * `depths`, `water` or `night`. Null or absent is Mist, the default.
   * OPTIONAL-additive: an older worker omits it.
   */
  world?: string | null;
  /**
   * Its cover carries its own lettering (`design.lettered`, Codex-4mxee.10.2).
   * Absent is false. OPTIONAL-additive: an older worker omits it.
   */
  lettered?: boolean;
}

/**
 * The journey's SELL MEDIA — the six media refs the sales page's `hero` /
 * `introVideo` / `reel` / `guide` sections resolve their primary content from,
 * plus the TWO uploaded stills: the card cover (Codex-eqh0z) and the hero image
 * (Codex-490z7, amendment A32). FE mirror of `@codex/shared-types`
 * `JourneySellMedia`.
 *
 * Every id is a `media_items` ref; neither uploaded still is (`media_items` is
 * CHECK-constrained to video/audio, so a still image cannot live there) — both
 * arrive already resolved to a CDN URL. `heroMediaId` / `signatureMediaId` are
 * contract amendment A27 (Codex-wqxv4). The hero resolves publicly to the picked
 * item's thumbnail, the same way the guide portrait does — which is exactly why
 * A32 had to add a real uploaded hero BESIDE `heroMediaId` rather than reuse it.
 * `signatureMediaId` is stored but never resolved: only an uploaded mark is a
 * signature (Codex-61zsk.47).
 */
export interface JourneySellMedia {
  courseId: string;
  introVideoMediaId: string | null;
  previewVideoMediaId: string | null;
  guideVideoMediaId: string | null;
  guidePortraitMediaId: string | null;
  heroMediaId: string | null;
  signatureMediaId: string | null;
  coverImageUrl: string | null;
  /**
   * That cover's stored key: drawings are sent with the key of the cover they
   * were drawn from. OPTIONAL-additive.
   */
  coverKey?: string | null;
  /** That cover drawn as an engraving, or null. OPTIONAL-additive. */
  coverEngraving?: CoverEngraving | null;
  /**
   * The UPLOADED hero image's CDN URL (`courses.heroImageKey` → `lg.webp`), or
   * null when none is uploaded (A32).
   *
   * The UPLOAD ONLY — never A32's public fallback chain. The builder panel's
   * Replace / Remove act on the uploaded file, so a value here that could also be
   * a hero video's poster frame would offer a Remove that removes nothing.
   *
   * OPTIONAL-additive: a worker deployment predating A32 omits the key entirely,
   * so every reader treats `undefined` as "no uploaded hero" (`?? null`).
   */
  heroImageUrl?: string | null;
  /** The guide's own photograph, uploaded, or null. OPTIONAL-additive. */
  guidePictureUrl?: string | null;
  /**
   * The UPLOADED signature-image CDN URL (`courses.signatureImageKey` → `md.webp`),
   * or null when the creator has uploaded none — `guide.letter`'s sign-off mark.
   *
   * Same contract as `heroImageUrl` above and for the same reasons: the UPLOAD
   * ONLY, never A32's public fallback chain, because the panel's Replace / Remove
   * act on the uploaded file and a value that could also be a media ref's poster
   * frame would offer a Remove that removes nothing.
   *
   * OPTIONAL-additive, and this one was OBSERVED rather than merely anticipated:
   * the running worker fleet omits BOTH this key and `heroImageUrl` outright, so a
   * reader must treat `undefined` as "none" — not as null.
   *
   * ADDED because its absence was a real compile error rather than a theoretical
   * gap: the sell-media store's save-echo could not read
   * `persisted.signatureImageUrl` (TS2339) while the shared-types twin already
   * declared it. That is precisely the drift this interface's own header warns
   * about — the twin is not checked by the compiler — and it is why the store also
   * carries a narrow local bridge type. That bridge is optional-only by design, so
   * it stays correct rather than becoming wrong now this field exists.
   */
  signatureImageUrl?: string | null;
  /**
   * The media whose film a visitor sees only as the 30s preview, because a
   * content item that is anything but plainly free uses it (owner P10). This
   * course's film slots and the viewer's own library (what the picker lists),
   * so the panel can say so the moment a film is picked. OPTIONAL-additive: an
   * older worker, and the write's echo, omit it.
   */
  previewOnlyMediaIds?: string[];
  /**
   * The slot media deleted from a library (Codex-6sbn1): the course keeps the
   * link, so a support restore heals it, and the panel says "Media missing"
   * with the title. The route is owner/admin only, so naming it is fine.
   * The read and the write's echo both carry it. OPTIONAL-additive: an older
   * worker omits it.
   */
  missingMedia?: { id: string; title: string }[];
}

/** One org tier the pricing panel offers as a way into the course. */
export interface JourneyTierOption {
  id: string;
  name: string;
  /** GBP pence. */
  priceMonthly: number;
  priceAnnual: number;
}

/**
 * The journey's AUTHORITATIVE monetisation state (Codex-2pryk.2.4.2) — read back
 * from the two tables that actually decide what a buyer can do, never from
 * `landing_pages.offer`.
 *
 * `subscription` mirrors the live `course_subscription_plans` row (null when the
 * subscription is not on sale, including when it has been withdrawn) and
 * `tierIds` mirrors `course_tier_access`. The pricing panel loads THIS as its
 * baseline, so an offer bag that disagrees with the product cannot survive a
 * round trip — the panel would immediately show the real state.
 *
 * The one-off price is deliberately absent: it lives on `courses.price_cents`,
 * which the page-save path already owns through `updateJourneyOffer`. Adding it
 * here would give one column two write paths.
 */
export interface JourneyMonetisation {
  courseId: string;
  subscription: { priceMonthly: number; priceAnnual: number } | null;
  tierIds: string[];
  /** Every live org tier, for the picker — not just the selected ones. */
  tierOptions: JourneyTierOption[];
}

/**
 * A journey the current user is enrolled in (Codex-oi2w4 — the library "Your
 * journeys" shelf + continue rail). FE mirror of `@codex/shared-types`
 * `EnrolledJourneyCard`. The discovery card + the user's progress rollup.
 */
export interface EnrolledJourneyCard extends JourneyCardView {
  completedPractices: number;
  totalPractices: number;
  /** 0–100, integer. */
  percent: number;
  status: JourneyProgressStatus;
  enrolledAt: string;
  lastActivityAt: string | null;
  completedAt: string | null;
}

/**
 * Member journey portal (non-SSR; the route's `+page.server.ts` runs the
 * `canEnterCourse` gate before this resolves — §6.4 / HARDENING §E).
 */
export interface JourneyDashboardData {
  course: JourneyCourseView;
  stages: JourneyStageView[];
  canEnterCourse: boolean;
  enrolledAt: string | null;
  lastActivityAt: string | null;
  progress: JourneyProgress;
}

/** One owned journey shelf entry (library grouped by course — §8.4 / §14.6). */
export interface JourneyLibraryCourse {
  course: JourneyCourseView;
  via: LibraryAccessSource;
  progress: JourneyProgress;
  canEnterCourse: boolean;
}

/** One owned standalone content item in the library. */
export interface JourneyLibraryContentItem {
  contentId: string;
  slug: string | null;
  title: string;
  contentType: JourneyContentType;
  via: LibraryAccessSource;
  /** Set for `part_of_course` items → the standalone page can offer "open in course". */
  courseSlug: string | null;
}

/** The user's journeys shelf + owned content, grouped by source. */
export interface JourneyLibrary {
  journeys: JourneyLibraryCourse[];
  content: JourneyLibraryContentItem[];
}

// ── Remote-function signature aliases ────────────────────────────────────────
// WP-3/4/5/7 implement these as query()/command() in apps/web `*.remote.ts`.
// The alias names the CONTRACT (params → resolved value); the wire wrapper
// (query/command) and Zod input schema are the implementer's concern.

/** Public sales page read (WP-3). Returns null when no published page matches. */
export type GetCoursePageQuery = (input: {
  slug: string;
}) => Promise<JourneyCoursePage | null>;

/** Member dashboard read (WP-4). Returns null when the course does not exist. */
export type GetCourseDashboardQuery = (input: {
  slug: string;
}) => Promise<JourneyDashboardData | null>;

/** Library shelf read (WP-4). Self-scoped to the session user; empty for guests. */
export type GetJourneyLibraryQuery = () => Promise<JourneyLibrary>;

/** Studio home list (WP-5), reactive off the org + a status filter. */
export type ListJourneysQuery = (input: {
  organizationId: string;
  status?: PageStatus;
}) => Promise<JourneyListItem[]>;

/** Load a page draft into the studio builder (WP-5). Null when not found. */
export type GetJourneyForBuilderQuery = (input: {
  id: string;
}) => Promise<JourneyPageRecord | null>;
