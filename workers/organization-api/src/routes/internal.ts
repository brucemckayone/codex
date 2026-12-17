/**
 * organization-api's worker-to-worker routes.
 *
 * POST /internal/organizations/:id/front/purge (Codex-4mxee.13.2): drop the
 * org's kept Front everywhere. content-api, admin-api, ecom-api and
 * identity-api ask it after a write that changes what the Front shows
 * (`requestFrontPurge`), so
 * the zone's purge token lives here alone and no caller needs the slug.
 */

import type { HonoEnv } from '@codex/shared-types';
import { createIdParamsSchema } from '@codex/validation';
import {
  FRONT_PURGE_ROUTE,
  procedure,
  purgeOrgFront,
} from '@codex/worker-utils';
import { Hono } from 'hono';

const app = new Hono<HonoEnv>();

/**
 * Answers 204 at once and purges after, in `waitUntil`: the slug is read from
 * the org id, then the copy is purged by URL with three tries, and a purge
 * that does not land is logged here at error (`purgeOrgFront`).
 *
 * Signed by the worker HMAC (`auth: 'worker'`), so no rate limit applies.
 * Nothing is read or written for the caller: the only effect is a public
 * copy dropped early, which the next visit draws again.
 */
app.post(
  FRONT_PURGE_ROUTE,
  procedure({
    policy: { auth: 'worker' },
    input: { params: createIdParamsSchema() },
    successStatus: 204,
    handler: async (ctx) => {
      purgeOrgFront(ctx, ctx.input.params.id, ctx.obs);
      return null;
    },
  })
);

export default app;
