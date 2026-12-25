/**
 * The inside of a portal: going in, and moving from practice to practice
 * (Codex-4mxee.11.1).
 * The page's load brings your next practice's part and the one on screen; a
 * move to another asks for that one's part here, and the page keeps it for
 * the visit. The rest of the page (the path, the words, Mark as done) is
 * drawn at once from what the page already holds.
 *
 * A `command()`, not a `query()`: every call signs a fresh stream, which a
 * query's per-argument cache would hand back after it ran out, and a command
 * is a POST no shared cache keeps (a portal's practices are paid pages,
 * stored nowhere: Codex-hyz1c). The worker re-checks entry on every call and
 * derives the person from the forwarded session: `courseId` only says which
 * portal, and grants nothing.
 */
import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { command, getRequestEvent } from '$app/server';
import type { PortalEntry } from '$lib/journeys/types';
import {
  type InsidePracticePart,
  type InsideRead,
  readInsidePractice,
} from '$lib/server/journeys/inside-reads';
import { logReadFailure } from '$lib/server/read-failure';
import { requestApi } from '$lib/server/request-reads';
import { type WhyNot, whyNot } from './why-not';

const insidePracticeSchema = z.object({
  courseId: z.string().uuid(),
  practice: z.string().min(1).max(200),
});

export const readPracticeInside = command(
  insidePracticeSchema,
  async ({ courseId, practice }): Promise<InsideRead<InsidePracticePart>> => {
    const event = getRequestEvent();
    if (!event.locals.user) error(401, 'Sign in to open this practice');
    return readInsidePractice(event, courseId, practice);
  }
);

/** `closed` also stands for a portal that is not there: the worker says no more. */
export type PortalEntryAnswer =
  | ({ ok: true } & PortalEntry)
  | { ok: false; why: WhyNot };

/**
 * Somebody goes into a portal: the first time writes them down in it, and one
 * they had finished without a tick gets its day. The worker asks whether it is
 * open to them before it writes. A page calls `goIn`
 * (`$lib/portals/inside/entry`), which asks only when there is something to
 * write.
 */
export const enterPortal = command(
  z.object({ courseId: z.string().uuid() }),
  async ({ courseId }): Promise<PortalEntryAnswer> => {
    const event = getRequestEvent();
    if (!event.locals.user) return { ok: false, why: 'signedOut' };
    try {
      const entry = await requestApi(event).access.enterPortal(courseId);
      return { ok: true, ...entry };
    } catch (err) {
      const why = whyNot(err);
      if (why === 'failed') {
        logReadFailure('Inside: going in was not written', { courseId }, err);
      }
      return { ok: false, why };
    }
  }
);
