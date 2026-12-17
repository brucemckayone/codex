/**
 * The Front, decided (Codex-4mxee.12.1): what each block draws from the org's
 * data and its settings, as prototype H's `frontPage` composes its rules.
 */
import { describe, expect, it } from 'vitest';
import type {
  FrontCounts,
  FrontPerson,
  FrontPiece,
  FrontPortal,
  FrontSettings,
  FrontTopic,
} from './front-model';
import { catalogueOf } from './front-model';
import {
  clock,
  type FrontInput,
  frontView,
  insideOf,
  proofOf,
  whoOf,
} from './front-view';

const piece = (id: string, over: Partial<FrontPiece> = {}): FrontPiece => ({
  id,
  slug: id,
  title: `Piece ${id}`,
  kind: 'video',
  image: { src: `https://cdn.test/${id}/md.webp`, w: 800, h: 450 },
  seconds: 600,
  by: 'Sam',
  topic: null,
  access: 'free',
  priceCents: null,
  preview: true,
  publishedAt: `2026-12-0${id.length}T00:00:00Z`,
  desc: null,
  ...over,
});
const portal = (id: string, over: Partial<FrontPortal> = {}): FrontPortal => ({
  id,
  slug: id,
  title: `Portal ${id}`,
  desc: null,
  image: null,
  stages: 3,
  practices: 9,
  priceCents: null,
  featured: false,
  ...over,
});
const topic = (id: string, count = 2, image = true): FrontTopic => ({
  id,
  name: `Topic ${id}`,
  slug: id,
  blurb: null,
  image: image
    ? { src: `https://cdn.test/t/${id}.webp`, w: 800, h: 600 }
    : null,
  count,
});
const person = (id: string, over: Partial<FrontPerson> = {}): FrontPerson => ({
  id,
  name: `Person ${id}`,
  first: 'Person',
  username: id,
  image: null,
  craft: null,
  bio: null,
  count: 3,
  ...over,
});
const counts = (over: Partial<FrontCounts> = {}): FrontCounts => ({
  pieces: 8,
  films: 8,
  recordings: 0,
  essays: 0,
  portals: 0,
  people: 1,
  hours: 2,
  ...over,
});
const settings = (over: Partial<FrontSettings> = {}): FrontSettings => ({
  focus: 'mixed',
  lead: 'idea',
  ...over,
});
const input = (over: Partial<FrontInput> = {}): FrontInput => ({
  name: 'Of Blood and Bones',
  line: 'Movement for the long body.',
  settings: settings(),
  pieces: [piece('a'), piece('bb'), piece('ccc')],
  // The offer's sums over the pieces given, as the load makes them.
  catalogue: catalogueOf(
    over.pieces ?? [piece('a'), piece('bb'), piece('ccc')]
  ),
  portals: [],
  counts: counts(),
  plans: null,
  picture: null,
  film: null,
  leadTopics: null,
  leadPeople: null,
  ...over,
});

