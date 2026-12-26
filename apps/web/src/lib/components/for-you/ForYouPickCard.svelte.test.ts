/**
 * Picked's verb is its own button (Codex-4mxee.10.6; prototype H,
 * kit/feature.js `action`, kit/rows.js `pickCard`): "Watch now" or "Listen
 * now" plays it where you are, "Buy for £6" goes to buy, and the rest of the
 * card still opens its page.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { PlayablePiece } from '$lib/components/player/global-player.svelte';
import type { PickVerb, PickWords } from '$lib/for-you/takes';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL('http://of-blood-and-bones.lvh.me:3000/');
    },
  },
}));
const { start } = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock('$lib/components/player/global-player.svelte', () => ({
  player: { start },
}));
type Send = (args: { submit: () => Promise<void> }) => Promise<void>;
const { forId, sends } = vi.hoisted(() => {
  const sends: Send[] = [];
  return {
    sends,
    forId: vi.fn((_id: string) => ({
      method: 'POST',
      action: '?/remote=checkout',
      pending: 0,
      result: undefined,
      fields: { allIssues: () => undefined },
      enhance: (send: Send) => {
        sends.push(send);
        return { method: 'POST', action: '?/remote=checkout' };
      },
    })),
  };
});
vi.mock('$lib/remote/checkout.remote', () => ({
  createCheckout: { for: forId },
}));
vi.mock('$lib/components/ui/Toast', () => ({
  toast: { error: vi.fn() },
}));

import { toast } from '$lib/components/ui/Toast';
import * as m from '$paraglide/messages';
import ForYouPickCard from './ForYouPickCard.svelte';

const PLAY: PlayablePiece = {
  id: 'rec-1',
  kind: 'audio',
  title: 'The long exhale',
  href: '/content/the-long-exhale',
  poster: null,
  durationSeconds: 1320,
  line: 'Recording, 22 min',
};

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  sends.length = 0;
  vi.clearAllMocks();
});

async function draw(
  said: PickWords | null,
  verb: PickVerb,
  over: Record<string, unknown> = {}
) {
  component = mount(ForYouPickCard, {
    target: document.body,
    props: {
      href: '/content/the-long-exhale',
      title: 'The long exhale',
      image: null,
      kicker: 'Recording · 22 min',
      words: Promise.resolve(said),
      cta: 'Listen now',
      verbOf: () => verb,
      play: PLAY,
      buyId: 'rec-1',
      sizes: '50vw',
      ...over,
    } as never,
  });
  flushSync();
  await Promise.resolve();
  await Promise.resolve();
  flushSync();
}

const open: PickWords = {
  line: 'Included with membership',
  cta: null,
  locked: false,
  open: true,
};
const toBuy: PickWords = {
  line: 'A single purchase',
  cta: 'Buy for £6.00',
  locked: true,
  open: false,
};
const link = () => document.querySelector<HTMLAnchorElement>('a.fy-pick__hit');
const verbButton = () =>
  document.querySelector<HTMLButtonElement>('button.fy-pick__cta');

describe('ForYouPickCard verbs', () => {
  test('the card opens its page; its name is the title', async () => {
    await draw(open, 'play');
    expect(link()?.getAttribute('href')).toBe('/content/the-long-exhale');
    const name = document.getElementById(
      link()?.getAttribute('aria-labelledby') ?? ''
    );
    expect(name?.textContent).toBe('The long exhale');
  });

  test('Listen now is its own button, and plays it here', async () => {
    await draw(open, 'play');
    const button = verbButton();
    expect(button?.dataset.pickVerb).toBe('play');
    expect(button?.textContent?.trim()).toBe('Listen now');
    expect(button?.dataset.playId).toBe('rec-1');
    button?.click();
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.calls[0]?.[0]).toMatchObject({
      id: 'rec-1',
      kind: 'audio',
    });
  });

  test('one piece drawn twice (held over the landing page) takes two forms, never one shared', async () => {
    await draw(toBuy, 'buy');
    const first = component;
    await draw(toBuy, 'buy');
    if (first) unmount(first);
    // Kit hands one form object per key, and it takes one `<form>`.
    const keys = new Set(forId.mock.calls.map(([key]) => key));
    expect(keys.size).toBe(2);
  });

  test('a Buy whose request never got through says so, and does not take the page', async () => {
    await draw(toBuy, 'buy');
    // Kit replaces the page with its error page for whatever this lets through.
    await expect(
      sends.at(-1)?.({ submit: () => Promise.reject(new Error('dropped')) })
    ).resolves.toBeUndefined();
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      m.checkout_refusal_problem()
    );
  });

  test('Buy for is its own button, the piece’s checkout', async () => {
    await draw(toBuy, 'buy');
    const button = verbButton();
    expect(button?.dataset.pickVerb).toBe('buy');
    expect(button?.type).toBe('submit');
    expect(button?.textContent?.trim()).toBe('Buy for £6.00');
    const form = button?.closest('form');
    expect(
      form?.querySelector<HTMLInputElement>('input[name="contentId"]')?.value
    ).toBe('rec-1');
    expect(start).not.toHaveBeenCalled();
  });

  test('any other verb is the card’s own link, not a second control', async () => {
    await draw(open, 'page', { cta: 'Read now' });
    expect(verbButton()).toBeNull();
    expect(document.querySelector('.fy-pick__cta')?.textContent?.trim()).toBe(
      'Read now'
    );
    expect(document.querySelectorAll('a')).toHaveLength(1);
  });
});
