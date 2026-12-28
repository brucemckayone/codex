/**
 * A creator's own words for the ways to pay: which ways there are now, what is
 * said of one that they left to us, and how theirs are written.
 */
import type { PortalDoc } from '@codex/shared-types';
import {
  deriveOfferPaths,
  type OfferPath,
} from '$lib/page-builder/offer-paths';
import type { SalesInput } from '$lib/portals/sales/chapters';

export type PayWay = PortalDoc['payWords']['ways'][string];
const NONE: PayWay = { name: '', line: '', points: [] };

/** The ways on sale, in the checkout's own order and in our words. */
export const oursOf = ({
  offer,
  course,
}: Pick<SalesInput, 'offer' | 'course'>): OfferPath[] =>
  deriveOfferPaths(offer, course);

export const wayOf = (doc: Pick<PortalDoc, 'payWords'>, id: string): PayWay =>
  doc.payWords.ways[id] ?? NONE;

/** One with nothing in it any more is ours again. */
export function writeWay(
  doc: Pick<PortalDoc, 'payWords'>,
  id: string,
  words: Partial<PayWay>
): void {
  const next = { ...wayOf(doc, id), ...words };
  if (next.name || next.line || next.points.length)
    doc.payWords.ways[id] = next;
  else delete doc.payWords.ways[id];
}