describe('frontView', () => {
  it("heads the first screen with the org's own words, else its name and line", () => {
    const plain = frontView(input());
    expect(plain.top.headline).toBe('Of Blood and Bones');
    expect(plain.top.line).toBe('Movement for the long body.');
    const said = frontView(
      input({
        settings: settings({ say: 'The body is the portal.', line: 'Begin.' }),
      })
    );
    expect(said.top.headline).toBe('The body is the portal.');
    expect(said.top.line).toBe('Begin.');
  });

  it("leads with a person's own note when the lead is a person", () => {
    const v = frontView(
      input({
        settings: settings({
          lead: 'person',
          note: ['I teach the spine.', 'Come and move.'],
        }),
        leadPeople: [person('p1', { craft: 'Movement teacher' })],
      })
    );
    expect(v.lead).toBe('person');
    expect(v.top.headline).toBe('I teach the spine.');
    expect(v.top.line).toBe('Come and move.');
    expect(v.top.by?.id).toBe('p1');
    // The label is the person, so no kinds line.
    expect(v.top.kinds).toBe('');
  });

  it('offers the film only when the lead brings nothing of its own', () => {
    const film = { title: 'Why we move', length: '0:29', poster: null };
    expect(frontView(input({ film })).top.film).toEqual(film);
    const work = frontView(
      input({ film, settings: settings({ lead: 'work' }) })
    );
    expect(work.lead).toBe('work');
    expect(work.top.film).toBeNull();
    expect(work.top.feature).toMatchObject({ kind: 'work' });
  });

  it('says how many pieces open on joining, in both words', () => {
    const v = frontView(input());
    expect(v.top.metaNew).toBe(
      'Free to join. Three pieces open straight away. No card.'
    );
    expect(v.top.metaSigned).toBe(
      'You are signed in. Follow, and three pieces open straight away.'
    );
  });

  it('draws one piece as a list, folding the depth into it for a one-piece org', () => {
    const v = frontView(
      input({
        pieces: [piece('a')],
        counts: counts({ pieces: 1, films: 1 }),
        settings: settings({ layouts: { taste: 'lead' } }),
      })
    );
    expect(v.taste).toMatchObject({
      layout: 'list',
      fold: true,
      title: 'Start with this',
    });
    expect(v.folds).toBe(true);
  });

  it('takes "one large, two small" only with three pieces or more', () => {
    const two = frontView(
      input({
        pieces: [piece('a'), piece('bb')],
        settings: settings({ layouts: { taste: 'lead' } }),
      })
    );
    expect(two.taste?.layout).toBe('row');
    const three = frontView(
      input({ settings: settings({ layouts: { taste: 'lead' } }) })
    );
    expect(three.taste?.layout).toBe('lead');
  });

  // Owner, 2026-12-17: the line promises a preview only when it is true.
  it("promises a preview in the taste's line only when every piece in it has one", () => {
    const all = frontView(input());
    expect(all.taste?.sub).toBe(
      'Free once you join. Each has a short preview you can play now.'
    );
    const one = frontView(input({ pieces: [piece('a')] }));
    expect(one.taste?.sub).toBe(
      'Free once you join. It has a short preview you can play now.'
    );
    const pieces = [
      piece('a'),
      piece('bb', { kind: 'article', seconds: null, preview: false }),
      piece('ccc'),
    ];
    const mixed = frontView(input({ pieces }));
    expect(mixed.taste?.list.some((p) => !p.preview)).toBe(true);
    expect(mixed.taste?.sub).toBe('Free once you join.');
  });

  it('draws the flagship, else only the shelf when the first screen already leads with it', () => {
    const portals = [
      portal('j1'),
      portal('j2', { featured: true }),
      portal('j3'),
    ];
    const v = frontView(input({ portals }));
    expect(v.portal?.flagship?.id).toBe('j2');
    expect(v.portal?.others.map((p) => p.id)).toEqual(['j1', 'j3']);
    expect(v.portal?.shelfTitle).toBe('Two more portals');

    const led = frontView(
      input({ portals, settings: settings({ lead: 'portal' }) })
    );
    expect(led.portal?.flagship).toBeNull();
    expect(led.portal?.head?.title).toBe('More portals');
    expect(
      frontView(
        input({
          portals: [portal('j1')],
          settings: settings({ lead: 'portal' }),
        })
      ).portal
    ).toBeNull();
  });

  it('says "All N portals" past four', () => {
    const portals = Array.from({ length: 10 }, (_, i) => portal(`j${i}`));
    expect(frontView(input({ portals })).portal?.all).toBe(10);
    expect(
      frontView(input({ portals: portals.slice(0, 4) })).portal?.all
    ).toBeNull();
  });

  it("stands the close on World's world, on a picture, or on the page", () => {
    expect(frontView(input()).close).toEqual({
      layout: 'ground',
      onGround: true,
      ground: 'world',
    });
    const pic = {
      src: 'https://cdn.test/front/x/lg.webp',
      w: 1600,
      h: 900,
      alt: 'Room',
    };
    expect(
      frontView(input({ picture: pic, settings: settings({ look: 'stage' }) }))
        .close
    ).toEqual({
      layout: 'ground',
      onGround: true,
      ground: 'picture',
    });
    expect(
      frontView(input({ settings: settings({ look: 'letter' }) })).close
    ).toEqual({
      layout: 'plain',
      onGround: false,
      ground: null,
    });
  });
});

