/**
 * What a piece's page says of itself, asked of the head it writes. The same
 * for either look, so it is asked here once. Which file is the picture is the
 * page's own test (`ContentDetailView.svelte.test.ts`).
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import PieceHead from './PieceHead.svelte';

type Props = Parameters<typeof PieceHead>[1];

const STILL =
  'https://cdn.example.test/c1/thumbnail/2400x1350-0a1b2c3d/md.webp';
const URL_OF = 'http://space.test/content/morning-somatic-flow';

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
});

function draw(
  content: Partial<Props['content']> = {},
  props: Partial<Props> = {}
) {
  component = mount(PieceHead, {
    target: document.body,
    props: {
      content: {
        title: 'Morning Somatic Flow',
        contentType: 'video',
        description: 'A gentle start.',
        publishedAt: '2026-11-02T08:00:00.000Z',
        createdAt: '2026-10-01T08:00:00.000Z',
        thumbnailUrl: STILL,
        mediaItem: { durationSeconds: 754 },
        ...content,
      },
      url: URL_OF,
      titleSuffix: 'MARROW',
      creatorName: 'Luzura Peralta',
      ...props,
    },
  });
  flushSync();
  const said = (css: string, attr = 'content') =>
    document.head.querySelector(css)?.getAttribute(attr) ?? null;
  const data = document.head.querySelector(
    'script[type="application/ld+json"]'
  )?.textContent;
  return {
    said,
    data: data ? (JSON.parse(data) as Record<string, unknown>) : null,
  };
}

describe('the head of a piece’s page', () => {
  it('names it, its address and its picture', () => {
    const { said, data } = draw();
    expect(document.title).toBe('Morning Somatic Flow | MARROW');
    expect(said('link[rel="canonical"]', 'href')).toBe(URL_OF);
    expect(said('meta[property="og:url"]')).toBe(URL_OF);
    expect(said('meta[name="description"]')).toBe('A gentle start.');
    expect(said('meta[property="og:image:width"]')).not.toBeNull();
    expect(data).toMatchObject({
      name: 'Morning Somatic Flow',
      url: URL_OF,
      image: said('meta[property="og:image"]'),
      author: { '@type': 'Person', name: 'Luzura Peralta' },
      datePublished: '2026-11-02T08:00:00.000Z',
    });
  });

  it.each([
    ['video', 'video.other', 'VideoObject'],
    ['audio', 'music.song', 'AudioObject'],
    ['written', 'article', 'Article'],
  ])('says what kind it is: %s', (contentType, og, schema) => {
    const { said, data } = draw({ contentType });
    expect(said('meta[property="og:type"]')).toBe(og);
    expect(data?.['@type']).toBe(schema);
  });

  it.each([
    [754, 'PT12M34S'],
    [3600, 'PT1H'],
    [5, 'PT5S'],
    [0, undefined],
    [null, undefined],
  ])('says how long it is: %s seconds', (durationSeconds, said) => {
    expect(draw({ mediaItem: { durationSeconds } }).data?.duration).toBe(said);
  });

  it('names the picture made for links where there is one, and its size when it is known', () => {
    const url = 'https://content-api.test/api/content/public/share/piece/p/';
    const { said, data } = draw({
      share: { url: `${url}a.jpg`, width: 1200, height: 675, alt: 'A piece' },
    });
    expect(said('meta[property="og:image"]')).toBe(`${url}a.jpg`);
    expect(said('meta[property="og:image:width"]')).toBe('1200');
    expect(said('meta[property="og:image:height"]')).toBe('675');
    expect(data?.image).toBe(`${url}a.jpg`);
  });

  it('claims no size for one whose size is not known', () => {
    const { said } = draw({
      share: {
        url: 'https://x/picture.jpg',
        width: null,
        height: null,
        alt: '',
      },
    });
    expect(said('meta[property="og:image"]')).toBe('https://x/picture.jpg');
    expect(said('meta[property="og:image:width"]')).toBeNull();
    expect(said('meta[property="og:image:height"]')).toBeNull();
  });

  it('says nothing it does not know', () => {
    const { said, data } = draw(
      {
        description: null,
        thumbnailUrl: null,
        mediaItem: null,
        publishedAt: null,
        createdAt: null,
      },
      { creatorName: null }
    );
    expect(said('meta[name="description"]')).toBeNull();
    expect(said('meta[property="og:image"]')).toBeNull();
    expect(Object.keys(data ?? {}).sort()).toEqual([
      '@context',
      '@type',
      'name',
      'url',
    ]);
  });

  it('asks for the page’s first picture early, when the page says which', () => {
    expect(draw().said('link[rel="preload"]', 'href')).toBeNull();
    if (component) unmount(component);
    const { said } = draw(
      {},
      { preload: { href: STILL, srcset: `${STILL} 640w`, sizes: '100vw' } }
    );
    expect(said('link[rel="preload"]', 'href')).toBe(STILL);
    expect(said('link[rel="preload"]', 'imagesizes')).toBe('100vw');
  });

  it('is only a title, and not to be listed, in the creator’s own preview', () => {
    const { said, data } = draw({}, { preview: true });
    expect(document.title).toBe('Morning Somatic Flow | MARROW');
    expect(said('meta[name="robots"]')).toBe('noindex');
    expect(said('link[rel="canonical"]', 'href')).toBeNull();
    expect(said('meta[property="og:title"]')).toBeNull();
    expect(data).toBeNull();
  });
});
