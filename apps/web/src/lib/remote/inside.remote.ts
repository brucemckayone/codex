/**
 * The inside of a portal, moving from practice to practice (Codex-4mxee.11.1).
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
import {
  type InsidePracticePart,
  type InsideRead,
  readInsidePractice,
} from '$lib/server/journeys/inside-reads';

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
