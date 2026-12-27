/**
 * The portal maker (`/api/studio/portals`): a space's portals, each opened,
 * written and kept as a draft that only its makers see.
 *
 * Every route is the space's managers' alone. The space named in the address is
 * read by `requireOrgManagement` and by nothing else: a handler passes on
 * `ctx.organizationId`, and the service finds its portal in that space only.
 *
 * Publishing one (7) is ecom-api's, `routes/portal-publish.ts`: it will set
 * prices at the payment provider, whose key this worker is never given.
 *
 * What each takes is in `@codex/validation`, `schemas/portals.ts`; what it
 * answers, in `@codex/shared-types`, `portals.ts`.
 */
import type { PicturePlace } from '@codex/access';
import type {
  ImageProcessingService,
  PortalPictureOwner,
} from '@codex/image-processing';
import { NotFoundError } from '@codex/service-errors';
import type {
  HonoEnv,
  PortalDraftSaved,
  PortalEarnings,
  PortalMade,
  PortalOnFront,
  PortalPeople,
  PortalPictureKept,
  PortalPiece,
  PortalRow,
  PortalSale,
  StoredPortal,
} from '@codex/shared-types';
import {
  COVER_ENGRAVING_MAX_UPLOAD_BYTES,
  discardPortalDraftQuerySchema,
  listPortalsQuerySchema,
  MAX_IMAGE_SIZE_BYTES,
  makePortalBodySchema,
  portalAddressBodySchema,
  portalDrawingsQuerySchema,
  portalParamsSchema,
  portalPeriodQuerySchema,
  portalPictureKindQuerySchema,
  portalPiecesQuerySchema,
  portalSpaceQuerySchema,
  portalSwitchBodySchema,
  SUPPORTED_IMAGE_MIME_TYPES,
  savePortalDraftBodySchema,
} from '@codex/validation';
import {
  bumpOrgContentVersion,
  bumpOrgJourneysVersion,
  multipartProcedure,
  PaginatedResult,
  procedure,
} from '@codex/worker-utils';
import { Hono } from 'hono';

const app = new Hono<HonoEnv>();

const paginated = <T>(
  { items, total }: { items: T[]; total: number },
  { page, limit }: { page: number; limit: number }
) =>
  new PaginatedResult(items, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });

/** 1. The list, the last changed first. */
app.get(
  '/',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { query: listPortalsQuerySchema },
    handler: async (ctx): Promise<PaginatedResult<PortalRow>> => {
      const { query } = ctx.input;
      return paginated(
        await ctx.services.portalMaker.list(
          ctx.organizationId,
          query,
          ctx.env.R2_PUBLIC_URL_BASE
        ),
        query
      );
    },
  })
);

/** 2. What each brought in. */
app.get(
  '/earnings',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { query: portalPeriodQuerySchema },
    handler: (ctx): Promise<PortalEarnings[]> =>
      ctx.services.portalMaker.earnings(
        ctx.organizationId,
        ctx.input.query.period
      ),
  })
);

/** The chooser: every piece of the space, 24 at a time. */
app.get(
  '/pieces',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { query: portalPiecesQuerySchema },
    handler: async (ctx): Promise<PaginatedResult<PortalPiece>> => {
      const { query } = ctx.input;
      return paginated(
        await ctx.services.portalMaker.pieces(
          ctx.organizationId,
          query,
          ctx.env.R2_PUBLIC_URL_BASE
        ),
        query
      );
    },
  })
);

/** 3. A new one, from a name, or from a document (a copy). */
app.post(
  '/',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { query: portalSpaceQuerySchema, body: makePortalBodySchema },
    successStatus: 201,
    handler: (ctx): Promise<PortalMade> =>
      ctx.services.portalMaker.make(
        ctx.organizationId,
        ctx.user.id,
        ctx.input.body
      ),
  })
);

/** 4. One, whole. */
app.get(
  '/:portalId',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { params: portalParamsSchema, query: portalSpaceQuerySchema },
    handler: (ctx): Promise<StoredPortal> =>
      ctx.services.portalMaker.open(
        ctx.organizationId,
        ctx.input.params.portalId,
        ctx.env.R2_PUBLIC_URL_BASE
      ),
  })
);

/**
 * 5. Keep the draft: a second after every pause in the typing, hence its limit.
 * 412 with `{ rev, by, at }` when somebody has saved since.
 */
app.put(
  '/:portalId/draft',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'web',
    },
    input: {
      params: portalParamsSchema,
      query: portalSpaceQuerySchema,
      body: savePortalDraftBodySchema,
    },
    handler: (ctx): Promise<PortalDraftSaved> =>
      ctx.services.portalMaker.save(
        ctx.organizationId,
        ctx.input.params.portalId,
        ctx.user.id,
        ctx.input.body
      ),
  })
);

/** 6. Throw the draft away. Answers the portal as it is then, as 4 does. */
app.delete(
  '/:portalId/draft',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { params: portalParamsSchema, query: discardPortalDraftQuerySchema },
    handler: (ctx): Promise<StoredPortal> =>
      ctx.services.portalMaker.discard(
        ctx.organizationId,
        ctx.input.params.portalId,
        ctx.user.id,
        ctx.input.query.rev,
        ctx.env.R2_PUBLIC_URL_BASE
      ),
  })
);

/** 8. Off sale, or back on, at once. 422 with what it needs, to be put back. */
app.put(
  '/:portalId/sale',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: portalParamsSchema,
      query: portalSpaceQuerySchema,
      body: portalSwitchBodySchema,
    },
    handler: (ctx): Promise<PortalSale> =>
      ctx.services.portalMaker
        .sale(ctx.organizationId, ctx.input.params.portalId, ctx.input.body.on)
        // Every list of the space's portals. On a failure too, as below.
        .finally(() =>
          bumpOrgJourneysVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        ),
  })
);

