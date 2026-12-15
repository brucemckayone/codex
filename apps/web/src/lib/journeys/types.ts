/**
 * Journey member-surface view types (Codex-2pryk · WP-4).
 *
 * The shapes the course DASHBOARD and IN-COURSE PLAYER consume. These are the
 * FE-facing projections of the WP-1 schema (`courses`, `course_stages`,
 * `stage_practices`, `course_enrollments`, `practice_completions`) — NOT the raw
 * Drizzle rows. The Round-D seam (`$lib/server/journeys/round-d-seam.ts`)
 * produces them; the real `@codex/access` API will return the same shapes when
 * the web→worker plumbing lands, so the UI never changes.
 *
 * Universal module (no server-only imports) so both the server seam and the
 * client components / progress store can import it.
 */

/**
 * Practice content type (SPEC §14.3). Drives the D-E completion boundary:
 *   - `video` / `audio` → completion AUTO-writes on genuine 100% finish.
 *   - `written`         → completion is an EXPLICIT "Mark complete" action.
 * Mirrors `content.contentType` (`'video' | 'audio' | 'written'`).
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
 * The PUBLISHED course(s) that include a content item as a practice — the
 * standalone content page's journey cross-link (Codex-2pryk.3.10, F19/F20).
 * FE mirror of `@codex/shared-types`' `ContentCourseLinks` (must stay equal).
 * `courses` is empty when the item belongs to no published course (the
 * cross-link is then omitted); the FE renders the primary (first) course.
 */
export interface ContentCourseLinks {
  courses: ContentCourseLink[];
}

/**
 * One published course a piece is in, with its cover and the piece's place
 * in it (Codex-4mxee.9). FE mirror of `@codex/shared-types`'
 * `ContentCourseLink` (must stay equal): counted as the course's public page
 * counts its curriculum, so a draft practice or a deleted stage never moves
 * `position` or `total`. `stage` and `position` are null when the piece is
 * not itself a published practice there.
 */
export interface ContentCourseLink extends JourneyCourseSummary {
  coverImageUrl: string | null;
  stage: { number: number; name: string } | null;
  position: number | null;
  total: number;
  /** One-off price in pence, as the portal card shows it; null when not sold alone. */
  priceCents: number | null;
  /** The tiers that include the course; what it takes, never whether it is open to you. */
  includedInTierIds: string[];
}

/**
 * A published course as it surfaces in DISCOVERY — the /explore "Journeys" rail
 * (SPEC §8.5). The minimal PUBLIC card projection: cover chrome (kicker + title
 * + tagline), a price/access badge, and the slug to link the sales page. No
 * curriculum, no entitlement — fully public. Structurally identical to the
 * `@codex/shared-types` `CourseCardSummary` the content-api serialises.
 */
