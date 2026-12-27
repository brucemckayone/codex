/**
 * One drawn card, as a keyboard and a screen reader meet it: its title is a
 * heading you can go to, the press is in the heading, and what stands under
 * the title is read and not replaced by the button's name. How it looks, and
 * that the press covers the picture, is seen in a browser.
 */
import { createRawSnippet } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayablePiece } from '$lib/components/player/global-player.svelte';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const held = vi.hoisted(() => ({
  player: {
    piece: null as { id: string } | null,
    paused: true,
    started: false,
    start: vi.fn(),
    toggle: vi.fn(),
  },
}));
vi.mock('$lib/components/player/global-player.svelte', () => ({
  hasPlayerHost: () => true,
  player: held.player,
}));

const { readOn } = vi.hoisted(() => ({ readOn: vi.fn() }));
vi.mock('../piece/read-on', () => ({ readOn }));

import Card from './Card.svelte';

const PLAYS: PlayablePiece = {
  id: 'a',
  kind: 'video',
  title: 'Ceremonial Cacao',
  href: '/content/a',
  poster: null,
  durationSeconds: 1200,
  line: 'Film, 20 min',
};

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  held.player.piece = null;
  held.player.paused = true;
  vi.clearAllMocks();
});

function draw(over: Record<string, unknown> = {}) {
  component = mount(Card, {
    target: document.body,
    props: {
      id: 'a',
      title: 'Ceremonial Cacao',
      href: '/content/a',
      image: null,
      kind: 'video',
      what: 'Film, 20 min',
      ...over,
    } as never,
  });
  flushSync();
}
const heading = () => document.querySelector('h3');
/** What the title's link or button is described by, as words. */
const told = () =>
  (heading()?.firstElementChild?.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent?.trim() ?? '?')
    .join(' ')
    .replace(/\s+/g, ' ');
/** Every word that is inside the press, and so is replaced by its name. */
const pressed = () =>
  document.querySelector('.cd__a')?.textContent?.replace(/\s+/g, ' ').trim();

describe('a drawn card', () => {
  it('is a heading with its link in it, and says what it is and how it is had', () => {
    draw({ how: '£12.99 to keep', finished: true });
    const link = heading()?.querySelector('a');
    expect(link?.getAttribute('href')).toBe('/content/a');
    expect(link?.hasAttribute('data-peek')).toBe(true);
    // The phone's sheet takes its title from the link: the title, only.
    expect(pressed()).toBe('Ceremonial Cacao');
    expect(told()).toBe(`${m.drawn_finished()} Film, 20 min £12.99 to keep`);
  });

  it('under way, says its place and what is left, beside a button named for what it does', () => {
    draw({ what: '', at: 0.4, carry: { left: '12 min left', plays: PLAYS } });
    const button = heading()?.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe(
      m.drawn_carry_play({ title: 'Ceremonial Cacao' })
    );
    expect(pressed()).toBe('Ceremonial Cacao');
    expect(told()).toBe('12 min left');
    const place = document.querySelector('[role="progressbar"]');
    expect(place?.getAttribute('aria-valuenow')).toBe('40');
    expect(place?.closest('button, a')).toBeNull();
    button?.click();
    expect(held.player.start).toHaveBeenCalledTimes(1);
  });

  it('a read under way opens at their place, and in a tab of its own at its top', () => {
    const press = (over: Record<string, unknown>, how: MouseEventInit = {}) => {
      draw({ what: '', at: 0.4, ...over });
      const link = heading()?.querySelector('a');
      link?.addEventListener('click', (event) => event.preventDefault());
      link?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, ...how })
      );
      if (component) unmount(component);
      component = null;
    };
    const carry = { left: 'Past half way', plays: null };
    press({ kind: 'written', carry }, { metaKey: true });
    // In any other list it is opened to be looked at.
    press({ kind: 'written' });
    // A film that is held opens its page, and is not read.
    press({ kind: 'video', carry });
    expect(readOn).not.toHaveBeenCalled();
    press({ kind: 'written', carry });
    expect(readOn).toHaveBeenCalledWith('a', 0.4);
  });

  it('held, says so, and is a link to its page and not a button that plays', () => {
    draw({ what: '', at: 0.4, carry: { left: m.drawn_held(), plays: null } });
    expect(document.querySelector('button')).toBeNull();
    expect(told()).toBe(m.drawn_held());
    expect(pressed()).toBe('Ceremonial Cacao');
  });

  it('keeps its menu a button of its own, after the link and outside it', () => {
    draw({
      menu: createRawSnippet(() => ({
        render: () => '<button class="cd__more">More</button>',
      })),
    });
    const more = document.querySelector('.cd__more');
    expect(more?.closest('.cd')).not.toBeNull();
    expect(more?.closest('.cd__a, h3')).toBeNull();
    expect(
      (heading() as Element).compareDocumentPosition(more as Element) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
