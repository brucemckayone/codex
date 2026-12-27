/**
 * The portal maker's requests (`$lib/portal-maker` says what it asks for).
 *
 * The space is the address's own, and who may work in it is the worker's to
 * say. A refusal is an answer, `{ ok: false, message }`, in the server's words;
 * what is thrown is a server that can't be reached. No command refreshes a
 * query: the maker holds what it wrote.
 */
import type {
  OpenPortal,
  PortalChangedElsewhere,
  PortalDoc,
  PortalDraftSaved,
  PortalInUse,
  PortalMade,
  PortalNeed,
  PortalOnFront,
  PortalPeople,
  PortalPictureKept,
  PortalPiece,
  PortalSale,
  PublishedPortal,
} from '@codex/shared-types';
import {
  COVER_ENGRAVING_INKS,
  COVER_ENGRAVING_MAX_UPLOAD_BYTES,
  createSearchQuerySchema,
  MAX_IMAGE_SIZE_BYTES,
  portalDocSchema,
  SUPPORTED_IMAGE_MIME_TYPES,
  savePortalDraftBodySchema,
} from '@codex/validation';
import { z } from 'zod';
import { command, query } from '$app/server';
import { ApiError } from '$lib/api/errors';
import { drawnPicture, fileFromDataUrl } from '$lib/server/data-url-file';
import { copyOf, openPortalOf } from '$lib/server/portal-maker/old-page';
import {
  changedElsewhere,
  changedForVisitors,
  inUseOf,
  type Kept,
  kept,
  needsOf,
  thisSpace,
} from '$lib/server/portal-maker/space';

type PortalDraftToSave = { rev: number; doc: PortalDoc; changes: number };
type Late = { ok: false; stale: PortalChangedElsewhere };
type Lacks = { ok: false; needs: PortalNeed[] };

/** As `kept`, with a refusal for which there is more to say than its words. */
async function keptOr<T extends object, R extends object>(
  work: () => Promise<T>,
  more: (cause: unknown) => R | null
): Promise<Kept<T> | R> {
  let said: R | null = null;
  const answer = await kept(() =>
    work().catch((cause) => {
      said = more(cause);
      throw cause;
    })
  );
  return said ?? answer;
}
const late = (cause: unknown): Late | null => {
  const stale = changedElsewhere(cause);
  return stale && { ok: false, stale };
};
const lacks = (cause: unknown): Lacks | null => {
  const needs = needsOf(cause);
  return needs && { ok: false, needs };
};

const idSchema = z.string().uuid();
const periodSchema = z.enum(['7d', '30d', '90d', 'all']);

// ── The list ────────────────────────────────────────────────────────────────

/** The space's portals, the last changed first, fifty at a time. */
export const listPortals = query(
  z.number().int().min(1).default(1),
  async (page) => {
    const { id, portals } = await thisSpace();
    const { items, pagination } = await portals.list(id, page);
    return { portals: items, total: pagination.total };
  }
);

/** What people paid for each, and how many pay by the month. */
export const readPortalEarnings = query(periodSchema, async (period) => {
  const { id, portals } = await thisSpace();
  return portals.earnings(id, period);
});

/** A new one, with its name and nothing else. */
export const makePortal = command(
  z.string().trim().min(1).max(500),
  async (title): Promise<Kept<PortalMade>> => {
    const { id, portals } = await thisSpace();
    return kept(() => portals.make(id, { title }));
  }
);

/** A copy, as the first is being written now. */
export const copyPortal = command(
  idSchema,
  async (portal): Promise<Kept<PortalMade>> => {
    const { id, draws, portals } = await thisSpace();
    return kept(async () => {
      const doc = copyOf(openPortalOf(await portals.open(id, portal), draws));
      if (!doc) throw new ApiError(409, 'There is nothing in it to copy yet');
      return portals.make(id, { doc });
    });
  }
);

// ── One portal ──────────────────────────────────────────────────────────────

