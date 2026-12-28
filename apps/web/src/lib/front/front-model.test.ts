/**
 * The Front's rules, as prototype H decides them (Codex-4mxee.12.1;
 * `home/kit/front.js`): each test names the H function it holds the port to.
 */
import { FOCUSES, LEADS } from '@codex/validation';
import { describe, expect, it } from 'vitest';
import {
  askWords,
  blockOrder,
  catalogueOf,
  drawnPieces,
  type FrontCounts,
  type FrontPiece,
  type FrontPortal,
  type FrontSettings,
  factsOf,
  focusAndLead,
  folds,
  gbp,
  kindsLine,
  layoutOf,
  leadOf,
  leadPiece,
  lenStep,
  type MediaData,
  mediaOf,
  offerCounts,
  priceOf,
  tasteList,
  topPlan,
  waysOf,
} from './front-model';

const piece = (over: Partial<FrontPiece> = {}): FrontPiece => ({
  id: over.id ?? 'p1',
  slug: 'p1',
  title: 'The first piece',
  kind: 'video',
  image: { src: 'https://cdn.test/a/md.webp', w: 800, h: 450 },
  seconds: 600,
  by: 'Sam',
  topic: 'Breath',
  access: 'free',
  priceCents: null,
  preview: true,
  publishedAt: '2026-12-01T00:00:00.000Z',
  desc: null,
  ...over,
});

const portal = (over: Partial<FrontPortal> = {}): FrontPortal => ({
  id: over.id ?? 'j1',
  slug: 'j1',
  title: 'The descent',
  desc: null,
  image: { src: 'https://cdn.test/j/md.webp', w: 800, h: 450 },
  stages: 4,
  practices: 12,
  priceCents: null,
  onPlan: true,
  featured: false,
  ...over,
});

const counts = (over: Partial<FrontCounts> = {}): FrontCounts => ({
  pieces: 8,
  films: 5,
  recordings: 2,
  essays: 1,
  portals: 1,
  people: 2,
  hours: 3,
  ...over,
});

const settings = (over: Partial<FrontSettings> = {}): FrontSettings => ({
  focus: 'mixed',
  lead: 'idea',
  ...over,
});

const media = (over: Partial<MediaData> = {}): MediaData => ({
  picture: null,
  film: null,
  lead: 'idea',
  leadPiece: null,
  flagship: null,
  person: null,
  ...over,
});

describe('settings', () => {
  it('reads focus and lead from the token overrides, the lead following the focus', () => {
    expect(focusAndLead({})).toEqual({ focus: 'mixed', lead: 'idea' });
    expect(focusAndLead({ 'org-focus': 'watch' })).toEqual({
      focus: 'watch',
      lead: 'work',
    });
    expect(
      focusAndLead({ 'org-focus': 'portals', 'front-lead': 'person' })
    ).toEqual({
      focus: 'portals',
      lead: 'person',
    });
    expect(focusAndLead({ 'org-focus': 'nonsense', 'front-lead': 7 })).toEqual({
      focus: 'mixed',
      lead: 'idea',
    });
  });

  it("takes a block's layout from the org's pick, else its look's own (H `L`)", () => {
    expect(layoutOf(settings(), 'top')).toBe('centre');
    expect(layoutOf(settings({ look: 'stage' }), 'portal')).toBe('billboard');
    expect(layoutOf(settings({ look: 'letter' }), 'offer')).toBe('table');
    expect(layoutOf(settings({ layouts: { offer: 'table' } }), 'offer')).toBe(
      'table'
    );
  });
});