export interface CourseCardSummary {
  id: string;
  /** Org-scoped COURSE slug — not the sales-page URL basis. */
  slug: string;
  title: string;
  /** Eyebrow line above the title, or null. */
  kicker: string | null;
  /** Short tagline / lede, or null. */
  lede: string | null;
  /** The guide's display name, or null. */
  guideName: string | null;
  /** One-off purchase price in GBP pence; null = not sold standalone. */
  priceCents: number | null;
  /**
   * The published landing page that SELLS this course, or null when none was
   * found. `/journeys/{slug}` resolves the PAGE slug, so link builders MUST
   * prefer these over `slug`/`id` (Codex-xzwl5).
   */
  pageId: string | null;
  /** Org-scoped PAGE slug — the sales-page URL basis. */
  pageSlug: string | null;
  /**
   * Public CDN URL for the course cover, or null when the creator has not
   * uploaded one. Never a raw R2 key. The rail card MUST render its typographic
   * fallback on null, with no layout shift (Codex-eqh0z).
   */
  coverImageUrl: string | null;
  /**
   * The world its creator chose (Codex-4mxee.10.1), from its sales page's
   * look; null or absent is Mist. OPTIONAL-additive.
   */
  world?: string | null;
  /**
   * Its cover carries its own lettering (Codex-4mxee.10.2), from its sales
   * page's design; absent is false. OPTIONAL-additive.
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
  sortOrder: number;
  practices: JourneyPractice[];
}

/** The current user's enrollment in a course (SPEC §11). */
export interface JourneyEnrollment {
  courseId: string;
  enrolledAt: string;
  lastActivityAt: string | null;
  /** Stamped when every required practice is complete. */
  completedAt: string | null;
}

/**
 * A completion the SERVER knows about — the `practice_completions` row, the
 * SOURCE OF TRUTH for course progress (SPEC §11 / D-E). Hydrated into the
 * progress store so live queries reflect server truth on first paint.
 */
export interface PracticeCompletionRecord {
  contentId: string;
  completedAt: string;
  source: CompletionSource;
}

/**
 * Everything the dashboard needs after the `canEnterCourse` gate passes:
 * enrollment, the ordered curriculum, and the server-known completions.
 */
export interface CourseDashboardData {
  course: JourneyCourseSummary;
  enrollment: JourneyEnrollment;
  stages: JourneyStage[];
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

/**
 * Everything the in-course player needs after `canEnterCourse` (+ `canView` for
 * the stream) pass. `streamingUrl` / `waveformUrl` are signed R2 URLs for media;
 * `null` for `written` practices (their body renders from `bodyHtml`).
 *
 * The PAGE shape, not the wire shape: the worker sends the body as stored and
 * `fetchInCoursePractice` renders it (Codex-woj7k). The wire form is
 * `InCoursePracticeResponse` in `$lib/server/api`.
 */
export interface InCoursePracticeData {
  course: JourneyCourseSummary;
  stage: { id: string; name: string };
  practice: JourneyPractice;
  /** Signed HLS URL — media only; null for written / when stream not viewable. */
  streamingUrl: string | null;
  waveformUrl: string | null;
  /** Rendered body HTML for `written` practices; null for media. */
  bodyHtml: string | null;
  /**
   * The practice has stored text that did not render (the render failed and
   * logged why). The pane says so, rather than "no written guidance", and
   * offers no Mark complete for text the learner never saw.
   */
  bodyUnavailable: boolean;
  /** Resume position for media (seconds). */
  initialProgressSeconds: number;
  /** The whole course sequence, for the playlist rail + prev/next. */
  playlist: PlaylistEntry[];
  /** Server-known completions across the course (hydrates the store). */
  completions: PracticeCompletionRecord[];
}

/**
 * Per-course progress rollup for the member library "Your journeys" shelf
 * (SPEC §8.4). The FE-facing twin of `@codex/shared-types`'
 * `EnrolledCourseProgress` — the SAME `practice_completions ⋈ stage_practices`
 * rollup the dashboard computes, summarised to a journey card's numbers.
 */
export interface EnrolledCourseProgress {
  done: number;
  total: number;
  /** Integer 0–100; `0` when the course has no practices. */
  percent: number;
  status: 'not-started' | 'in-progress' | 'completed';
  /** Most recent completion timestamp (ISO), or `null`. */
  lastCompletedAt: string | null;
  /** First incomplete practice in course order — the resume target; `null` when done/empty. */
  nextPracticeSlug: string | null;
  /** Title of {@link nextPracticeSlug} — the "Next · …" resume label. */
  nextPracticeTitle: string | null;
}

/**
 * The open payment dispute that holds back a reader's course (Codex-2hxff.60):
 * on the course purchase or on the course subscription. The kind only, never a
 * date. The worker sends it on the enrolled-course summary and on a refused
 * can-enter.
 */
export type CourseDisputeHold = 'purchase_dispute' | 'subscription_dispute';

/**
 * One enrolled course as the member LIBRARY "Your journeys" shelf reads it
 * (SPEC §8.4). FE-facing twin of `@codex/shared-types`' `EnrolledCourseSummary`
 * (the content-api serialises the structurally-identical shape). Strictly
 * scoped to `(user, org)` by the worker — never another user's enrollments.
 */
export interface EnrolledCourseSummary {
  course: {
    id: string;
    slug: string | null;
    title: string;
    organizationSlug: string | null;
    kicker: string | null;
    lede: string | null;
    guideName: string | null;
    /**
     * Public CDN URL for the course cover, or null when the creator has not
     * uploaded one (or the worker has no configured CDN base). Never a raw R2
     * key. Added by Codex-tnwnu: without it the library's journey cards were
     * structurally unable to render a photo, so they were the only journey
     * surface permanently stuck on the typographic fallback.
     */
    coverImageUrl: string | null;
  };
  enrollment: JourneyEnrollment;
  /** `course_enrollments.source` (e.g. `course_purchase`) → access badge. */
  enrollmentSource: string;
  progress: EnrolledCourseProgress;
  /**
   * Set while an open payment dispute on the course purchase or the course
   * subscription holds back this grant and nothing else opens the course
   * (Codex-2hxff.60): the shelf dims the card and labels it, exactly when the
   * course's lessons show the dispute notice. The kind only. `null` otherwise.
   */
  disputeHold: CourseDisputeHold | null;
}