/** One, whole. Null when this space has none by that id. */
export const openPortal = query(
  idSchema,
  async (portal): Promise<OpenPortal | null> => {
    const { id, draws, portals } = await thisSpace();
    try {
      return openPortalOf(await portals.open(id, portal), draws);
    } catch (cause) {
      if (ApiError.isApiError(cause) && cause.status === 404) return null;
      throw cause;
    }
  }
);

/**
 * Keep the draft. `stale` when somebody has saved since `rev`. The document is
 * read in the handler, so that one with a text too long to save is refused with
 * words: the maker saves by itself, and would try it again and again.
 */
export const savePortalDraft = command(
  savePortalDraftBodySchema.extend({
    id: idSchema,
    doc: z.custom<PortalDoc>(),
  }),
  async ({ id: portal, ...draft }): Promise<Kept<PortalDraftSaved> | Late> => {
    const { id, portals } = await thisSpace();
    return keptOr(async () => {
      const read = portalDocSchema.safeParse(draft.doc);
      if (!read.success)
        throw new ApiError(400, read.error.issues[0]?.message ?? 'Not saved');
      // The web's types are read without strict nulls, where zod loses which
      // fields must be there. The schema has just seen that they are.
      return portals.saveDraft(id, portal, draft as PortalDraftToSave);
    }, late);
  }
);

/** Throw the draft away: the portal, as people have it. */
export const discardPortalDraft = command(
  z.object({ id: idSchema, rev: z.number().int().min(0) }),
  async ({ id: portal, rev }): Promise<Kept<{ portal: OpenPortal }> | Late> => {
    const { id, draws, portals } = await thisSpace();
    return keptOr(
      async () => ({
        portal: openPortalOf(
          await portals.discardDraft(id, portal, rev),
          draws
        ),
      }),
      late
    );
  }
);

// ── As a whole ──────────────────────────────────────────────────────────────

/**
 * Put the draft live. Whatever it answers but `ok: true`, nothing was
 * published. What is thrown leaves that open, and the same asked again says.
 * `reopened` when what visitors have was changed since `liveRev`: the portal as
 * it is now, for its creator to look at before they publish over it.
 */
export const publishPortal = command(
  z.object({
    id: idSchema,
    rev: z.number().int().min(0),
    liveRev: z.string().max(64),
  }),
  async ({
    id: portal,
    ...asked
  }): Promise<
    | Kept<{ portal: PublishedPortal }>
    | Late
    | Lacks
    | { ok: false; reopened: OpenPortal }
  > => {
    const { id, draws, portals } = await thisSpace();
    const open = async () =>
      openPortalOf(await portals.open(id, portal), draws);
    let changed = false;
    const went = await keptOr(
      () => portals.publish(id, portal, asked),
      (cause) => {
        changed = changedForVisitors(cause);
        return late(cause) ?? lacks(cause);
      }
    );
    if (changed) return { ok: false, reopened: await open() };
    if (went.ok === false) return went;
    // It is live. Whatever is wrong with opening it now is thrown, for a refusal
    // would say that nothing was published.
    return { ok: true, portal: { ...(await open()), notice: went.notice } };
  }
);

/** Off sale, or back on. */
export const setPortalSale = command(
  z.object({ id: idSchema, on: z.boolean() }),
  async ({ id: portal, on }): Promise<Kept<PortalSale> | Lacks> => {
    const { id, portals } = await thisSpace();
    return keptOr(() => portals.sell(id, portal, on), lacks);
  }
);

/** On the space's landing page, or not. */
export const setPortalOnFront = command(
  z.object({ id: idSchema, on: z.boolean() }),
  async ({ id: portal, on }): Promise<Kept<PortalOnFront>> => {
    const { id, portals } = await thisSpace();
    return kept(() => portals.showOnFront(id, portal, on));
  }
);