describe('words', () => {
  it('writes pounds as H does', () => {
    expect(gbp(600)).toBe('£6');
    expect(gbp(499)).toBe('£4.99');
    expect(gbp(120000)).toBe('£1,200');
  });

  it('steps a long headline, or one long word, down a size (H `lenStep`)', () => {
    expect(lenStep('Start free')).toBe('s');
    expect(lenStep('A headline that runs past thirty letters')).toBe('m');
    expect(lenStep('Unconventionality')).toBe('l');
  });

  it("names the ask by the org's choice (H `askWords`)", () => {
    expect(askWords(settings())).toBe('Join free');
    expect(askWords(settings({ cta: 'start', focus: 'listen' }))).toBe(
      'Start listening free'
    );
    expect(askWords(settings({ cta: 'start' }))).toBe('Start free');
    expect(askWords(settings({ cta: 'own', ctaWords: 'Come in' }))).toBe(
      'Come in'
    );
    expect(askWords(settings({ cta: 'own' }))).toBe('Join free');
  });

  it('lists what is made, most first, portals first for a portals org (H `kindsLine`)', () => {
    expect(kindsLine(counts(), true, 'mixed')).toBe(
      'Videos, recordings, articles and guided portals'
    );
    expect(kindsLine(counts(), true, 'portals')).toBe(
      'Guided portals, videos, recordings and articles'
    );
    expect(
      kindsLine(counts({ films: 0, recordings: 0, essays: 0 }), false, 'mixed')
    ).toBe('');
  });

  it('shows the facts only from six pieces (H `factsOf`)', () => {
    expect(factsOf(counts({ pieces: 5 }))).toEqual([]);
    const facts = factsOf(counts());
    expect(facts.map((f) => f.words)).toEqual([
      'pieces',
      'guided portal',
      'people making them',
      'hours to watch and listen',
    ]);
    expect(facts.at(-1)?.hours).toBe(true);
  });
});

describe('the lead', () => {
  it("leads with the newest free piece with a picture, of the focus's kind first (H `leadPiece`)", () => {
    const pieces = [
      piece({ id: 'old-video', publishedAt: '2026-01-01T00:00:00Z' }),
      piece({
        id: 'new-audio',
        kind: 'audio',
        publishedAt: '2026-12-01T00:00:00Z',
      }),
      piece({
        id: 'paid',
        access: 'paid',
        publishedAt: '2026-12-10T00:00:00Z',
      }),
    ];
    expect(leadPiece(pieces, 'watch')?.id).toBe('old-video');
    expect(leadPiece(pieces, 'mixed')?.id).toBe('new-audio');
    expect(leadPiece([piece({ access: 'members' })], 'mixed')).toBeNull();
  });

  it('falls back to the idea when the lead lacks what it needs (H `leadOf`)', () => {
    const d = { pieces: [], portals: [], topics: null, people: null };
    expect(leadOf(settings({ lead: 'work' }), d)).toBe('idea');
    expect(
      leadOf(settings({ lead: 'portal' }), { ...d, portals: [portal()] })
    ).toBe('portal');
    // Subjects need three with pictures; unread, they fall back.
    expect(leadOf(settings({ lead: 'subjects' }), d)).toBe('idea');
    expect(leadOf(settings({ lead: 'person' }), d)).toBe('idea');
  });
});

