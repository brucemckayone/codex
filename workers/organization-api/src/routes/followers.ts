/**
 * Organization Follower Endpoints
 *
 * RESTful API for free audience relationships (follow/unfollow).
 * Separate from membership (team roles: owner/admin/creator).
 *
 * Mounted at: /api/organizations/:id/followers
 *
 * Endpoints:
 * - POST   /       - Follow an organization (auth required)
 * - DELETE /       - Unfollow an organization (auth required)
 * - GET    /count  - Get follower count (public)
 */

import type { HonoEnv } from '@codex/shared-types';
import { uuidSchema } from '@codex/validation';
import {
  bumpPersonStanding,
  procedure,
  readFollowing,
} from '@codex/worker-utils';
import { Hono } from 'hono';
import { z } from 'zod';

const app = new Hono<HonoEnv>();

/**
 * POST /api/organizations/:id/followers
 * Follow an organization (idempotent — no error if already following).
 *
 * Security: Authenticated
 */
app.post(
  '/',
  procedure({
    policy: { auth: 'required' },
    input: { params: z.object({ id: uuidSchema }) },
    successStatus: 201,
    handler: async (ctx) => {
      await ctx.services.organization.followOrganization(
        ctx.input.params.id,
        ctx.user.id
      );
      // Codex-c01do — follow unlocks follower-gated content; bump the
      // actor's library cache so their UI reflects access changes on next
      // load. The same version holds their cached follow (`GET /me`), and
      // the Front reads that again the moment this answers, so the bump is
      // written before it does (Codex-4mxee.10.18 step 12).
      await bumpPersonStanding(ctx, ctx.user.id);
      return null;
    },
  })
);

/**
 * DELETE /api/organizations/:id/followers
 * Unfollow an organization (idempotent — no error if not following).
 *
 * Security: Authenticated
 */
app.delete(
  '/',
  procedure({
    policy: { auth: 'required' },
    input: { params: z.object({ id: uuidSchema }) },
    handler: async (ctx) => {
      await ctx.services.organization.unfollowOrganization(
        ctx.input.params.id,
        ctx.user.id
      );
      // Codex-c01do — unfollow revokes follower-gated access; bump the
      // actor's library cache so their UI reflects the change. Written
      // before it answers, as for a follow (step 12).
      await bumpPersonStanding(ctx, ctx.user.id);
      return null;
    },
  })
);

/**
 * GET /api/organizations/:id/followers/me
 * Check if the authenticated user is following this organization.
 *
 * Security: Authenticated
 */
app.get(
  '/me',
  procedure({
    policy: { auth: 'required' },
    input: { params: z.object({ id: uuidSchema }) },
    handler: async (ctx) => {
      // Cached per person and org, bumped by every write to the follow
      // (worker-utils person-standing.ts, Codex-4mxee.10.18 step 12).
      const orgId = ctx.input.params.id;
      const following = await readFollowing(ctx, orgId, () =>
        ctx.services.organization.isFollowing(orgId, ctx.user.id)
      );
      return { following };
    },
  })
);

/**
 * GET /api/organizations/:id/followers/count
 * Get the total follower count for an organization (public).
 *
 * Security: None (public endpoint)
 */
app.get(
  '/count',
  procedure({
    policy: { auth: 'optional' },
    input: { params: z.object({ id: uuidSchema }) },
    handler: async (ctx) => {
      const count = await ctx.services.organization.getFollowerCount(
        ctx.input.params.id
      );
      return { count };
    },
  })
);

export default app;
