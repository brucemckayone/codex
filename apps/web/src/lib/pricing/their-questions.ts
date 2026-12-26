import type { PricingFaqItem } from '@codex/validation';
import { getPricingQuestions } from '$lib/remote/pricing-questions.remote';

/**
 * The questions a space wrote for under its plans, asked for by its pricing
 * page once it is there. Three answers, and the page draws each its own way:
 *
 * - some: the space's own;
 * - an empty list: it wrote none, so ours stand;
 * - null: not read, whatever the reason, so none at all. Ours might say the
 *   opposite of what the space promises.
 */
export async function theirQuestions(
  slug: string
): Promise<PricingFaqItem[] | null> {
  try {
    const theirs = await getPricingQuestions(slug);
    return Array.isArray(theirs) ? theirs : null;
  } catch {
    return null;
  }
}
