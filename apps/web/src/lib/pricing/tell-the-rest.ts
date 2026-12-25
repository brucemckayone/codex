/**
 * A plan was changed, kept, taken up again or resumed here: what else shows it
 * reads it again. The account page's own list, and this browser's copies of
 * the library and the membership.
 */
import { invalidate } from '$app/navigation';
import { invalidateCollection } from '$lib/collections';

export const tellTheRest = () =>
  Promise.all([
    invalidate('account:subscriptions'),
    invalidateCollection('library'),
    invalidateCollection('subscription'),
  ]);
