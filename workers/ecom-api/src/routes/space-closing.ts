/**
 * Closing a space (docs/payments/closing-a-space.md): what it would do, doing
 * it, and how far it is. Here because it ends plans and pays money back, which
 * only this worker has the key for.
 *
 * For the space's owner alone: an admin is refused. The space is read by the
 * policy, from `organizationId`.
 */
import type { HonoEnv } from '@codex/shared-types';
import {
  closeSpaceBodySchema,
  portalSpaceQuerySchema,
} from '@codex/validation';
import { procedure } from '@codex/worker-utils';
import { Hono } from 'hono';

const spaceClosing = new Hono<HonoEnv>();

/**
 * How far it is, and, while the space is open, what closing it would do. The
 * amounts are a forecast from our own rows: say "about".
 */
spaceClosing.get(
  '/',
  procedure({
    policy: { auth: 'required', requireOrgOwner: true },
    input: { query: portalSpaceQuerySchema },
    handler: async (ctx) => {
      const { spaceClosing } = ctx.services;
      const closing = await spaceClosing.read(ctx.organizationId);
      return {
        ...closing,
        forecast:
          closing.state === 'open'
            ? await spaceClosing.forecast(ctx.organizationId)
            : null,
      };
    },
  })
);

/**
 * Close it. Nothing is joined or bought from this answer on; its plans end one
 * by one after it. A space that is closing already goes on where it was. 400
 * when the name isn't the space's.
 */
spaceClosing.post(
  '/',
  procedure({
    policy: { auth: 'required', requireOrgOwner: true, rateLimit: 'strict' },
    input: { query: portalSpaceQuerySchema, body: closeSpaceBodySchema },
    handler: async (ctx) => {
      const { spaceClosing } = ctx.services;
      const { organizationId } = ctx;
      const progress = await spaceClosing.start({
        organizationId,
        ownerId: ctx.user.id,
        typedName: ctx.input.body.name,
      });
      ctx.background(spaceClosing.carryOnNow(organizationId));
      return { state: 'closing' as const, progress };
    },
  })
);

/** Support has seen to what held some plans: they are tried again. */
spaceClosing.post(
  '/held',
  procedure({
    policy: { auth: 'platform_owner', rateLimit: 'strict' },
    input: { query: portalSpaceQuerySchema },
    handler: async (ctx) => {
      const { spaceClosing } = ctx.services;
      const { organizationId } = ctx.input.query;
      const freed = await spaceClosing.letGo(organizationId);
      ctx.background(spaceClosing.carryOnNow(organizationId));
      return { freed };
    },
  })
);

export default spaceClosing;
