import { describe, expect, it } from 'vitest';
import { linkedTopic, toTopicItem } from './topic-item';

const share = {
  url: 'https://content-api.test/api/content/public/share/topic/t1/a.jpg',
  width: 1200,
  height: 675,
  alt: 'Ritual',
};
const row = {
  id: 't1',
  name: 'Ritual',
  slug: 'ritual',
  description: 'Small things.',
  leadIn: 'To mend',
  icon: 'leaf',
  sortOrder: 4,
  coverImageUrl: 'https://cdn.test/ritual/md.webp',
  contentCount: 3,
  share,
};

describe('a topic, as the pages have it', () => {
  it('says nothing in a list of what a link to it shows', () => {
    expect(Object.keys(toTopicItem(row)).sort()).toEqual([
      'contentCount',
      'coverImageUrl',
      'description',
      'id',
      'leadIn',
      'name',
      'slug',
    ]);
  });

  it('says it on the page of its own', () => {
    expect(linkedTopic([{ ...row, slug: 'other' }, row], 'ritual')).toEqual({
      name: 'Ritual',
      slug: 'ritual',
      description: 'Small things.',
      coverImageUrl: 'https://cdn.test/ritual/md.webp',
      share,
    });
  });

  it('is none where the address names none, or one that is not there', () => {
    expect(linkedTopic([row], null)).toBeNull();
    expect(linkedTopic([row], 'gone')).toBeNull();
    expect(linkedTopic(null, 'ritual')).toBeNull();
  });
});
