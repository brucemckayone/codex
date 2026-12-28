/**
 * The way in, on a space's own address, to what somebody has there.
 *
 * The account pages are the platform's (`(platform)/account`), and a space
 * draws its own: Your membership and You. Every email about something of a
 * space, and every link that stays on the address it is on, asks for the
 * platform's path on the space, so the space answers it and sends them on.
 *
 * Signed out, they sign in first and are then sent on: the pages themselves
 * take a visitor for somebody new and show them the plans, which is no answer
 * to "your payment failed". Signed in, the page decides: Your membership sends
 * somebody who has nothing here to the plans.
 *
 * What came after the `?` goes no further. The plans start a checkout from a
 * plan named there, and no link in an email may do that.
 *
 * It is an endpoint and no page, so nothing of the space is read to answer it.
 */
import { CACHE_PRESETS } from '@codex/constants';
import { withReturn } from './joining';

export type AccountPlace = '/membership' | '/you';

export function accountDoor(place: AccountPlace) {
  return ({ locals }: { locals: App.Locals }): Response =>
    new Response(null, {
      status: 303,
      headers: {
        location: locals.user ? place : withReturn('/login', place),
        // It answers one person, and another one a moment later.
        'cache-control': CACHE_PRESETS.fresh,
      },
    });
}
