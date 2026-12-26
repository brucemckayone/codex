/**
 * The browser's copy of the org's sets, kept fresh (Org Home part 10.9,
 * Codex-4mxee.10.9).
 *
 * Three small reads, all `command()`s: each call is a fresh read (a `query`
 * would hand back its cached answer for the same argument), and none
 * refreshes anything else on the page.
 *
 * - `readOrgVersionsNow`: the tab-return check's own read (today's check
 *   re-ran the whole org layout: the org's info, the inside check, the plans
 *   and the versions). KV version keys only: no worker call.
 * - `readOrgWordsNow`: the lines and names that only New and Search draw,
 *   when the ones held are out of date. Public.
 * - `readOrgSetsNow`: the set whose version moved, read again by the one
 *   place that reads the sets (`$lib/server/org-sets`). Also the first read
 *   of a set the frame did not bring, and a failed set's retry.
 *
 * Each answers one viewer (the hook marks remote answers `no-store`). The
 * standing and the activity are read through this request's session, so
 * they are only ever the caller's own (reading the activity records the
 * visit, as an arrival does); the catalogue is public. The logo the app icon
 * check reads is the org's own, from its public info.
 */
import { z } from 'zod';
import { dev } from '$app/environment';
import { command, getRequestEvent } from '$app/server';
import { lookOf } from '$lib/look/look';
import { readOrgAppIcon } from '$lib/server/org-app-icon';
import { readOrgSets, readOrgVersions } from '$lib/server/org-sets';
import { readOrgWords } from '$lib/server/org-words';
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

export const readOrgWordsNow = command(
  org.extend({ have: z.string().max(200).optional() }),
  async ({ orgId, slug, have }) => {
    const event = getRequestEvent();
    return readOrgWords(
      requestApi(event),
      event.platform,
      { id: orgId, slug },
      have
    );
  }
);

export const readOrgSetsNow = command(
  org.extend({
    parts: z
      .array(z.enum(['catalogue', 'standing', 'activity']))
      .min(1)
      .max(3),
  }),
  async ({ orgId, slug, parts }) => {
    const event = getRequestEvent();
    const api = requestApi(event);
    // Your standing and activity are only ever asked for someone signed in.
    const asked = event.locals.user
      ? parts
      : parts.filter((p) => p === 'catalogue');
    // The logo and the look are the org's own (its KV-cached public info, one
    // read for both), never what the caller names.
    let info: ReturnType<typeof api.org.getPublicInfo> | undefined;
    const own = () => {
      info ??= api.org.getPublicInfo(slug);
      return info;
    };
    return readOrgSets(api, { id: orgId, slug }, asked, {
      now: new Date(),
      appIcon: async () =>
        (await readOrgAppIcon((await own())?.logoUrl, {
          platform: event.platform,
          fetch: event.fetch,
          local: dev,
        })) !== null,
      namesStages: async () => lookOf(await own()) === 'drawn',
    });
  }
);
