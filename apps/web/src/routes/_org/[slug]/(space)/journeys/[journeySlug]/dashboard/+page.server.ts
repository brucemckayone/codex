/**
 * The inside of a portal (Codex-4mxee.11.1, 11.2; prototype H round P8,
 * `kit/portalspace.js`): a page of its own, rendered on the server like every
 * other place. It replaces "Your journey" and the in-course player, whose
 * `ssr = false` showed an empty page for two seconds (perf session,
 * 2026-12-16: the place asked for at 138 ms, its answer at 2140).
 *
 * THE READS, in the order the first paint needs them:
 *  1. the org, through this request's own reads (`readPlaceOrg`), never
 *     `parent()`, which re-ran the org layout's six worker calls first;
 *  2. the portal by its slug;
 *  3. its dashboard: the path and your completions. It IS the gate: the
 *     worker answers null to anyone it would not let in, so no progress ever
 *     reaches someone it refuses, and it costs no separate can-enter call.
 *     Only an answered no goes to the sales page. A read with no answer says
 *     so here (503): it showed a price to somebody who had paid. That is no
 *     redirect, so the two pages cannot bounce a person between them.
 * Then, STREAMED (each answers a value, never a rejection; its box waits):
 *  - your next practice's part (its stream, where you were in it);
 *  - the practice on screen's part, when it is not your next;
 *  - who guides it, its cover and world, what opens it, your other portals.
 * One read is awaited past the dashboard: with nothing done yet, partway
 * through the first practice opens it there, else the home (H `landOf`).
 *
 * A portal's practices are paid pages: stored nowhere (`FRESH`, Codex-hyz1c).
 */
import { error, redirect } from '@sveltejs/kit';
import { ApiError } from '$lib/api/errors';
import { AT_HOME } from '$lib/portals/inside/address';
import {
  type InsidePath,
  type InsideView,
  insidePathOf,
  landOf,
  partOf,
} from '$lib/portals/inside/model';
import { CACHE_HEADERS } from '$lib/server/cache';
import {
  type InsidePracticePart,
  type InsideRead,
  readInsideAbout,
  readInsidePractice,
} from '$lib/server/journeys/inside-reads';
import { readPlaceOrg } from '$lib/server/org-place';
import { logReadFailure } from '$lib/server/read-failure';
import { buildContentUrl, buildJourneyUrl } from '$lib/utils/subdomain';
import * as m from '$paraglide/messages';
import type { PageServerLoad } from './$types';

/** The worker's own no: the session ended, not let in, not there. */
const REFUSED = new Set([401, 403, 404]);

/** The view the address names, or null for "where you are". */
function namedView(path: InsidePath, at: string | null): InsideView | null {
  if (!at) return null;
  const x =
    at === AT_HOME
      ? null
      : path.list.find((p) => p.slug === at || p.contentId === at);
  // A practice that is not on this path opens the home, never a stranger's page.
  return x ? { kind: 'practice', n: x.n } : { kind: 'home' };
}

export const load: PageServerLoad = async (event) => {
  const { params, url } = event;
  const { api, org, user } = await readPlaceOrg(event);

  const course = await api.access.courseBySlug(org.id, params.journeySlug);
  if (!course) error(404, 'Course not found');

  const salesUrl = buildJourneyUrl(
    url,
    {
      slug: params.journeySlug,
      id: course.id,
      organizationSlug: org.slug ?? null,
    },
    { surface: 'sales' }
  );
  if (!user) redirect(303, salesUrl);

  const at = url.searchParams.get('at');
  /** What a gate read answered: null is a no. No answer is never taken for one. */
  const answerOf = <T>(asked: Promise<T>, what: string): Promise<T | null> =>
    asked.catch((err: unknown) => {
      logReadFailure(what, { courseId: course.id }, err);
      if (ApiError.isApiError(err) && REFUSED.has(err.status)) return null;
      event.setHeaders(CACHE_HEADERS.FRESH);
      error(503, m.portal_not_opened());
    });

  const dashboard = await answerOf(
    api.access.courseDashboard(course.id),
    'Inside: the dashboard was not read'
  );
  if (!dashboard) {
    // A practice held back by a payment dispute keeps its notice on the
    // piece's own page, with no Buy or Subscribe (Codex-2hxff.60), as the
    // in-course player sent it.
    if (at && at !== AT_HOME) {
      const entry = await answerOf(
        api.access.courseEntry(course.id),
        'Inside: the payment hold was not read'
      );
      if (entry?.disputeHold) {
        redirect(
          303,
          buildContentUrl(url, {
            slug: at,
            id: at,
            organizationSlug: org.slug ?? null,
          })
        );
      }
    }
    redirect(303, salesUrl);
  }

  event.setHeaders(CACHE_HEADERS.FRESH);

  const path = insidePathOf(
    dashboard,
    new Set(dashboard.completions.map((c) => c.contentId))
  );
  const read = (n: number): Promise<InsideRead<InsidePracticePart>> => {
    const x = path.list[n];
    return readInsidePractice(event, course.id, x.slug ?? x.contentId);
  };
  const nextRead = path.next ? read(path.next.n) : null;

  let view = namedView(path, at);
  if (!view) {
    if (path.done === 0 && nextRead && path.next) {
      // Just bought, or partway through the very first practice (H landOf).
      const first = await nextRead;
      view = landOf(
        path,
        first.ok ? partOf(path, first.value.initialProgressSeconds) : null
      );
    } else {
      view = landOf(path, null);
    }
  }
  const viewRead =
    view.kind === 'practice' && view.n !== path.next?.n ? read(view.n) : null;

  return {
    course: {
      id: course.id,
      slug: course.slug ?? params.journeySlug,
      title: dashboard.course.title || course.title,
      lede: dashboard.course.lede ?? course.lede ?? null,
    },
    dashboard,
    view,
    nextRead,
    viewRead,
    about: readInsideAbout(api, org.id, course.id).catch(
      (): InsideRead<never> => ({ ok: false })
    ),
    now: new Date().toISOString(),
  };
};
