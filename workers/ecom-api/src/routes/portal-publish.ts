/**
 * The portal maker's publish (`/studio/portals/:portalId/publish`). All its
 * other requests are content-api's (`routes/portal-maker.ts`). This one is here
 * because it will set a monthly and a yearly price at the payment provider, and
 * content-api is never given that key. It can't yet: a publish that would
 * change one is refused, and nothing here talks to the provider.
 *
 * The space is read by `requireOrgManagement` alone, and the service finds the
 * portal in that space only.
 */
import type { HonoEnv, PortalWentLive } from '@codex/shared-types';
import {
  portalParamsSchema,
  portalSpaceQuerySchema,
  publishPortalBodySchema,
} from '@codex/validation';
import { bumpOrgContentVersion, procedure } from '@codex/worker-utils';
import { Hono } from 'hono';

const portalPublish = new Hono<HonoEnv>();

/**
 * 7. Put the draft live. In each of its refusals nothing was published:
 *  - 412, `{ rev, did, by, at }`: somebody has written since;
 *  - 412, `{ liveRev }`: what visitors have was changed since it was opened;
 *  - 422, `{ needs }`: something is missing;
 *  - any other 4xx, in words;
 *  - 503 `PORTAL_NOT_PUBLISHED`: it failed.
 * Any other failure leaves it open. The same request again is safe, and says.
 */
portalPublish.post(
  '/:portalId/publish',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'strict',
    },
    input: {
      params: portalParamsSchema,
      query: portalSpaceQuerySchema,
      body: publishPortalBodySchema,
    },
    handler: (ctx): Promise<PortalWentLive> =>
      ctx.services.portalMaker
        .publish(
          ctx.organizationId,
          ctx.input.params.portalId,
          ctx.user.id,
          ctx.input.body
        )
        // It closes the pieces it takes in, so the space's content too. On a
        // failure as well: the write may have landed.
        .finally(() =>
          bumpOrgContentVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        ),
  })
);

export default portalPublish;
