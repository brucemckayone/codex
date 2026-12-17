/**
 * FrontPurgeLater (Codex-4mxee.13): the second purge of an org's kept Front.
 *
 * The owner, 2026-12-17, on a Front left stale by a KV read in another
 * region: "Clear it again a minute later". `purgeOrgFront` purges at once
 * and hands the same addresses here, to the org's own object (one per org
 * id). This holds them and sets its one alarm `FRONT_PURGE_AGAIN_MS` out;
 * the alarm purges them again. `waitUntil` lasts at most 30 s after a
 * response, so the wait is an alarm, which runs at least once and is tried
 * again on a failure.
 *
 * A burst of writes is ONE second purge: each schedule adds its addresses
 * (at most the purger's 30, the newest kept) and moves the alarm to
 * `FRONT_PURGE_AGAIN_MS` after the latest write, since a stale read can
 * follow any of them.
 *
 * Reached only through `purgeOrgFront` in @codex/worker-utils, over the
 * FRONT_PURGE_LATER binding: nothing outside this worker can address it.
 */

import type { Bindings } from '@codex/shared-types';
import {
  FRONT_PURGE_AGAIN_MS,
  FRONT_PURGE_LATER_MAX_URLS,
  FRONT_PURGE_LATER_PATH,
  type HeldFrontPurge,
  isHeldFrontPurge,
  purgeFrontAgain,
} from '@codex/worker-utils';

/** The storage key of what the object holds until its alarm. */
const HELD = 'held';

export class FrontPurgeLater implements DurableObject {
  constructor(
    private readonly state: DurableObjectState,
    private readonly env: Bindings,
    /** Test seam: the alarm's purge. workerd passes only the first two. */
    private readonly purge: typeof purgeFrontAgain = purgeFrontAgain
  ) {}

  /**
   * POST {@link FRONT_PURGE_LATER_PATH} `{ orgId, urls }`: hold the addresses
   * and set the alarm. 204, or 400 for a body that is not one, 404 elsewhere.
   *
   * Invoked by workerd when `purgeOrgFront` fetches this object's stub, never
   * called statically, so every dead-code detector flags it.
   */
  // fallow-ignore-next-line unused-class-member
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (request.method !== 'POST' || pathname !== FRONT_PURGE_LATER_PATH) {
      return new Response(null, { status: 404 });
    }
    const body: unknown = await request.json().catch(() => null);
    if (!isHeldFrontPurge(body)) return new Response(null, { status: 400 });
    const held = await this.state.storage.get<HeldFrontPurge>(HELD);
    const urls = [...new Set([...(held?.urls ?? []), ...body.urls])].slice(
      -FRONT_PURGE_LATER_MAX_URLS
    );
    await this.state.storage.put<HeldFrontPurge>(HELD, {
      orgId: body.orgId,
      urls,
    });
    await this.state.storage.setAlarm(Date.now() + FRONT_PURGE_AGAIN_MS);
    return new Response(null, { status: 204 });
  }

  /**
   * The second purge. What is held is forgotten BEFORE the purge, so a
   * schedule that lands while it runs is held for its own alarm, never
   * dropped with this one. The purge never throws; its failure is logged.
   *
   * Invoked by workerd when the alarm set in `fetch` is due, never called
   * statically, so every dead-code detector flags it.
   */
  // fallow-ignore-next-line unused-class-member
  async alarm(): Promise<void> {
    const held = await this.state.storage.get<HeldFrontPurge>(HELD);
    await this.state.storage.delete(HELD);
    if (held) await this.purge(this.env, held);
  }
}
