/**
 * Sending sign in and register, for every look. Both are form actions, so
 * they work with no script; with one, this is what `use:enhance` is given.
 *
 * A REQUEST THAT FAILED KEEPS THE PAGE. Kit answers one with its error page in
 * place of the whole page, and what they had typed was gone: a tunnel, a lift,
 * a worker that is down. A refusal the server sent back is no failure: it is
 * in the page's `form`, as before.
 */
import type { SubmitFunction } from '@sveltejs/kit';
import { describeThrown } from '$lib/client-log';
import { toast } from '$lib/components/ui/Toast/toast-store';
import { logger } from '$lib/observability';
import * as m from '$paraglide/messages';

interface Ways {
  /** It did not get through. The default says so in a toast. */
  onlost?: (words: string) => void;
  /** They are in, and about to go on, there. Runs before that page is asked for. */
  onleave?: (address: string) => void;
}

export function createSending({
  onlost = (words) => toast.error(words),
  onleave,
}: Ways = {}) {
  let sending = $state(false);

  const submit: SubmitFunction = ({ cancel }) => {
    // Pressed again while it is on its way.
    if (sending) return cancel();
    sending = true;
    return async ({ result, update }) => {
      sending = false;
      if (result.type === 'error') {
        logger.warn('form.request_failed', describeThrown(result.error));
        // With a status it was answered; without one it never got there.
        onlost(
          result.status === undefined
            ? m.offline_could_not_reach()
            : m.form_request_failed()
        );
        return;
      }
      if (result.type === 'redirect') onleave?.(result.location);
      // A redirect runs every load again and goes on; a refusal fills `form`.
      await update();
    };
  };

  return {
    get sending() {
      return sending;
    },
    submit,
  };
}