/** Delete it. Refused with who has it, while anybody does. */
export const deletePortal = command(
  z.object({ id: idSchema }),
  async ({
    id: portal,
  }): Promise<
    Kept<object> | { ok: false; message: string; inUse: PortalInUse }
  > => {
    const { id, portals } = await thisSpace();
    return keptOr(
      async () => {
        await portals.remove(id, portal);
        return {};
      },
      (cause) => {
        const inUse = inUseOf(cause);
        return (
          inUse && { ok: false, message: (cause as ApiError).message, inUse }
        );
      }
    );
  }
);

/** Move it, at once. A refusal says whose the address is. */
export const changePortalAddress = command(
  z.object({ id: idSchema, slug: z.string() }),
  async ({ id: portal, slug }): Promise<Kept<{ slug: string }>> => {
    const { id, portals } = await thisSpace();
    return kept(() => portals.changeAddress(id, portal, slug));
  }
);

/** Who is inside, and how far they are. */
export const readPortalPeople = query(
  z.object({ id: idSchema, period: periodSchema }),
  async ({ id: portal, period }): Promise<Kept<{ people: PortalPeople }>> => {
    const { id, portals } = await thisSpace();
    return kept(async () => ({
      people: await portals.people(id, portal, period),
    }));
  }
);

/** The pieces to choose from, 24 at a time. */
export const findPortalPieces = query(
  z.object({
    q: createSearchQuerySchema(),
    kind: z.enum(['video', 'audio', 'written']).nullable(),
    unused: z.boolean(),
    page: z.number().int().min(1),
  }),
  async ({
    q,
    kind,
    unused,
    page,
  }): Promise<Kept<{ pieces: PortalPiece[]; total: number }>> => {
    const { id, portals } = await thisSpace();
    return kept(async () => {
      const { items, pagination } = await portals.pieces(id, {
        page: String(page),
        unused: String(unused),
        ...(q && { q }),
        ...(kind && { kind }),
      });
      return { pieces: items, total: pagination.total };
    });
  }
);

// ── Pictures ────────────────────────────────────────────────────────────────

/*
 * A command can't carry a file, so each comes as a data URL. It is read in the
 * handler and not in the schema, so that one that is too large or no picture is
 * a refusal with words, as every other.
 */
const photograph = drawnPicture(
  [...SUPPORTED_IMAGE_MIME_TYPES],
  MAX_IMAGE_SIZE_BYTES
);
const drawing = drawnPicture(
  ['image/webp', 'image/png'],
  COVER_ENGRAVING_MAX_UPLOAD_BYTES
);

function fileOf(
  dataUrl: string,
  name: string,
  picture: typeof photograph
): File {
  const read = picture.safeParse(dataUrl);
  if (!read.success)
    throw new ApiError(400, read.error.issues[0]?.message ?? 'Not a picture');
  return fileFromDataUrl(read.data, name);
}

/** Keep a picture for the draft to name. What the portal has is not touched. */
export const keepPortalPicture = command(
  z.object({
    id: idSchema,
    for: z.enum(['cover', 'guide', 'choice', 'stage']),
    /** A stage's own id, which may not have been saved yet. */
    stageId: idSchema.optional(),
    file: z.string(),
  }),
  async ({
    id: portal,
    file,
    ...picture
  }): Promise<Kept<{ picture: PortalPictureKept }>> => {
    const { id, portals } = await thisSpace();
    return kept(async () => ({
      picture: await portals.keepPicture(
        id,
        portal,
        picture,
        fileOf(file, 'picture', photograph)
      ),
    }));
  }
);

/** Keep a cover's two drawings. `drawn` is the word the draft names them by. */
export const keepPortalDrawings = command(
  z.object({
    id: idSchema,
    key: z.string().min(1).max(500),
    inks: z.string().regex(COVER_ENGRAVING_INKS),
    paper: z.string(),
    dark: z.string(),
  }),
  async ({
    id: portal,
    paper,
    dark,
    ...of
  }): Promise<Kept<{ drawn: string }>> => {
    const { id, portals } = await thisSpace();
    return kept(() =>
      portals.keepDrawings(id, portal, {
        ...of,
        paper: fileOf(paper, 'paper', drawing),
        dark: fileOf(dark, 'dark', drawing),
      })
    );
  }
);
