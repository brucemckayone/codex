/**
 * A topic's Other topics (prototype H, `.tp-plate`): one plate a topic, each a
 * way in to its page (`data-topic-way`, its picture `data-topic-pic`), its
 * name, blurb and count; no cover, its initial.
 */
import { afterEach, describe, expect, test } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import TopicPlates from './TopicPlates.svelte';

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

const COVER = 'https://cdn.example.test/categories/ritual/md.webp';

describe('Other topics as plates', () => {
  test('a plate a topic, each a way in to its page', () => {
    component = mount(TopicPlates, {
      target: document.body,
      props: {
        id: 'topic-part-others',
        title: 'Other topics',
        topics: [
          {
            id: 't1',
            name: 'Ritual',
            slug: 'ritual',
            description: 'Small acts.',
            coverImageUrl: COVER,
            contentCount: 5,
          },
          {
            id: 't2',
            name: 'Sound & Vibration',
            slug: 'sound & vibration',
            contentCount: 1,
          },
        ],
      },
    });
    flushSync();

    const part = document.querySelector('[data-part="others"]');
    expect(part?.id).toBe('topic-part-others');
    expect(part?.querySelector('h2')?.textContent).toBe('Other topics');

    const plates = [
      ...document.querySelectorAll<HTMLAnchorElement>('a.tpl-plate'),
    ];
    expect(plates.map((a) => a.dataset.topicWay)).toEqual([
      'ritual',
      'sound & vibration',
    ]);
    expect(plates[1]?.getAttribute('href')).toBe(
      '/topics/sound%20%26%20vibration'
    );
    for (const plate of plates)
      expect(plate.querySelector('[data-topic-pic]')).not.toBeNull();

    expect(plates[0]?.querySelector('img')?.getAttribute('sizes')).toBeTruthy();
    expect(plates[0]?.textContent).toContain('Small acts.');
    expect(plates[0]?.querySelector('.tpl-plate__count')?.textContent).toBe(
      '5 pieces'
    );
    // No cover: the initial, no picture.
    expect(plates[1]?.querySelector('img')).toBeNull();
    expect(plates[1]?.querySelector('.tpl-plate__mark')?.textContent).toBe('S');
    expect(plates[1]?.querySelector('.tpl-plate__count')?.textContent).toBe(
      '1 piece'
    );
  });

  test('more than four: the arrows sit in the head, never over a plate (H)', () => {
    const topics = ['a', 'b', 'c', 'd', 'e'].map((slug) => ({
      id: slug,
      name: slug.toUpperCase(),
      slug,
      contentCount: 2,
    }));
    component = mount(TopicPlates, {
      target: document.body,
      props: { id: 'topic-part-others', title: 'Other topics', topics },
    });
    flushSync();
    const head = document.querySelector('.tpl__head');
    expect(head?.querySelector('h2')?.id).toBe('topic-part-others-h');
    expect(head?.querySelectorAll('.carousel__step')).toHaveLength(2);
    expect(document.querySelector('.carousel__arrow')).toBeNull();
  });

  test('four or fewer: no arrows at all', () => {
    const topics = ['a', 'b'].map((slug) => ({ id: slug, name: slug, slug }));
    component = mount(TopicPlates, {
      target: document.body,
      props: { id: 'topic-part-others', title: 'Other topics', topics },
    });
    flushSync();
    expect(document.querySelector('.carousel__step')).toBeNull();
    expect(document.querySelector('.carousel__arrow')).toBeNull();
  });
});
