/**
 * The questions under a space's plans: its own, written in the studio, or
 * these six where it has written none. For either look.
 */
import type { PricingFaqItem } from '@codex/validation';
import { getPricingFaq } from '$lib/remote/branding.remote';
import * as m from '$paraglide/messages';

/** What every space answers until it writes its own. */
export function ourQuestions(): PricingFaqItem[] {
  return [
    {
      id: 'default-access',
      question: 'When does my access start?',
      answer:
        'Immediately. The moment your payment confirms, every title included in your tier unlocks — no waiting period, no activation email to hunt down.',
      order: 0,
    },
    {
      id: 'default-cancel',
      question: 'Can I cancel anytime?',
      answer:
        'Yes. Cancel from your account in a couple of clicks and you keep access through the end of the billing period you have already paid for.',
      order: 1,
    },
    // Says what Codex-2hxff.16 makes true: an upgrade starts now, a cheaper
    // plan at the period end.
    {
      id: 'default-change-plan',
      question: m.pricing_faq_change_plan_q(),
      answer: m.pricing_faq_change_plan_a(),
      order: 2,
    },
    {
      id: 'default-payment',
      question: 'Is my payment secure?',
      answer:
        'Every transaction is processed by Stripe, the same payment infrastructure used by Amazon, Shopify, and most of the internet. The creators never see your card details.',
      order: 3,
    },
    // The two questions a buyer asks that the page could not previously
    // answer: what a membership does NOT cover, and what happens to access
    // when the payments stop. Both are material here because creators can
    // price individual titles and portals outside the membership. This is the
    // shipped default for every org that has not written its own pricing FAQ.
    {
      id: 'default-stop-paying',
      question: m.pricing_faq_stop_paying_q(),
      answer: m.pricing_faq_stop_paying_a(),
      order: 4,
    },
    {
      id: 'default-not-included',
      question: m.pricing_faq_not_included_q(),
      answer: m.pricing_faq_not_included_a(),
      order: 5,
    },
  ];
}

/**
 * What stands under the plans, from what the space answered
 * (`theirQuestions`): its own; ours where it wrote none; nothing where they
 * could not be read, for ours might say the opposite of theirs.
 */
export function questionsToShow(
  theirs: readonly PricingFaqItem[] | null | undefined
): readonly PricingFaqItem[] {
  if (!theirs) return [];
  return theirs.length > 0 ? theirs : ourQuestions();
}

/**
 * The space's own, in their order; null when it has written none, or they
 * could not be read. Either way ours stand: they are true for every space.
 */
export async function readQuestions(
  orgId: string
): Promise<PricingFaqItem[] | null> {
  try {
    const own = await getPricingFaq(orgId);
    if (!Array.isArray(own) || own.length === 0) return null;
    return [...(own as PricingFaqItem[])].sort((a, b) => a.order - b.order);
  } catch {
    return null;
  }
}
