/**
 * The Front's head (Codex-4mxee.12.2; H `frontHead`; D2 block 1, decision 4).
 */
import { describe, expect, it } from 'vitest';
import { type FrontHeadInput, frontHead } from './front-head';
import type { TopPlan } from './front-model';

const world: TopPlan = {
  media: { kind: 'world' },
  layout: 'centre',
  full: true,
  poster: true,
  dark: true,
};
const ORIGIN = 'https://of-blood-and-bones.revelations.studio';

const input = (over: Partial<FrontHeadInput> = {}): FrontHeadInput => ({
  origin: ORIGIN,
  name: 'Of Blood and Bones',
  line: 'Movement for the long body.',
  logoUrl: 'https://cdn.test/logo/md.webp',
  headline: 'The body is the portal.',
  kinds: 'Videos and guided portals',
  plan: world,
  orgPicture: null,
  posterShare: null,
  poster: null,
  portals: [],
  plans: null,
  memberPortals: 0,
  portalHref: (p) => `/journeys/${p.slug}`,
  ...over,
});

const graph = (ld: Record<string, unknown>) =>
  ld['@graph'] as Record<string, unknown>[];

describe('frontHead', () => {
  it('titles the page with the name and the headline when they fit in 60, else the name', () => {
    expect(frontHead(input()).title).toBe(
      'Of Blood and Bones: The body is the portal.'
    );
    expect(
      frontHead(
        input({
          headline: 'A headline long enough that the two together pass sixty',
        })
      ).title
    ).toBe('Of Blood and Bones');
    expect(frontHead(input({ headline: 'Of Blood and Bones' })).title).toBe(
      'Of Blood and Bones'
    );
  });

  it('describes the org in at most 160 letters', () => {
    expect(frontHead(input()).description).toBe(
      'Movement for the long body. Videos and guided portals. Free once you join.'
    );
    expect(
      frontHead(input({ line: 'x'.repeat(300) })).description
    ).toHaveLength(160);
  });

  it("shares the org's own picture's JPEG when it is the first screen's", () => {
    const head = frontHead(
      input({
        plan: {
          ...world,
          media: {
            kind: 'picture',
            pic: {
              src: 'https://cdn.test/front/p/lg.webp',
              w: 1600,
              h: 900,
              alt: 'A room',
            },
          },
        },
        orgPicture: {
          src: 'https://cdn.test/front/p/lg.webp',
          share: 'https://cdn.test/front/p/share.jpg',
          alt: 'A room',
        },
      })
    );
    expect(head.image).toEqual({
      src: 'https://cdn.test/front/p/share.jpg',
      alt: 'A room',
    });
  });

  it("shares a piece's own largest still when it leads", () => {
    const head = frontHead(
      input({
        plan: {
          ...world,
          media: {
            kind: 'picture',
            pic: {
              src: 'https://cdn.test/media-thumbnails/abc/md.webp',
              w: 800,
              h: 450,
              alt: 'From Breath',
            },
          },
        },
      })
    );
    expect(head.image?.src).toBe(
      'https://cdn.test/media-thumbnails/abc/lg.webp'
    );
    expect(head.image?.alt).toBe('From Breath');
  });

  it("with the world leading: the org's picture, else the poster at share size, else the logo", () => {
    const picked = {
      src: 'https://cdn.test/front/p/lg.webp',
      share: 'https://cdn.test/front/p/share.jpg',
      alt: 'A room',
    };
    expect(frontHead(input({ orgPicture: picked })).image?.src).toBe(
      picked.share
    );
    expect(
      frontHead(input({ posterShare: 'https://cdn.test/poster/share.jpg' }))
        .image
    ).toEqual({
      src: 'https://cdn.test/poster/share.jpg',
      w: 1200,
      h: 630,
      alt: 'Of Blood and Bones: The body is the portal.',
    });
    expect(frontHead(input()).image).toEqual({
      src: 'https://cdn.test/logo/md.webp',
      alt: 'Of Blood and Bones',
    });
    expect(frontHead(input({ logoUrl: null })).image).toBeNull();
  });

  it("preloads the world's poster, one shape per orientation, only when it paints first", () => {
    const poster = {
      wide: 'https://cdn.test/w.webp',
      tall: 'https://cdn.test/t.webp',
    };
    expect(frontHead(input({ poster })).preload).toEqual([
      { href: poster.tall, media: '(orientation: portrait)' },
      { href: poster.wide, media: '(orientation: landscape)' },
    ]);
    expect(
      frontHead(input({ poster, plan: { ...world, poster: false } })).preload
    ).toEqual([]);
    expect(frontHead(input()).preload).toEqual([]);
  });

  it('describes the org, its site, each portal as a course in pounds, and membership as a product', () => {
    const ld = frontHead(
      input({
        portals: [
          {
            id: 'j1',
            slug: 'descent',
            title: 'The descent',
            desc: null,
            image: null,
            stages: 4,
            practices: 9,
            priceCents: 4500,
            onPlan: false,
            featured: true,
          },
          {
            id: 'j2',
            slug: 'rise',
            title: 'The rise',
            desc: 'Up.',
            image: null,
            stages: 2,
            practices: 4,
            priceCents: null,
            onPlan: true,
            featured: false,
          },
        ],
        plans: { monthlyCents: 1000, yearlyCents: 9600 },
      })
    ).ld;
    const types = graph(ld).map((n) => n['@type']);
    expect(types).toEqual([
      'Organization',
      'WebSite',
      'Course',
      'Course',
      'Product',
    ]);
    const [, , paid, member, product] = graph(ld);
    expect(paid).toMatchObject({
      name: 'The descent',
      description: 'A guided portal in 4 stages.',
      url: `${ORIGIN}/journeys/descent`,
      offers: { category: 'Paid', price: '45.00', priceCurrency: 'GBP' },
    });
    expect(member).toMatchObject({
      offers: { category: 'Subscription', price: '10.00' },
    });
    expect(product).toMatchObject({
      name: 'Of Blood and Bones membership',
      offers: { price: '10.00', priceCurrency: 'GBP' },
    });
  });

  it.each([
    ['in no plan, where there are plans', false, 1000],
    ['in no plan, where there are none', false, null],
    ['in a plan whose price was not read', true, null],
  ])('makes no offer of a portal without a price %s', (_what, onPlan, monthlyCents) => {
    const { ld } = frontHead(
      input({
        portals: [
          {
            id: 'j1',
            slug: 'rise',
            title: 'The rise',
            desc: 'Up.',
            image: null,
            stages: 2,
            practices: 4,
            priceCents: null,
            onPlan,
            featured: false,
          },
        ],
        plans: monthlyCents ? { monthlyCents, yearlyCents: 9600 } : null,
      })
    );
    const course = graph(ld).find((n) => n['@type'] === 'Course');
    expect(course).toMatchObject({ name: 'The rise' });
    expect(course).not.toHaveProperty('offers');
  });

  it('lists at most ten portals, and no membership without plans', () => {
    const portals = Array.from({ length: 12 }, (_, i) => ({
      id: `j${i}`,
      slug: `j${i}`,
      title: `P${i}`,
      desc: null,
      image: null,
      stages: 1,
      practices: 1,
      priceCents: null,
      onPlan: true,
      featured: false,
    }));
    const types = graph(frontHead(input({ portals })).ld).map(
      (n) => n['@type']
    );
    expect(types.filter((t) => t === 'Course')).toHaveLength(10);
    expect(types).not.toContain('Product');
  });
});
