/**
 * A topic's top (Codex-4mxee.6.2): its cover over ONE wash, or, with no
 * cover, its initial on the brand's colour and no wash; a topic with no
 * words has no blurb.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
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
});