describe('the first screen', () => {
  const pic = {
    src: 'https://cdn.test/front/pic/lg.webp',
    w: 1600,
    h: 1000,
    alt: 'A room',
  };

  it('draws the world in World, a picture in Stage, nothing in Letter without one (H `mediaOf`)', () => {
    expect(mediaOf(settings(), media()).kind).toBe('world');
    expect(
      mediaOf(settings({ look: 'stage' }), media({ picture: pic })).kind
    ).toBe('picture');
    expect(mediaOf(settings({ look: 'stage' }), media()).kind).toBe('world');
    expect(mediaOf(settings({ look: 'letter' }), media()).kind).toBe('none');
    // Letter never draws the world: asked for it, it takes the picture.
    expect(
      mediaOf(
        settings({ look: 'letter', layouts: { media: 'world' } }),
        media({ picture: pic })
      ).kind
    ).toBe('picture');
  });

  it('frames the film only with a film and a frame for it', () => {
    const s = settings({ layouts: { media: 'film' } });
    expect(mediaOf(s, media({ picture: pic })).kind).toBe('picture');
    const film = { length: '0:29', poster: null };
    expect(mediaOf(s, media({ picture: pic, film }))).toMatchObject({
      kind: 'film',
      cap: 'From our film, 0:29',
    });
  });

  it("leads with the lead's own picture over the org's", () => {
    const lp = piece({ title: 'Breathing room' });
    const m = mediaOf(
      settings({ look: 'stage' }),
      media({ picture: pic, lead: 'work', leadPiece: lp })
    );
    expect(m.pic?.src).toBe(lp.image?.src);
    expect(m.pic?.alt).toBe('From Breathing room');
  });

  it('never frames nothing: "beside" with nothing to frame goes back to the look\'s own (H `topPlan`)', () => {
    const side = settings({ layouts: { top: 'side' } });
    expect(topPlan(side, media()).layout).toBe('centre');
    expect(
      topPlan(settings({ look: 'stage', layouts: { top: 'side' } }), media())
        .layout
    ).toBe('low');
    const framed = topPlan(
      settings({ look: 'stage', layouts: { top: 'side' } }),
      media({ picture: pic })
    );
    expect(framed).toMatchObject({
      layout: 'side',
      full: false,
      poster: false,
      dark: false,
    });
  });

  it("paints the world's poster first only when the world is the ground, and keeps World dark", () => {
    expect(topPlan(settings(), media())).toMatchObject({
      full: true,
      poster: true,
      dark: true,
    });
    expect(topPlan(settings({ look: 'letter' }), media())).toMatchObject({
      full: false,
      poster: false,
      dark: false,
    });
    // World beside a framed picture keeps its still poster behind.
    expect(
      topPlan(
        settings({ layouts: { top: 'side', media: 'picture' } }),
        media({ picture: pic })
      )
    ).toMatchObject({ layout: 'side', full: false, poster: true, dark: true });
  });
});

