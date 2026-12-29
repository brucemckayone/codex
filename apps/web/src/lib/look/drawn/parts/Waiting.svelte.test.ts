/**
 * What waits has the bones of what comes: the same boxes, by the same
 * classes, in the same order, so the styles give both the same size at every
 * width. (The sizes themselves were measured in a browser with the answers
 * held back; jsdom lays nothing out.)
 */
import { createRawSnippet } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ForYouPiece } from '$lib/for-you/types';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://of-blood-and-bones.lvh.me:3000/') },
}));
vi.mock('$lib/remote/checkout.remote', () => ({
  createCheckout: {
    for: () => {
      const form = { method: 'POST', action: '?/remote=checkout' };
      return { ...form, enhance: () => form, pending: 0 };
    },
  },
}));

import Card from './Card.svelte';
import ListItem from './ListItem.svelte';
import PickVerb from './PickVerb.svelte';
import Row from './Row.svelte';
import Waiting from './Waiting.svelte';

const drawn: ReturnType<typeof mount>[] = [];
afterEach(() => {
  while (drawn.length) {
    const component = drawn.pop();
    if (component) unmount(component);
  }
  document.body.innerHTML = '';
});
function draw(component: unknown, props: Record<string, unknown>): Element {
  const target = document.createElement('div');
  document.body.appendChild(target);
  drawn.push(mount(component as never, { target, props: props as never }));
  flushSync();
  return target;
}

/** The boxes that give a part its size, outside in. A form drawn as `contents` has none. */
const BONES =
  /^(row|row__h|row__s|row__m|row__r|cd|cd--\w+|cd__p|cd__at|cd__t|cd__m|cd__go|it|it__a|it__p|it__w|it__t|it__m|fy-[a-z]+(__p)?|ink-edge|ink-line)$/;
const bones = (root: Element | null): string[] =>
  [...(root?.querySelectorAll('*') ?? [])]
    .map((el) => [...el.classList].filter((name) => BONES.test(name)).join('.'))
    .filter(Boolean);

const piece = {
  id: 'p',
  slug: 'p',
  title: 'Fire Ceremony',
  contentType: 'video',
  mediaItem: { durationSeconds: 600, thumbnailUrl: null },
  isFree: false,
  isPurchasable: true,
  priceCents: 1299,
  isTierGated: false,
  isFollowerGated: false,
  isTeamOnly: false,
  includedInTierIds: null,
} as unknown as ForYouPiece;
const access = {
  ok: true,
  value: { team: false, tierId: null, following: true, bought: [] },
};
const card = {
  id: 'p',
  title: 'Fire Ceremony',
  href: '/content/p',
  image: null,
  kind: 'video',
  what: 'Film, 10 min',
};

/** A snippet that draws other components in a row's place. */
const cardOf = (parts: [unknown, Record<string, unknown>][]) =>
  createRawSnippet(() => ({
    render: () => '<i></i>',
    setup: (anchor) => {
      const made = parts.map(([part, props]) =>
        mount(part as never, {
          target: anchor.parentElement as Element,
          props: props as never,
        })
      );
      anchor.remove();
      return () => {
        for (const component of made) unmount(component);
      };
    },
  }));

describe('what waits', () => {
  it.each([
    [3, 'tall', 3],
    [2, 'wide', 2],
  ])('for %i picks: a row of %s cards, each with its verb', (count, shape, cols) => {
    const items = Array.from({ length: count }, (_, i) => String(i));
    const comes = draw(Row, {
      title: 'Picked by MARROW',
      class: 'fy-picked',
      level: 3,
      cols,
      items,
      key: (id: string) => id,
      card: cardOf([
        [Card, { ...card, level: 4, shape }],
        [PickVerb, { piece, href: '/content/p', access }],
      ]),
    });
    const waits = draw(Waiting, { shape: 'picked', count });
    expect(bones(waits)).toEqual(bones(comes));
    expect(
      waits
        .querySelector<HTMLElement>('.row__r')
        ?.style.getPropertyValue('--cols')
    ).toBe(String(cols));
    // The verb is as tall as something you can press.
    expect(waits.querySelectorAll('.dr-wait__verb')).toHaveLength(count);
  });

  it('for what is under way: a row of cards, each with the line of how far', () => {
    const comes = draw(Row, {
      title: 'Carry on',
      link: { href: '/library', label: 'Your library' },
      items: ['0', '1'],
      key: (id: string) => id,
      card: cardOf([
        [
          Card,
          { ...card, at: 0.4, carry: { left: '6 min left', plays: null } },
        ],
      ]),
    });
    const waits = draw(Waiting, { shape: 'carry', count: 2 });
    // What is left stands where what it is would: one line, the same size.
    expect(bones(waits)).toEqual(
      bones(comes)
        .map((name) => name.replace('cd__go', 'cd__m'))
        .map((name) => name.replace(/\.cd--(go|at)/g, ''))
    );
  });

  it('for what is new: lines, and for the topics: topics, three across', () => {
    const list = document.createElement('ul');
    document.body.appendChild(list);
    drawn.push(
      mount(ListItem as never, {
        target: list,
        props: { ...card, say: 'Film, 10 min' } as never,
      })
    );
    flushSync();
    const lines = draw(Waiting, { shape: 'new', count: 1 });
    expect(lines.querySelector('.card-row.fy-new > .list')).not.toBeNull();
    expect(bones(lines.querySelector('.list'))).toEqual(bones(list));

    const topics = draw(Waiting, { shape: 'topics', count: 6 });
    expect(
      topics.querySelectorAll('.card-row.fy-topics > ul > li > .fy-t')
    ).toHaveLength(6);
  });

  it('is never read out', () => {
    for (const shape of [
      'cards',
      'carry',
      'picked',
      'new',
      'topics',
      'gates',
      'band',
    ]) {
      const root = draw(Waiting, { shape }).firstElementChild;
      expect(root?.getAttribute('aria-hidden')).toBe('true');
    }
  });
});
