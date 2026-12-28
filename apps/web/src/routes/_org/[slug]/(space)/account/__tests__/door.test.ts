/**
 * The account addresses on a space (`$lib/server/account-door`): where the
 * emails lead. Asked of the endpoints themselves, by the path a person opens.
 */
import { safeReturnPath } from '@codex/urls';
import { describe, expect, it } from 'vitest';
import { reroute } from '../../../../../../hooks';
import { GET as account } from '../+server';
import { GET as subscriptions } from '../subscriptions/+server';

type Door = (event: never) => Response | Promise<Response>;

const open = async (door: Door, address: string, signedIn: boolean) => {
  const event = {
    url: new URL(address),
    locals: { user: signedIn ? { id: 'u1' } : null },
  };
  const answer = await door(event as never);
  return {
    status: answer.status,
    to: answer.headers.get('location'),
    cache: answer.headers.get('cache-control'),
  };
};

const MARROW = 'https://of-blood-and-bones.revelations.studio';
const YOGA = 'https://yoga-studio.revelations.studio';

describe.each([
  ['/account/subscriptions', subscriptions, '/membership'],
  ['/account', account, '/you'],
] as const)('%s on a space', (path, door, place) => {
  it.each([
    MARROW,
    YOGA,
  ])('the space answers it itself at %s', async (space) => {
    const url = new URL(path, space);
    const slug = url.hostname.split('.')[0];
    expect(await reroute({ url, fetch })).toBe(`/_org/${slug}${path}`);
  });

  it('sends somebody signed in to their page here', async () => {
    expect(await open(door, `${MARROW}${path}`, true)).toEqual({
      status: 303,
      to: place,
      cache: 'private, no-store',
    });
  });

  it('asks somebody signed out to sign in, and then sends them there', async () => {
    const { status, to } = await open(door, `${MARROW}${path}`, false);
    expect(status).toBe(303);
    const login = new URL(to ?? '', MARROW);
    expect(login.origin + login.pathname).toBe(`${MARROW}/login`);
    // By the rule the sign-in itself goes by.
    expect(safeReturnPath(login.searchParams.get('redirect'))).toBe(place);
  });

  it.each([
    true,
    false,
  ])('carries no plan on (signed in: %s)', async (signedIn) => {
    const { to } = await open(
      door,
      `${MARROW}${path}?tierId=t1&for=x`,
      signedIn
    );
    expect(decodeURIComponent(to ?? '')).not.toMatch(/tierId|for=/);
  });
});