describe('insideOf', () => {
  it('counts the kinds with fewer than two subjects', () => {
    const v = insideOf(
      [topic('t1')],
      counts({ films: 5, essays: 2, portals: 1 }),
      settings(),
      'idea'
    );
    expect(v.layout).toBe('kinds');
    expect(v.kinds).toEqual([
      { type: 'video', count: 5, words: 'videos' },
      { type: 'written', count: 2, words: 'articles' },
      { type: 'portal', count: 1, words: 'guided portal' },
    ]);
    expect(v.sub).toBe('8 pieces so far.');
  });

  it('counts nothing for one piece: the sentence says it', () => {
    const v = insideOf(
      null,
      counts({ pieces: 1, films: 1 }),
      settings(),
      'idea'
    );
    expect(v).toMatchObject({
      layout: 'kinds',
      kinds: [],
      sub: 'One piece so far, and more on the way.',
    });
  });

  it('draws at most six doors, with "All N subjects" past them; an index when the subjects lead', () => {
    const topics = Array.from({ length: 8 }, (_, i) => topic(`t${i}`));
    const doors = insideOf(topics, counts(), settings(), 'idea');
    expect(doors).toMatchObject({
      layout: 'doors',
      more: 8,
      sub: '8 pieces across eight subjects.',
    });
    expect(doors.topics).toHaveLength(6);
    const index = insideOf(topics, counts(), settings(), 'subjects');
    expect(index.layout).toBe('index');
    expect(index.topics).toHaveLength(8);
  });

  it('leaves out an empty subject', () => {
    const v = insideOf(
      [topic('a'), topic('b', 0), topic('c')],
      counts(),
      settings(),
      'idea'
    );
    expect(v.topics.map((t) => t.id)).toEqual(['a', 'c']);
  });
});

describe('whoOf', () => {
  it('is not drawn when switched off, or with nobody', () => {
    expect(whoOf([person('p1')], settings({ off: ['who'] }))).toBeNull();
    expect(whoOf([], settings())).toBeNull();
    expect(whoOf(null, settings())).toBeNull();
  });

  it("writes one person's letter in the org's note, else their own words", () => {
    expect(whoOf([person('p1')], settings({ note: ['Hello.'] }))).toMatchObject(
      {
        layout: 'letter',
        title: 'Made by Person',
        letter: ['Hello.'],
      }
    );
    expect(
      whoOf([person('p1', { bio: 'I teach.' })], settings())?.letter
    ).toEqual(['I teach.']);
    expect(
      whoOf(
        [
          person('p1', {
            bio: 'I teach the spine. Twenty years. Come and move!',
          }),
        ],
        settings()
      )?.letter
    ).toEqual(['I teach the spine.', 'Twenty years. Come and move!']);
  });

  it('shows faces when a letter would have no words', () => {
    expect(whoOf([person('p1')], settings())?.layout).toBe('faces');
    expect(whoOf([person('p1'), person('p2')], settings())).toMatchObject({
      layout: 'faces',
      title: 'The people',
    });
  });
});

describe('proofOf', () => {
  it("quotes only the org's own, and none when switched off", () => {
    const quotes = [
      {
        text: 'It changed my mornings.',
        by: 'Ana, a member',
        permission: true as const,
      },
    ];
    expect(proofOf(settings())).toBeNull();
    expect(proofOf(settings({ quotes, off: ['proof'] }))).toBeNull();
    expect(proofOf(settings({ quotes }))).toEqual({
      layout: 'one',
      quotes: [{ text: 'It changed my mornings.', by: 'Ana, a member' }],
    });
  });
});

describe('clock', () => {
  it('writes a film length as H does', () => {
    expect(clock(29)).toBe('0:29');
    expect(clock(134)).toBe('2:14');
    expect(clock(3850)).toBe('1:04:10');
    expect(clock(null)).toBe('0:00');
  });
});
