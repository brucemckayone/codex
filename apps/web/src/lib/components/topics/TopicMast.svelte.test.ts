/**
 * A topic's top (Codex-4mxee.6.2): its cover over ONE wash, or, with no
 * cover, its initial on the brand's colour and no wash; a topic with no
 * words has no blurb.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { ContinueWatchingItem } from '$lib/utils/continue-watching';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import TopicMast from './TopicMast.svelte';

vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL('http://studio-alpha.lvh.me:3000/topics/ritual');
    },
    state: {},
  },
}));

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

const base = {
  orgName: 'Studio Alpha',
  orgSlug: 'studio-alpha',
  facts: '3 pieces (3 videos)',
  next: null,
  id: 'topic-part-top',
};

describe('a topic’s top', () => {
  test('with a cover: one wash behind the band and the picture beside the words', () => {
    component = mount(TopicMast, {
      target: document.body,
      props: {
        ...base,
        topic: {
          id: 't',
          name: 'Ritual',
          slug: 'ritual',
          description: 'Small acts.',
          coverImageUrl: 'https://cdn/t/cover-md.webp',
        },
      },
    });
    flushSync();
    const top = document.querySelector('.tm');
    expect(top?.hasAttribute('data-covered')).toBe(true);
    expect(document.querySelectorAll('.tm__wash')).toHaveLength(1);
    expect(document.querySelector('.tm__pic img')).not.toBeNull();
    expect(document.querySelector('h1')?.textContent).toBe('Ritual');
    expect(document.querySelector('.tm__desc')?.textContent?.trim()).toBe(
      'Small acts.'
    );
  });

  test('with no cover and no words: its initial, no wash, no blurb', () => {
    component = mount(TopicMast, {
      target: document.body,
      props: {
        ...base,
        topic: {
          id: 't',
          name: 'breath',
          slug: 'breath',
          description: null,
          coverImageUrl: null,
        },
      },
    });
    flushSync();
    expect(document.querySelector('.tm')?.hasAttribute('data-covered')).toBe(
      false
    );
    expect(document.querySelector('.tm__wash')).toBeNull();
    expect(document.querySelector('.tm__mark')?.textContent).toBe('B');
    expect(document.querySelector('.tm__desc')).toBeNull();
  });

  test('a long name and blurb: the name steps down, the blurb folds behind More', () => {
    const long = 'Rituals of the threshold, the hearth and the long night';
    component = mount(TopicMast, {
      target: document.body,
      props: {
        ...base,
        topic: {
          id: 't',
          name: long,
          slug: 'long',
          description: 'x'.repeat(200),
          coverImageUrl: null,
        },
      },
    });
    flushSync();
    expect(document.querySelector('h1')?.getAttribute('data-len')).toBe('long');
    const more = document.querySelector<HTMLButtonElement>('.tm__fold');
    expect(more?.getAttribute('aria-expanded')).toBe('false');
    more?.click();
    flushSync();
    expect(more?.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.tm__desc')?.hasAttribute('data-open')).toBe(
      true
    );
  });

  // Prototype H's top band, for a person with a piece under way here: Carry on,
  // the piece, how long is left, its own verb, and the next one under way.
  test('a piece under way: Carry on, the time left, its verb, and the next one', () => {
    const under = (id: string, title: string): ContinueWatchingItem => ({
      id,
      title,
      slug: id,
      organizationSlug: 'studio-alpha',
      thumbnail: null,
      contentType: 'audio',
      duration: 0,
      progress: {
        positionSeconds: 120,
        durationSeconds: 720,
        completed: false,
        percentComplete: 17,
        updatedAt: '2026-12-13T10:00:00.000Z',
      } as ContinueWatchingItem['progress'],
      accessType: 'subscription',
      purchaseDisputedAt: null,
    });
    component = mount(TopicMast, {
      target: document.body,
      props: {
        ...base,
        topic: {
          id: 't',
          name: 'Ritual',
          slug: 'ritual',
          description: null,
          coverImageUrl: null,
        },
        next: {
          how: 'carry',
          item: under('drum', 'Drum journey'),
          also: under('smoke', 'Copal and smoke'),
        },
      },
    });
    flushSync();
    const band = document.querySelector('.tm__next[data-how="carry"]');
    expect(band?.querySelector('.tm__label')?.textContent).toBe('Carry on');
    expect(band?.querySelector('.tm__piece')?.textContent).toContain(
      'Drum journey'
    );
    expect(band?.querySelector('.tm__piece')?.textContent).toContain(
      '10 min left'
    );
    expect(band?.querySelector('.tm__go')?.textContent).toBe('Keep listening');
    expect(band?.querySelector('.tm__also a')?.textContent).toBe(
      'Copal and smoke'
    );
  });

  // The owner, 2026-12-17: "Stream it too". While the rows are on their way
  // the top keeps Carry on's box: the same parts, the pieces' own words
  // where the topic lists them, and a bar where how far you are lands.
  test('Carry on on its way: the same box, the titles and the verb now, a bar for how far', () => {
    const listed = {
      id: 'drum',
      slug: 'drum',
      title: 'Drum journey',
      contentType: 'audio' as const,
      thumbnail: null,
      durationSeconds: 600,
      publishedAt: null,
      featured: false,
      categorySlugs: ['ritual'],
      creator: { id: 'ada', name: 'Ada' },
    };
    component = mount(TopicMast, {
      target: document.body,
      props: {
        ...base,
        topic: {
          id: 't',
          name: 'Ritual',
          slug: 'ritual',
          description: null,
          coverImageUrl: null,
        },
        next: { how: 'waiting', pieces: [listed, null] },
      },
    });
    flushSync();
    const band = document.querySelector('.tm__next[data-how="waiting"]');
    expect(band?.querySelector('.tm__label')?.textContent).toBe('Carry on');
    expect(band?.querySelector('.tm__piece b')?.textContent).toBe(
      'Drum journey'
    );
    expect(band?.querySelector('.tm__piece .skeleton')).not.toBeNull();
    expect(band?.querySelector('.tm__piece')?.textContent).not.toContain(
      'left'
    );
    expect(band?.querySelector('.tm__track')).not.toBeNull();
    expect(band?.querySelector('.tm__go')?.textContent).toBe('Keep listening');
    // The second is under way too, but not listed here: its line, as a bar.
    expect(band?.querySelector('.tm__also .skeleton')).not.toBeNull();
  });
});
