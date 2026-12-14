/**
 * The org's piece page, server side (Codex-4mxee.9.2; prototype H,
 * kit/piece.js `who`): who made it. The content row carries only their id and
 * name; their face, their line about themselves and how many pieces they have
 * here come from the org's public makers, the read its makers' page uses (no
 * new read). Never rejects: a failed read draws the name the row has.
 */
import type { createServerApi } from './api';
import { logReadFailure } from './read-failure';

type Api = ReturnType<typeof createServerApi>;

export interface PieceMakerInfo {
  name: string;
  username: string | null;
  avatarUrl: string | null;
  bio: string | null;
  contentCount: number;
}

/** The public list's largest page; an org with more makers than this is not one we have. */
const MAKERS_PAGE = '100';

export async function loadPieceMaker(
  api: Pick<Api, 'org'>,
  orgSlug: string,
  creatorId: string | null
): Promise<PieceMakerInfo | null> {
  if (!creatorId) return null;
  try {
    const list = await api.org.getPublicCreators(
      orgSlug,
      new URLSearchParams({ limit: MAKERS_PAGE })
    );
    const found = list.items.find((c) => c.id === creatorId);
    return found
      ? {
          name: found.name,
          username: found.username,
          avatarUrl: found.avatarUrl,
          bio: found.bio,
          contentCount: found.contentCount,
        }
      : null;
  } catch (error) {
    logReadFailure('Piece maker not loaded', { orgSlug, creatorId }, error);
    return null;
  }
}
