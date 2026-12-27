/**
 * What one press does under a pick. A price is the checkout itself: the same
 * form as today's pick (`ForYouPickCard.svelte.test.ts`), with its wait and
 * its refusal in words. The checkout is a stand-in here: nothing is asked of
 * Stripe.
 */
import { createSubscriber } from 'svelte/reactivity';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ForYouAccess, ForYouPiece } from '$lib/for-you/types';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://of-blood-and-bones.lvh.me:3000/') },
}));
vi.mock('$lib/components/player/global-player.svelte', () => ({
  hasPlayerHost: () => true,
  player: { piece: null, paused: true, started: false },
}));
const said = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('$lib/components/ui/Toast', () => ({ toast: said }));
vi.mock('$lib/components/ui/Toast/toast-store', () => ({ toast: said }));

const shop = vi.hoisted(() => ({
  keys: [] as string[],
  pending: 0,
  result: undefined as { success: false; code?: string } | undefined,
  /** The request itself; it rejects when the line drops. */
  asked: vi.fn<() => Promise<void>>(),
  /** What Kit does when a form's own function throws: its error page. */
  errorPage: vi.fn(),
  changed: () => {},
  read: () => {},
}));
vi.mock('$lib/remote/checkout.remote', () => ({
  createCheckout: {
    for(key: string) {
      shop.keys.push(key);
      return {
        method: 'POST',
        action: '?/remote=checkout',
        enhance: (
          run: (form: { submit: () => Promise<void> }) => Promise<void>
        ) => ({
          method: 'POST',
          action: '?/remote=checkout',
          onsubmit: (event: SubmitEvent) => {
            event.preventDefault();
            run({ submit: async () => shop.asked() }).catch(shop.errorPage);
          },
        }),
        get pending() {
          shop.read();
          return shop.pending;
        },
        get result() {
          shop.read();
          return shop.result;
        },
      };
    },
  },
}));
shop.read = createSubscriber((update) => {
  shop.changed = update;
});

import PickVerb from './PickVerb.svelte';

const PIECE = {
  id: 'p1',
  slug: 'fire-ceremony',
  title: 'Fire Ceremony',
  contentType: 'video',
  mediaItem: { durationSeconds: 1200, thumbnailUrl: null },
  isFree: false,
  isPurchasable: true,
  priceCents: 1299,
  isTierGated: false,
  isFollowerGated: false,
  isTeamOnly: false,
  includedInTierIds: null,
} as unknown as ForYouPiece;
const HOLDS: ForYouAccess = {
  team: false,
  tierId: null,
  following: true,
  bought: [],
};

const drawn: ReturnType<typeof mount>[] = [];
afterEach(() => {
  while (drawn.length) {
    const component = drawn.pop();
    if (component) unmount(component);
  }
  document.body.innerHTML = '';
  Object.assign(shop, { keys: [], pending: 0, result: undefined });
  vi.clearAllMocks();
});

function draw(piece: ForYouPiece, access: ForYouAccess | null = HOLDS) {
  drawn.push(
    mount(PickVerb, {
      target: document.body,
      props: {
        piece,
        href: '/content/fire-ceremony',
        access: access ? { ok: true, value: access } : { ok: false },
      } as never,
    })
  );
  flushSync();
}
function now(change: Partial<Pick<typeof shop, 'pending' | 'result'>>) {
  Object.assign(shop, change);
  shop.changed();
  flushSync();
}
const button = () => document.querySelector('button') as HTMLButtonElement;
const words = () => button().textContent?.replace(/\s+/g, ' ').trim();
const KEEP = `${m.drawn_pick_keep({ price: '£12.99' })}${m.drawn_portal_of({ title: 'Fire Ceremony' })}`;

describe('what one press does under a pick', () => {
  it('with a price, is the checkout, and comes back to this page', () => {
    draw(PIECE);
    expect(words()).toBe(KEEP);
    expect(document.querySelector('a')).toBeNull();
    const sent = new FormData(button().form as HTMLFormElement);
    expect(sent.get('contentId')).toBe('p1');
    expect(sent.get('cancelUrl')).toBe(
      'http://of-blood-and-bones.lvh.me:3000/'
    );
    button().click();
    expect(shop.asked).toHaveBeenCalledTimes(1);
  });

  it('says it is on its way, keeps the focus, and asks once', () => {
    draw(PIECE);
    button().focus();
    button().click();
    now({ pending: 1 });
    expect(words()).toContain(m.common_loading());
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(button());
    button().click();
    expect(shop.asked).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ALREADY_PURCHASED', m.checkout_refusal_owned()],
    [undefined, m.checkout_refusal_problem()],
  ])('a refusal (%s) is in words, once it is back', (code, refusal) => {
    draw(PIECE);
    now({ pending: 1, result: { success: false, code } });
    expect(said.error).not.toHaveBeenCalled();
    now({ pending: 0 });
    expect(said.error).toHaveBeenCalledTimes(1);
    expect(said.error).toHaveBeenCalledWith(refusal);
    expect(words()).toBe(KEEP);
  });

  it('a line that drops leaves the page where it was, and says so', async () => {
    shop.asked.mockRejectedValueOnce(new Error('Failed to fetch'));
    draw(PIECE);
    button().click();
    await vi.waitFor(() =>
      expect(said.error).toHaveBeenCalledWith(m.offline_could_not_reach())
    );
    expect(shop.errorPage).not.toHaveBeenCalled();
    expect(words()).toBe(KEEP);
  });

  it('one piece drawn twice has two forms, never one shared', () => {
    draw(PIECE);
    draw(PIECE);
    expect(new Set(shop.keys).size).toBe(2);
  });

  it('buys nothing for whoever has it, or when what they hold was not read', () => {
    draw(PIECE, { ...HOLDS, bought: ['p1'] });
    draw(PIECE, null);
    expect(document.querySelector('form')).toBeNull();
    expect(document.querySelector('a')?.getAttribute('href')).toBe(
      '/content/fire-ceremony'
    );
  });
});
