/**
 * What a publish has done for it about a portal's monthly and yearly price, in
 * the order it is asked. Whoever sells by the month does this, not the maker.
 */
import type { PortalDocPrice, PortalNotice } from '@codex/shared-types';
import type { Tx } from '../portal-path';

export type PlanPrice = Pick<PortalDocPrice, 'monthly' | 'yearly'>;

export interface PlanChange {
  organizationId: string;
  courseId: string;
  title: string;
  /** Who publishes it. */
  userId: string;
  now: PlanPrice;
  next: PlanPrice;
  /** The same for the same publish, pressed twice. */
  key: string;
}

export interface PlanPrices<Added = unknown> {
  /**
   * Before anything is written here. It only ever adds: what isn't sold any more
   * is never put away, for people go on paying it.
   */
  add(change: PlanChange): Promise<Added>;
  /** In the publish's own transaction: the plan's row, and who has to be told. */
  write(tx: Tx, change: PlanChange, added: Added): Promise<PortalNotice | null>;
}

export const NO_PLAN: PlanPrice = { monthly: null, yearly: null };
export const isSamePlan = (a: PlanPrice, b: PlanPrice): boolean =>
  a.monthly === b.monthly && a.yearly === b.yearly;
