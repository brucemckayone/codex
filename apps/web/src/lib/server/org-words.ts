/**
 * The words that New and Search draw (`$lib/org-copy/words`), read by the one
 * call that asks for them (`readOrgWordsNow`). The descriptions come from the
 * same lists, with the same questions, as the catalogue's pieces, so the
 * workers answer them from what they already keep.
 */
import { firstLine } from '@codex/validation';
import { KIND_ROUTES } from '$lib/kinds/view';
import {
  LINE_LETTERS,
  type OrgWords,
  type OrgWordsRead,
} from '$lib/org-copy/words';
import type { createServerApi } from './api';
import { readEveryPiece } from './kind-view';
import { orgVersionKeys, readOrgVersions } from './org-sets';

type Api = ReturnType<typeof createServerApi>;
type Org = { id: string; slug: string };

/** All of them or a failure: a line that could not be read is not a missing one. */
async function readWords(api: Api, orgId: string): Promise<OrgWords> {
  const described = new Map<string, string | null>();
  const [portals] = await Promise.all([
    api.access.listPortalPracticeNames(orgId),
    ...Object.values(KIND_ROUTES).map((contentType) =>
      readEveryPiece(api, { orgId, contentType }, undefined, described)
    ),
  ]);
  const lines: Record<string, string> = {};
  for (const [id, description] of described) {
    const line = firstLine(description, LINE_LETTERS);
    if (line) lines[id] = line;
  }
  return {
    lines,
    portals: Object.fromEntries(
      (portals ?? []).map(({ pageId, practices }) => [pageId, practices])
    ),
  };
}

/**
 * The versions of what the words are made of: the pieces and the portals, the
 * same two keys the browser's copy is checked by. Null when they cannot be
 * read, and then nothing is ever taken to be unchanged.
 */
async function tagOf(
  platform: App.Platform | undefined,
  org: Org
): Promise<string | null> {
  const { pieces, portals } = orgVersionKeys(org);
  const versions = await readOrgVersions(platform, org);
  if (!pieces || !portals || !(pieces in versions)) return null;
  // Not written yet is a version too: the first write moves it.
  return `${versions[pieces] ?? '-'}|${versions[portals] ?? '-'}`;
}

/**
 * The space's words, unless they are the ones held under `have`. The tag is
 * read first: a write in between leaves new words under an old tag, which are
 * asked for again, and never old words under a new one.
 */
export async function readOrgWords(
  api: Api,
  platform: App.Platform | undefined,
  org: Org,
  have?: string
): Promise<OrgWordsRead> {
  const tag = await tagOf(platform, org);
  if (tag !== null && tag === have) return { tag, words: null };
  return { tag, words: await readWords(api, org.id) };
}
