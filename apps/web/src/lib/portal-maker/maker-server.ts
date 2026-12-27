/**
 * What the maker asks of the server, for one portal (`MakerServer`). Every
 * request is one of `portal-maker.remote.ts`, but for publishing a piece and
 * sending a file up, which the app had before (`piece-server.ts`).
 *
 * A refusal comes back as an answer with the server's words. What is thrown is
 * a server that can't be reached, and whoever asked says so in its own words.
 */
import { dataUrlOf } from '$lib/front/front-poster-bake';
import {
  changePortalAddress,
  deletePortal,
  discardPortalDraft,
  findPortalPieces,
  keepPortalDrawings,
  keepPortalPicture,
  openPortal,
  publishPortal,
  readPortalPeople,
  savePortalDraft,
  setPortalOnFront,
  setPortalSale,
} from '$lib/remote/portal-maker.remote';
import { readFreshQuery } from '$lib/remote/query-result';
import type { MakerServer } from './maker.svelte';
import { createPieceServer } from './piece-server';

export function createMakerServer(id: string, spaceId: string): MakerServer {
  return {
    ...createPieceServer(spaceId),
    save: (draft) => savePortalDraft({ id, ...draft }),
    read: () => readFreshQuery(openPortal(id)),
    changeAddress: (slug) => changePortalAddress({ id, slug }),
    findPieces: (asked) => readFreshQuery(findPortalPieces(asked)),
    readPeople: (period) => readFreshQuery(readPortalPeople({ id, period })),
    keepPicture: async (file: File, kind: string, stageId?: string) =>
      keepPortalPicture({
        id,
        for: kind as 'cover' | 'guide' | 'choice' | 'stage',
        stageId,
        // A command can't carry a file.
        file: await dataUrlOf(file),
      }),
    keepDrawings: (pair) => keepPortalDrawings({ id, ...pair }),
    whole: {
      publish: (rev, liveRev) => publishPortal({ id, rev, liveRev }),
      discard: (rev) => discardPortalDraft({ id, rev }),
      sell: (on) => setPortalSale({ id, on }),
      show: (on) => setPortalOnFront({ id, on }),
      remove: () => deletePortal({ id }),
    },
  };
}
