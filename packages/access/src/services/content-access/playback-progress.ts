/**
 * Playback-progress read/write for ContentAccessService.
 *
 * Extracted from ContentAccessService (Codex-2pryk.1.1) — behaviour-preserving.
 */

import { VIDEO_PROGRESS } from '@codex/constants';
import type { DatabaseClient } from '@codex/database';
import { content, videoPlayback } from '@codex/database/schema';
import type { ObservabilityClient } from '@codex/observability';
import {
  ConflictError,
  ForbiddenError,
  InternalServiceError,
  NotFoundError,
} from '@codex/service-errors';
import type {
  GetPlaybackProgressInput,
  SavePlaybackProgressInput,
  UnfinishPlaybackInput,
} from '@codex/validation';
import { and, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import type { UpdatePlaybackProgressResponse } from '../../types';
import type { AccessRevocation } from '../access-revocation';
import { touchPortalActivity } from '../portal-activity';

/**
 * Save playback progress (upsert pattern).
 *
 * Access gate (MANDATORY — see docs/payments/access.md, "Playback progress"):
 *   1. Resolve content's organizationId.
 *   2. If `AccessRevocation.isRevoked(userId, orgId)` returns a revocation,
 *      throw `ForbiddenError('Access revoked', { reason })`. This closes
 *      the window where a cancelled/refunded user continues to POST
 *      heartbeats and accidentally restores "continue watching" entries
 *      after their subscription ends.
 *   3. If `checkAccess(userId, contentId)` is false, throw
 *      `ForbiddenError('No active access for this content')`.
 *   4. Only then run the upsert.
 *
 * What is kept (`restarts`): a place only ever moves forward, so a save that
 * arrives late can't send somebody back. After they start a piece again that
 * is not enough: a laptop that was offline still holds minute 8, and sends it
 * when it wakes. So the row counts its restarts, the browser sends the count
 * it knows, and a save from an earlier run is not kept. The answer says where
 * the piece really is. The count is compared in the upsert itself, so a
 * restart landing between the two can't be missed. A count and not a time,
 * because phones' clocks are wrong.
 *
 * The two checks are independent — either can reject. Revocation is checked
 * first because it's a cheap KV read and catches the common case (webhook just
 * fired, DB subscription row may still look ACTIVE for up to 30s of replication
 * lag) without any DB round-trip.
 *
 * @throws {ForbiddenError} Access revoked, or user lacks access to content
 */
export async function savePlaybackProgress(
  deps: {
    db: DatabaseClient;
    obs: ObservabilityClient;
    revocation: AccessRevocation | undefined;
    checkAccess: (userId: string, contentId: string) => Promise<boolean>;
  },
  userId: string,
  input: SavePlaybackProgressInput
): Promise<UpdatePlaybackProgressResponse> {
  const { db, obs, revocation, checkAccess } = deps;

  // ── Access gate ────────────────────────────────────────────────────
  // (1) KV revocation check — if revocation helper is wired, fetch the
  // content's orgId and check the block list before doing any DB writes.
  // The orgId lookup uses `db` (the per-request client) and reads
  // only the two columns the check needs.
  if (revocation) {
    const contentRow = await db.query.content.findFirst({
      where: and(eq(content.id, input.contentId), isNull(content.deletedAt)),
      columns: { organizationId: true },
    });

    // Personal content (no organizationId) can't be revoked at the org
    // scope; fall through to the DB-level access check below.
    const orgId = contentRow?.organizationId ?? null;
    if (orgId) {
      const revoked = await revocation.isRevoked(userId, orgId);
      if (revoked) {
        obs.warn('savePlaybackProgress blocked — access revoked', {
          userId,
          contentId: input.contentId,
          organizationId: orgId,
          reason: revoked.reason,
        });
        throw new ForbiddenError('Access revoked', {
          reason: revoked.reason,
          contentId: input.contentId,
          organizationId: orgId,
        });
      }
    }
  }

  // (2) DB-level access check — covers cancelled subscriptions, expired
  // periods, content the user never had access to in the first place,
  // and any path the revocation list doesn't cover (e.g. personal content).
  const hasAccess = await checkAccess(userId, input.contentId);
  if (!hasAccess) {
    obs.warn('savePlaybackProgress blocked — no active access', {
      userId,
      contentId: input.contentId,
    });
    throw new ForbiddenError('No active access for this content', {
      contentId: input.contentId,
    });
  }

  // Auto-complete if watched >= completion threshold
  const completionThreshold =
    input.durationSeconds * VIDEO_PROGRESS.COMPLETION_THRESHOLD;
  const isCompleted = input.positionSeconds >= completionThreshold;

  obs.info('Saving playback progress', {
    userId,
    contentId: input.contentId,
    positionSeconds: input.positionSeconds,
    durationSeconds: input.durationSeconds,
    completed: isCompleted,
  });

  // Upsert using unique constraint with optimistic concurrency control
  // Only update if new position is greater (prevents backwards seeking overwrites)
  //
  // Alongside it, not after: a save in a portal's practice is activity in that
  // portal for the person (Codex-zuied), one UPDATE that matches nothing for a
  // piece in no portal of theirs, so it adds no wait. Settled apart: the stamp
  // only orders their portals, so its failure is logged and the save stands. A
  // save that is not kept stamps it too: the device it came from is in use.
  const [saved, stamped] = await Promise.allSettled([
    db
      .insert(videoPlayback)
      .values({
        userId,
        contentId: input.contentId,
        positionSeconds: input.positionSeconds,
        durationSeconds: input.durationSeconds,
        completed: isCompleted || input.completed,
      })
      .onConflictDoUpdate({
        target: [videoPlayback.userId, videoPlayback.contentId],
        set: {
          positionSeconds: sql`GREATEST(${videoPlayback.positionSeconds}, ${input.positionSeconds})`,
          durationSeconds: input.durationSeconds,
          completed: sql`${videoPlayback.completed} OR ${isCompleted || input.completed}`,
          // Playing it again brings it back to Continue (Codex-4mxee.3.3).
          dismissedAt: null,
          updatedAt: new Date(),
        },
        setWhere:
          input.restarts === undefined
            ? undefined
            : lte(videoPlayback.restarts, input.restarts),
      })
      // Bare, as in `dismissFromContinue`. No row: it is there, and was not
      // written, so this save is from before the last restart.
      .returning(),
    touchPortalActivity(db, userId, input.contentId),
  ]);
  if (stamped.status === 'rejected') {
    obs.error('Portal activity stamp failed', {
      userId,
      contentId: input.contentId,
      error:
        stamped.reason instanceof Error
          ? stamped.reason.message
          : String(stamped.reason),
    });
  }
  if (saved.status === 'rejected') throw saved.reason;

  const [written] = saved.value;
  const row =
    written ??
    (await db.query.videoPlayback.findFirst({
      where: and(
        eq(videoPlayback.userId, userId),
        eq(videoPlayback.contentId, input.contentId)
      ),
    }));
  if (!row) {
    throw new InternalServiceError('The place found was not there', {
      userId,
      contentId: input.contentId,
    });
  }

  obs.info('Playback progress saved', {
    userId,
    contentId: input.contentId,
    completed: isCompleted,
    kept: written !== undefined,
  });
  return {
    kept: written !== undefined,
    positionSeconds: row.positionSeconds,
    completed: row.completed,
    restarts: row.restarts,
  };
}

/**
 * Start a piece again: the person's place goes back to 0, so it leaves their
 * Continue, and the row counts one restart more, so no save from before it is
 * kept (see {@link savePlaybackProgress}). The one write that moves a place
 * back without an Undo behind it.
 *
 * A finished piece stays finished, on its day: `updatedAt` is written back as
 * itself, and that is the day History shows. No access check, as
 * {@link dismissFromContinue}: it only rewinds the person's own row.
 *
 * @returns How often it has been started again: 0 for one never begun, where
 *   there is nothing to rewind and nothing is written.
 */
export async function restartPlayback(
  deps: { db: DatabaseClient },
  userId: string,
  contentId: string
): Promise<{ restarts: number; written: boolean }> {
  const [row] = await deps.db
    .update(videoPlayback)
    .set({
      positionSeconds: 0,
      restarts: sql`${videoPlayback.restarts} + 1`,
      updatedAt: sql`${videoPlayback.updatedAt}`,
    })
    .where(
      and(
        eq(videoPlayback.userId, userId),
        eq(videoPlayback.contentId, contentId)
      )
    )
    .returning();
  return { restarts: row?.restarts ?? 0, written: row !== undefined };
}

/**
 * Remove a piece from the person's Continue (Codex-4mxee.3.3): stamp
 * `dismissed_at` on THEIR progress row, scoped by their user id, so the
 * removal holds on every device until the next progress save clears it.
 *
 * `updatedAt` is written back as itself: the column's `$onUpdate` would
 * otherwise stamp now, and a removal would read as the latest play. No access
 * check: it only hides the person's own row, and a member whose access ended
 * may still tidy their Continue.
 *
 * @throws {NotFoundError} The person has no progress on this piece, so it was
 *   never in their Continue.
 */
export async function dismissFromContinue(
  deps: { db: DatabaseClient },
  userId: string,
  contentId: string
): Promise<void> {
  const rows = await deps.db
    .update(videoPlayback)
    .set({
      dismissedAt: new Date(),
      updatedAt: sql`${videoPlayback.updatedAt}`,
    })
    .where(
      and(
        eq(videoPlayback.userId, userId),
        eq(videoPlayback.contentId, contentId)
      )
    )
    // Bare `.returning()`: the `DatabaseClient` union does not expose the
    // projected overload (see `setJourneyFeatured`); the ROW COUNT is what
    // this guard needs, and a bare returning still carries it.
    .returning();

  if (rows.length === 0) {
    throw new NotFoundError('No progress on this content', { contentId });
  }
}

/**
 * Undo "Remove from Continue" (Codex-4mxee.10.6; prototype H's Undo): clear
 * `dismissed_at` on THEIR progress row, scoped by their user id, so the piece
 * is back in their Continue on every device. `updatedAt` is written back as
 * itself, as the removal wrote it, so it comes back to its own place.
 *
 * @throws {NotFoundError} The person has no progress on this piece.
 */
export async function restoreToContinue(
  deps: { db: DatabaseClient },
  userId: string,
  contentId: string
): Promise<void> {
  const rows = await deps.db
    .update(videoPlayback)
    .set({
      dismissedAt: null,
      updatedAt: sql`${videoPlayback.updatedAt}`,
    })
    .where(
      and(
        eq(videoPlayback.userId, userId),
        eq(videoPlayback.contentId, contentId)
      )
    )
    .returning();

  if (rows.length === 0) {
    throw new NotFoundError('No progress on this content', { contentId });
  }
}

/**
 * Undo "Mark as finished" (Codex-4mxee.10.6; prototype H's Undo): put THEIR
 * progress row back as the card showed it before (its position, its length,
 * not finished, and its own `updatedAt`), so the piece returns to its place in
 * Continue at its place in the piece. `savePlaybackProgress` cannot: its
 * position only moves on, its `completed` only sets, and it stamps now.
 *
 * Narrow on purpose: only a finished row moves, and only back in time (the
 * time given is no later than the row's own), so it undoes a finish and can
 * never make a row read as played later than it was. No access check, as
 * `dismissFromContinue`: it only rewinds the person's own row.
 *
 * @throws {ConflictError} No finished row of theirs at or after that time:
 *   nothing to undo (never played, not finished, or the time is later).
 */
export async function unfinishPlayback(
  deps: { db: DatabaseClient },
  userId: string,
  input: UnfinishPlaybackInput
): Promise<void> {
  const before = new Date(input.updatedAt);
  const rows = await deps.db
    .update(videoPlayback)
    .set({
      positionSeconds: input.positionSeconds,
      durationSeconds: input.durationSeconds,
      completed: false,
      updatedAt: before,
    })
    .where(
      and(
        eq(videoPlayback.userId, userId),
        eq(videoPlayback.contentId, input.contentId),
        eq(videoPlayback.completed, true),
        gte(videoPlayback.updatedAt, before)
      )
    )
    .returning();

  if (rows.length === 0) {
    throw new ConflictError('Nothing finished to undo', {
      contentId: input.contentId,
    });
  }
}

/**
 * Get playback progress for specific content.
 *
 * @returns Progress object or null
 */
export async function getPlaybackProgress(
  deps: { db: DatabaseClient },
  userId: string,
  input: GetPlaybackProgressInput
): Promise<{
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
  updatedAt: Date;
  restarts: number;
} | null> {
  const { db } = deps;
  const progress = await db.query.videoPlayback.findFirst({
    where: and(
      eq(videoPlayback.userId, userId),
      eq(videoPlayback.contentId, input.contentId)
    ),
  });

  if (!progress) {
    return null;
  }

  return {
    positionSeconds: progress.positionSeconds,
    durationSeconds: progress.durationSeconds,
    completed: progress.completed,
    updatedAt: progress.updatedAt,
    restarts: progress.restarts,
  };
}