describe('the blocks', () => {
  it('tastes the free pieces, pictures first, at most four, never the lead (H `tasteList`)', () => {
    const pieces = [
      piece({ id: 'a', publishedAt: '2026-12-05T00:00:00Z' }),
      piece({ id: 'b', image: null, publishedAt: '2026-12-06T00:00:00Z' }),
      piece({ id: 'c', publishedAt: '2026-12-04T00:00:00Z' }),
      piece({ id: 'd', publishedAt: '2026-12-03T00:00:00Z' }),
      piece({ id: 'e', publishedAt: '2026-12-02T00:00:00Z' }),
      piece({ id: 'paid', access: 'paid' }),
    ];
    expect(tasteList(pieces, 'idea', null).map((p) => p.id)).toEqual([
      'a',
      'c',
      'd',
      'e',
    ]);
    expect(
      tasteList(pieces, 'work', pieces[0] ?? null).map((p) => p.id)
    ).toEqual(['c', 'd', 'e', 'b']);
  });

  it('reads the offer from every piece, as two numbers (H `counts`)', () => {
    expect(
      catalogueOf([
        piece(),
        piece({ id: 'f', access: 'followers' }),
        piece({ id: 'm', access: 'members' }),
        piece({ id: 'b', access: 'paid', priceCents: 900 }),
        piece({ id: 'c', access: 'paid', priceCents: 600 }),
        piece({ id: 'x', access: 'closed', priceCents: 100 }),
      ])
    ).toEqual({ joinCount: 2, cheapestCents: 600 });
    expect(catalogueOf([piece({ access: 'members' })])).toEqual({
      joinCount: 0,
      cheapestCents: null,
    });
  });

  it('sends only the pieces it draws, and draws the same from them (front.pageDataKb)', () => {
    // Every case the rules pick between: each kind, with and without a
    // picture, free and not, out of date order.
    const kinds = ['video', 'audio', 'article'] as const;
    const access = ['free', 'free', 'paid', 'free', 'members'] as const;
    const all = Array.from({ length: 30 }, (_, i) =>
      piece({
        id: `p${i}`,
        kind: kinds[(i * 7) % 3],
        access: access[i % access.length],
        image:
          i % 4 === 1
            ? null
            : { src: `https://cdn.test/${i}/md.webp`, w: 800, h: 450 },
        publishedAt: `2026-${String(1 + ((i * 5) % 12)).padStart(2, '0')}-${String(1 + (i % 27)).padStart(2, '0')}T00:00:00Z`,
      })
    );
    const same = (sent: FrontPiece[], focus: (typeof FOCUSES)[number]) => {
      const lead = leadPiece(all, focus);
      expect(leadPiece(sent, focus)?.id).toBe(lead?.id);
      for (const l of LEADS) {
        expect(tasteList(sent, l, leadPiece(sent, focus))).toEqual(
          tasteList(all, l, lead)
        );
      }
    };
    for (const focus of FOCUSES) {
      const sent = drawnPieces(all, [focus]);
      // The taste's four, the one after them, and the lead piece.
      expect(sent.length).toBeLessThanOrEqual(6);
      expect(sent.every((p) => p.access === 'free')).toBe(true);
      same(sent, focus);
    }
    // The studio's preview draws any focus before it is saved.
    const every = drawnPieces(all, FOCUSES);
    expect(every.length).toBeLessThanOrEqual(8);
    for (const focus of FOCUSES) same(every, focus);
    // Newest first, as they are drawn.
    expect(every).toEqual(
      [...every].sort((a, b) =>
        (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')
      )
    );
    // With no picture anywhere, the newest free piece still leads.
    const bare = all.map((p) => ({ ...p, image: null }));
    expect(leadPiece(drawnPieces(bare, ['mixed']), 'mixed')?.id).toBe(
      leadPiece(bare, 'mixed')?.id
    );
  });

  it('folds "What is inside" into the taste for an org of one piece (H `folds`)', () => {
    expect(folds(counts({ pieces: 1 }), [piece()])).toBe(true);
    expect(folds(counts({ pieces: 2 }), [piece()])).toBe(false);
    expect(folds(counts({ pieces: 1 }), [])).toBe(false);
  });

  it('counts the ways in, with the yearly saving (H `offer`)', () => {
    const pieces = [
      piece(),
      piece({ id: 'b', access: 'paid', priceCents: 600 }),
    ];
    const plans = { monthlyCents: 1000, yearlyCents: 9600 };
    const v = offerCounts(
      catalogueOf(pieces),
      [portal({ priceCents: 4500 })],
      plans
    );
    expect(v).toEqual({ joinCount: 1, cheapest: 600, memberPortals: 0 });
    const ways = waysOf(counts(), true, v, plans);
    expect(ways.map((w) => w.key)).toEqual(['free', 'one', 'member']);
    expect(ways[0]?.text).toBe(
      'One piece to play, your own library, and word when new work lands.'
    );
    expect(ways[1]?.price).toBe('From £6');
    expect(ways[2]).toMatchObject({
      price: '£10 a month',
      small: 'or £96 a year, saving 20%',
    });
    // No plans and nothing for sale: one way in.
    expect(
      waysOf(
        counts(),
        false,
        { joinCount: 3, cheapest: null, memberPortals: 0 },
        null
      )
    ).toHaveLength(1);
  });

  it("prices a portal by its own price, else membership's (H `priceOf`)", () => {
    expect(priceOf(portal({ priceCents: 4500 }), true)).toBe('£45 to own');
    expect(priceOf(portal(), true)).toBe('Included with membership');
    expect(priceOf(portal(), false)).toBe('');
    // Out before anybody can have it: no plan includes it.
    expect(priceOf(portal({ onPlan: false }), true)).toBe('');
  });

  it("puts a portals org's portal before the taste, unless it already leads (H `frontPage`)", () => {
    expect(blockOrder('mixed', 'idea').slice(0, 2)).toEqual([
      'taste',
      'portal',
    ]);
    expect(blockOrder('portals', 'idea').slice(0, 2)).toEqual([
      'portal',
      'taste',
    ]);
    expect(blockOrder('portals', 'portal').slice(0, 2)).toEqual([
      'taste',
      'portal',
    ]);
  });
});
