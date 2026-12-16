/**
 * The browser's copy of the org's sets, kept fresh (Org Home part 10.9,
 * Codex-4mxee.10.9).
 *
 * Two small reads, both `command()`s: each call is a fresh read (a `query`
 * would hand back its cached answer for the same argument), and neither
 * refreshes anything else on the page.
 *
 * - `readOrgVersionsNow`: the tab-return check's own read (today's check
 *   re-ran the whole org layout: the org's info, the inside check, the plans
 *   and the versions). KV version keys only: no worker call.
 * - `readOrgSetsNow`: the set whose version moved, read again by the one
 *   place that reads the sets (`$lib/server/org-sets`). Also the first read
 *   of a set the frame did not bring, and a failed set's retry.
 *
 * Each answers one viewer (the hook marks remote answers `no-store`). The
 * standing is read through this request's session, so it is only ever the
 * caller's own; the catalogue is public.
 */
import { z } from 'zod';
import { command, getRequestEvent } from '$app/server';
import { readOrgSets, readOrgVersions } from '$lib/server/org-sets';
import { requestApi } from '$lib/server/request-reads';

const org = z.object({
  orgId: z.string().uuid(),
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/),
});

export const readOrgVersionsNow = command(org, async ({ orgId, slug }) => {
  const { platform, locals } = getRequestEvent();
  return readOrgVersions(platform, { id: orgId, slug }, locals.user?.id);
});

export const readOrgSetsNow = command(
  org.extend({
    parts: z
      .array(z.enum(['catalogue', 'standing']))
      .min(1)
      .max(2),
  }),
  async ({ orgId, parts }) => {
    const event = getRequestEvent();
    // Your standing is only ever asked for someone signed in.
    const asked = event.locals.user
      ? parts
      : parts.filter((p) => p !== 'standing');
    return readOrgSets(requestApi(event), orgId, asked);
  }
);
