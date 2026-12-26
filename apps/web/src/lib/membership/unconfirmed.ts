/**
 * A write about a plan that got no answer: the line dropped, or what came back
 * could not be read (`toCommandFailure` gives such a failure no `code`). The
 * worker may have acted all the same, so this is never "Nothing has changed":
 * the plan is read again, and it is said that it could not be confirmed. The
 * pricing page does the same (`$lib/pricing/keep.svelte`, `change.svelte`).
 */
import { toast } from '$lib/components/ui/Toast';
import { logger } from '$lib/observability';
import * as m from '$paraglide/messages';

/** Somebody said no. Without a code nobody said anything. */
export const wasAnswered = (failure: { code?: string | undefined }): boolean =>
  failure.code !== undefined;

/**
 * @param reread - Reads the plan again and shows it. Says whether it was read;
 *   if not, the page still has the old one, and the words ask for a reload.
 * @returns Whether what is on the page now is what is true.
 */
export async function sayUnconfirmed(
  what: string,
  reread: () => Promise<boolean>
): Promise<boolean> {
  logger.warn('Your membership: a change got no answer', { what });
  const read = await reread();
  toast.error(
    read
      ? m.pricing_refusal_change_unconfirmed()
      : m.pricing_refusal_change_unconfirmed_reload()
  );
  return read;
}
