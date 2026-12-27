/**
 * The inside of a portal's reads (Codex-4mxee.11.1): one practice's own part
 * (its signed stream, or its reading's text, and where you were in it), and
 * what the page says about the portal beyond its path (who guides it, its
 * cover and world, what opens it, your other portals).
 *
 * Both are SECONDARY to the page's first paint: the load streams them, and
 * a move to another practice asks for one through `inside.remote.ts`. So
 * each answers a value either way, never a rejection: a failed read keeps
 * its box on the page and says so (`{ ok: false }`).
 *
 * server-only ($lib/server/*): a reading's stored body is rendered here and
 * never reaches the browser as stored.
 */
import { extractPlainText } from '@codex/validation/pure';
import type { InCoursePracticeData } from '$lib/journeys/types';
import type {
  InsideAbout,
  InsidePracticePart,
  InsideRead,
} from '$lib/portals/inside/types';
import type { createServerApi } from '$lib/server/api';
import {
  fetchInCoursePractice,
  resolveCanView,
  type SeamContext,
} from '$lib/server/journeys/round-d-seam';
import { logReadFailure } from '$lib/server/read-failure';

export type { InsideAbout, InsidePracticePart, InsideRead };

type Api = ReturnType<typeof createServerApi>;

/**
 * One practice's part. The stream is withheld when its own view check says
 * no (a member who can enter the portal keeps the page, never the stream),
 * as the old in-course player did.
 */
export async function readInsidePractice(
  ctx: SeamContext,
  courseId: string,
  practiceSlug: string
): Promise<InsideRead<InsidePracticePart>> {
  try {
    const data: InCoursePracticeData | null = await fetchInCoursePractice(
      ctx,
      '',
      courseId,
      practiceSlug
    );
    if (!data) return { ok: false };
    // Only an answered no withholds the stream: a check that failed is not a
    // no, so the part fails, and the page offers Try again.
    const shut = data.shut ?? null;
    let viewable = shut === null;
    if (viewable && data.practice.contentType !== 'written') {
      try {
        viewable = await resolveCanView(ctx, null, data.practice.contentId);
      } catch (err) {
        logReadFailure(
          'Inside: the view check was not read',
          { courseId, contentId: data.practice.contentId },
          err
        );
        return { ok: false };
      }
    }
    return {
      ok: true,
      value: {
        contentId: data.practice.contentId,
        streamingUrl: viewable ? data.streamingUrl : null,
        waveformUrl: viewable ? data.waveformUrl : null,
        bodyHtml: data.bodyHtml,
        bodyUnavailable: data.bodyUnavailable,
        shut,
        description: extractPlainText(data.description).trim() || null,
        topics: data.topics ?? [],
        initialProgressSeconds: data.initialProgressSeconds,
        restarts: data.restarts,
      },
    };
  } catch (err) {
    logReadFailure('Inside: a practice was not read', { courseId }, err);
    return { ok: false };
  }
}

/**
 * Who guides it, its cover and world, what opens it, and your other portals:
 * your portals here (the sidebar's own read) and the org's published ones
 * (KV-cached, public) for the world its creator chose.
 */
export async function readInsideAbout(
  api: Api,
  orgId: string,
  courseId: string
): Promise<InsideRead<InsideAbout>> {
  const [enrolled, published] = await Promise.all([
    api.access.listEnrolledCourses(orgId).catch((err: unknown) => {
      logReadFailure('Inside: your portals were not read', { orgId }, err);
      return null;
    }),
    api.access.listPublishedJourneys(orgId).catch((err: unknown) => {
      logReadFailure('Inside: the portals were not read', { orgId }, err);
      return null;
    }),
  ]);
  if (!enrolled && !published) return { ok: false };
  const mine = enrolled?.find((e) => e.course.id === courseId) ?? null;
  const card = published?.find((p) => p.courseId === courseId) ?? null;
  // The picture and its drawing from one row, so neither stands for another's.
  const pictured = mine?.course.coverImageUrl ? mine.course : card;
  return {
    ok: true,
    value: {
      guide: mine?.course.guideName ?? null,
      kicker: mine?.course.kicker ?? card?.kicker ?? null,
      cover: pictured?.coverImageUrl ?? null,
      engraving: pictured?.coverEngraving ?? null,
      world: card?.world ?? null,
      byMembership:
        (card?.includedInTierIds?.length ?? 0) > 0 &&
        mine?.enrollmentSource !== 'course_purchase',
      others: (enrolled ?? [])
        .filter((e) => e.course.id !== courseId && e.course.slug)
        .map((e) => ({
          slug: e.course.slug ?? e.course.id,
          title: e.course.title,
          done: e.progress.done,
          total: e.progress.total,
          status: e.progress.status,
        })),
    },
  };
}
