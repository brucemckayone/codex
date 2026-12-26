/**
 * What each plan opens, for somebody who has not joined, where the org's look
 * draws the plans: by the same rule and from the same list as Explore's
 * (`../explore/visitor.server`), each page of it the slot every visitor's read
 * already shares. It is sent after the page: the price never waits for it.
 *
 * A read that fails is nothing said: no plan is in the answer, and the page
 * stands without counts and without pieces.
 */
import { type Gives, givesOf } from '$lib/look/drawn/plans/holds';
import type { createServerApi } from '$lib/server/api';
import { readEveryPiece } from '$lib/server/kind-view';
import { logReadFailure } from '$lib/server/read-failure';
import type { TopicPortal } from '$lib/topics/page';
import { kindsOf } from '../explore/visitor.server';

export async function readGives(
  api: ReturnType<typeof createServerApi>,
  orgId: string,
  tiers: readonly { id: string }[],
  portals: Promise<TopicPortal[] | null>
): Promise<Gives> {
  if (tiers.length === 0) return {};
  try {
    const [list, all] = await Promise.all([
      readEveryPiece(api, { orgId }),
      portals,
    ]);
    return givesOf(
      {
        kinds: kindsOf(list),
        portals: all ? { ok: true, value: all } : { ok: false },
      },
      tiers
    );
  } catch (error) {
    logReadFailure('Pricing: what the plans open not read', { orgId }, error);
    return {};
  }
}