/** 9. Shown on the space's landing page, or not. */
app.put(
  '/:portalId/front',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: portalParamsSchema,
      query: portalSpaceQuerySchema,
      body: portalSwitchBodySchema,
    },
    handler: (ctx): Promise<PortalOnFront> =>
      ctx.services.portalMaker
        .onFront(
          ctx.organizationId,
          ctx.input.params.portalId,
          ctx.input.body.on
        )
        .finally(() =>
          bumpOrgJourneysVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        ),
  })
);

/** 12. Delete it. 409 with who has it, while anybody does. */
app.delete(
  '/:portalId',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { params: portalParamsSchema, query: portalSpaceQuerySchema },
    successStatus: 204,
    handler: async (ctx): Promise<null> => {
      await ctx.services.portalMaker
        .remove(ctx.organizationId, ctx.input.params.portalId)
        // Its pieces are open to others again: the space's content as well.
        .finally(() =>
          bumpOrgContentVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        );
      return null;
    },
  })
);

/** 13. Move it, at once. 409, with whose the address is, when it isn't free. */
app.put(
  '/:portalId/address',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: {
      params: portalParamsSchema,
      query: portalSpaceQuerySchema,
      body: portalAddressBodySchema,
    },
    handler: (ctx): Promise<{ slug: string }> =>
      ctx.services.portalMaker
        .moveTo(
          ctx.organizationId,
          ctx.input.params.portalId,
          ctx.user.id,
          ctx.input.body.slug
        )
        // Every card and page of it names the address. On a failure too: the
        // write may have landed.
        .finally(() =>
          bumpOrgJourneysVersion(
            ctx.env,
            ctx.executionCtx,
            ctx.organizationId,
            ctx.obs
          )
        ),
  })
);

/** 11. Who is inside. */
app.get(
  '/:portalId/people',
  procedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'api',
    },
    input: { params: portalParamsSchema, query: portalPeriodQuerySchema },
    handler: (ctx): Promise<PortalPeople> =>
      ctx.services.portalMaker.people(
        ctx.organizationId,
        ctx.input.params.portalId,
        ctx.input.query.period
      ),
  })
);

// ── Pictures ────────────────────────────────────────────────────────────────

const asFile = (file: { buffer: ArrayBuffer; name: string; type: string }) =>
  new File([file.buffer], file.name, { type: file.type });

/** Store it as the page that will draw it stores its own today. */
async function store(
  images: ImageProcessingService,
  place: PicturePlace['for'],
  spot: {
    courseId: string;
    pageId: string;
    owner: PortalPictureOwner | null;
  },
  file: File
): Promise<{ key: string; url: string; width?: number; height?: number }> {
  if (spot.owner) return images.processPortalPicture(spot.owner, file);
  if (place === 'choice')
    return images.processPageImage(spot.pageId, crypto.randomUUID(), file);
  const { coverImageKey, url } = await images.processCourseCover(
    spot.courseId,
    file
  );
  return { key: coverImageKey, url };
}

/**
 * 10. A picture for the draft to name. Form field: `picture`. Nothing the
 * portal has is changed or deleted by it.
 */
app.post(
  '/:portalId/pictures',
  multipartProcedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'strict',
    },
    input: { params: portalParamsSchema, query: portalPictureKindQuerySchema },
    files: {
      picture: {
        required: true,
        maxSize: MAX_IMAGE_SIZE_BYTES,
        allowedMimeTypes: Array.from(SUPPORTED_IMAGE_MIME_TYPES),
      },
    },
    successStatus: 201,
    handler: async (ctx): Promise<PortalPictureKept> => {
      const { portalMaker, imageProcessing } = ctx.services;
      const place = ctx.input.query;
      // Before anything is stored: another space's portal is a 404.
      const spot = await portalMaker.spotFor(
        ctx.organizationId,
        ctx.input.params.portalId,
        place
      );
      const stored = await store(
        imageProcessing,
        place.for,
        spot,
        asFile(ctx.files.picture)
      );
      return portalMaker.kept(place, stored);
    },
  })
);

const DRAWING = {
  required: true,
  maxSize: COVER_ENGRAVING_MAX_UPLOAD_BYTES,
  allowedMimeTypes: ['image/webp', 'image/png'],
} as const;

/**
 * 10, a cover's two drawings, `paper` and `dark`, which the maker's browser
 * makes of it. Answers the word that names the pair, for the draft's cover.
 */
app.post(
  '/:portalId/drawings',
  multipartProcedure({
    policy: {
      auth: 'required',
      requireOrgManagement: true,
      rateLimit: 'strict',
    },
    input: { params: portalParamsSchema, query: portalDrawingsQuerySchema },
    files: { paper: DRAWING, dark: DRAWING },
    successStatus: 201,
    handler: async (ctx): Promise<{ drawn: string }> => {
      const { portalMaker, imageProcessing } = ctx.services;
      const { key, inks } = ctx.input.query;
      const cover = await portalMaker.coverToDraw(
        ctx.organizationId,
        ctx.input.params.portalId,
        key
      );
      if (!(await imageProcessing.hasStill(key)))
        throw new NotFoundError('This cover was not found');
      const drawn = await imageProcessing.keepCoverEngraving(
        cover,
        inks,
        { paper: asFile(ctx.files.paper), dark: asFile(ctx.files.dark) },
        // The draft names it at its next save, and the last pair until then.
        async () => ({ replaced: null })
      );
      await portalMaker.drawn(key, drawn);
      return { drawn };
    },
  })
);

export default app;
