/**
 * A person's plans, as the platform's account page asks for them before the
 * account is deleted (`GET /api/user/account/plans`). Dates are ISO.
 */

/**
 * Where a plan stands. All but `ending` still renew, so the account can't be
 * deleted: `due` is tried again, `paused` can start again, and `held` goes on
 * if the dispute about its payment is won.
 */
export type AccountPlanState = 'renews' | 'due' | 'paused' | 'held' | 'ending';

export interface AccountPlan {
  /** Our row's id. */
  id: string;
  kind: 'membership' | 'portal';
  /** The plan's name in its space, or the portal's title. */
  name: string;
  interval: 'month' | 'year';
  state: AccountPlanState;
  /** When it is billed next; null unless it `renews`. */
  renewsAt: string | null;
  /** Set to end, and paid for until then; null when nothing is left. */
  openUntil: string | null;
  /** Null for a portal of no space. */
  space: { name: string; slug: string; closed: boolean } | null;
}
