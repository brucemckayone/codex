/**
 * A card whose whole body plays it here (Codex-4mxee.10.6; prototype H,
 * kit/app.js `ct-item`: "a tap on a Continue card RESUMES"): For you's
 * Continue. Its one action, the title stretched over the card, is a button
 * that starts the small player, named as H's play is; an article, or a card
 * that cannot play here, keeps its link to the page.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { start } = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock('$lib/components/player/global-player.svelte', () => ({
  hasPlayerHost: () => true,
  player: { start },
}));
// MARROW's style: the card styles' one card, which plays here.
vi.mock('$lib/card-styles/context', () => ({
  getCardStyleContext: () => ({ style: 'smoke', vars: {} }),
}));

import ContentCard from './ContentCard.svelte';

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  start.mockClear();
});

function draw(props: Record<string, unknown>) {
  component = mount(ContentCard, {
    target: document.body,
    props: {
      variant: 'resume',
      id: 'c1',
      title: 'The cenote descent',
      thumbnail: null,
      contentType: 'audio',
      duration: 1320,
      href: '/content/the-cenote-descent',
      progress: {
        positionSeconds: 300,
        durationSeconds: 1320,
        completed: false,
        percentComplete: 23,
        updatedAt: '2026-12-10T09:00:00.000Z',
      },
      ...props,
    } as never,
  });
  flushSync();
}

const link = () => document.querySelector<HTMLElement>('.sc__link');

describe('ContentCard bodyPlays', () => {
  test('the whole card is a button that plays it here, named as H’s', () => {
    draw({ bodyPlays: true });
    const action = link();
    expect(action?.tagName).toBe('BUTTON');
    expect(action?.getAttribute('aria-label')).toBe(
      'Continue The cenote descent'
    );
    action?.click();
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.calls[0]?.[0]).toMatchObject({
      id: 'c1',
      kind: 'audio',
      href: '/content/the-cenote-descent',
    });
  });

  test('without it, the card still opens its page', () => {
    draw({});
    expect(link()?.tagName).toBe('A');
    expect(link()?.getAttribute('href')).toBe('/content/the-cenote-descent');
  });

  test('an article opens, as H’s does', () => {
    draw({ bodyPlays: true, contentType: 'article' });
    expect(link()?.tagName).toBe('A');
    link()?.addEventListener('click', (event) => event.preventDefault());
    link()?.click();
    expect(start).not.toHaveBeenCalled();
  });
});
