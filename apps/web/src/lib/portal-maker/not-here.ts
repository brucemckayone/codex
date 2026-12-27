/**
 * Selling, showing on the landing page and deleting have no request of the
 * maker's yet. The old list does all three, so it is said and led to.
 */
import { goto } from '$app/navigation';
import { toast } from '$lib/components/ui/Toast/toast-store';
import * as m from '$paraglide/messages';

export function notHere(): void {
  toast.add({
    title: m.portal_maker_not_here(),
    variant: 'neutral',
    action: {
      label: m.portal_maker_not_here_go(),
      onPress: () => void goto('/studio/journeys'),
    },
  });
}
