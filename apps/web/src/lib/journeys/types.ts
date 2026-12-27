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
import type { CoverEngraving } from '@codex/shared-types';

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
  /** That cover drawn as an engraving, or null. OPTIONAL-additive. */
  coverEngraving?: CoverEngraving | null;
  stage: { number: number; name: string } | null;
  position: number | null;
  total: number;
  /** One-off price in pence, as the portal card shows it; null when not sold alone. */
  priceCents: number | null;
  /** The tiers that include the course; what it takes, never whether it is open to you. */
  includedInTierIds: string[];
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
 * SOURCE OF TRUTH for course progress (SPEC §11 / D-E). Hydrated into the
 * progress store so live queries reflect server truth on first paint.
 */
export interface PracticeCompletionRecord {
  contentId: string;
  completedAt: string;
  source: CompletionSource;
}

/** What ticking a practice off answers. An older worker sends neither field. */
export interface PracticeTick extends PracticeCompletionRecord {
  /** False for a repeat: it was ticked already, here or on another device. */
  first?: boolean;
  /** The portals this tick has just finished: none for a repeat. */
  finished?: FinishedPortal[];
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
  /** For the team, or a film not ready to play: no text and no stream. */
  shut?: 'team' | 'notReady' | null;
  /** The piece's description, as stored; an older worker omits it. */
  description?: string | null;
  /** The live topics of its own space it is in; an older worker omits it. */
  topics?: { name: string; slug: string }[];
  /**
   * The practice has stored text that did not render (the render failed and
   * logged why). The pane says so, rather than "no written guidance", and
   * offers no Mark complete for text the learner never saw.
   */
  bodyUnavailable: boolean;
  /** Resume position for media (seconds). */
  initialProgressSeconds: number;
  /** How often they started it again; an older worker omits it. */
  restarts?: number;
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
 * What `paths` adds to each card of the enrolled list (`listEnrolledJourneys`):
 * whether it is open to them now, and then its stages and their
 * ticks, as its own page reads them. Null when it is closed to them; absent
 * when not asked for, and from an older worker.
 */
export interface PortalOnTheShelf {
  open?: boolean;
  path?: Pick<CourseDashboardData, 'stages' | 'completions'> | null;
}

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
    /** That cover drawn as an engraving, or null. OPTIONAL-additive. */
    coverEngraving?: CoverEngraving | null;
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
  disputeHold?: CourseDisputeHold | null;
  /**
   * May they go in now? False once the membership or the plan that let them in
   * has ended: the card stays, with their progress. An older worker omits it:
   * claim nothing.
   */
  open?: boolean;
  /** The way back in: its price, and the plans that include it. */
  priceCents?: number | null;
  includedInTierIds?: string[];
}
