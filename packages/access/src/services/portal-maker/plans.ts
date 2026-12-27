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
  /** Before anything is written here. It only ever adds, and takes nothing away. */
  add(change: PlanChange): Promise<Added>;
  /** In the publish's own transaction: the plan's row, and who has to be told. */
  write(tx: Tx, change: PlanChange, added: Added): Promise<PortalNotice | null>;
  /** Once it is live. A failure is this one's to log and to try again. */
  retire(change: PlanChange, added: Added): Promise<void>;
}

export const NO_PLAN: PlanPrice = { monthly: null, yearly: null };
export const isSamePlan = (a: PlanPrice, b: PlanPrice): boolean =>
  a.monthly === b.monthly && a.yearly === b.yearly;
