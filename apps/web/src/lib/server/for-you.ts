/**
 * For you: the Home's first page, read for someone inside (Org Home epic 5,
 * Codex-4mxee.5).
 *
 * The org's address picks its page from who you are (decision 3): someone who
 * follows, bought or is a member (the org layout's `inside`,
 * `$lib/server/viewer-inside`) lands on For you; everyone else keeps today's
 * landing until the Front (epic 12). The page load branches on `inside`
 * BEFORE any read, and every read For you makes starts here, so a visitor's
 * load starts none of them.
 *
 * Reads go through `createServerApi` rather than the remote functions: a
 * remote query's SSR result is serialised into the page whatever the load
 * returns (apps/web CLAUDE.md), and these are this person's own reads.
 */
import type { Cookies } from '@sveltejs/kit';
import type { ForYouData } from '$lib/for-you/types';
import type { createServerApi } from './api';

type Api = ReturnType<typeof createServerApi>;

export interface ForYouInput {
  api: Api;
  org: { id: string; slug: string };
  cookies: Cookies;
  /** The request's time, a parameter so the day boundaries are testable. */
  now: Date;
}

export async function loadForYou(_input: ForYouInput): Promise<ForYouData> {
  return {};
}
