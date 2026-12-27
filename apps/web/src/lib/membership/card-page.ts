/**
 * To the card's own page, at Stripe, and back to `returnUrl`: from a
 * membership whose payment is due, and from a piece one that failed has shut.
 */
import { toast } from '$lib/components/ui/Toast';
import { openBillingPortal } from '$lib/remote/account.remote';
import * as m from '$paraglide/messages';

/** Whether they are on their way. Where it did not open, that is said. */
export async function openCardPage(returnUrl: string): Promise<boolean> {
  try {
    const { url } = await openBillingPortal({ returnUrl });
    window.location.assign(url);
    return true;
  } catch {
    toast.error(m.membership_card_open_failed());
    return false;
  }
}
