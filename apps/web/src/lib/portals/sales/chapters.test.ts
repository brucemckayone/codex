/**
 * A portal's sales page as its chapters (Codex-4mxee.10.2): prototype H's
 * rules for which chapters there are, in what order, and what each shows.
 */
import type { CourseOffer, JourneyStageView } from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import type { KitSection } from '$lib/page-builder/kit';
import { COPY } from '$lib/page-builder/kit/model/copy';
import { arcAt } from './arc';
import {
  cutText,
  factsOf,
  leadOf,
  pathOf,
  type SalesInput,
  salesPageOf,
  stageScreens,
  waysOf,
} from './chapters';

const offer = (over: Partial<CourseOffer> = {}): CourseOffer => ({
  courseId: 'c',
  organizationId: 'o',
  paths: [],
  purchase: null,
  subscription: null,
  tiers: [],
  entitled: false,
  ...over,
});
const tier = {
  tierId: 't1',
  tierName: 'Soul Path',
  priceMonthly: 800,
  priceAnnual: 7680,
};

function stage(
  i: number,
  over: Partial<JourneyStageView> = {}
): JourneyStageView {
  return {
    id: `s${i}`,
    name: `Stage name ${i}`,
    gloss: null,
    sortOrder: i,
    practices: [
      {
        id: `p${i}a`,
        contentId: 'x',
        slug: null,
        title: `First of ${i}`,
        contentType: 'audio',
        sortOrder: 0,
        durationSeconds: 600,
      },
      {
        id: `p${i}b`,
        contentId: 'y',
        slug: null,
        title: `Second of ${i}`,
        contentType: 'video',
        sortOrder: 1,
        durationSeconds: 1200,
      },
    ],
    ...over,
  } as JourneyStageView;
}
const section = (
  type: KitSection['type'],
  props: Record<string, unknown> = {},
  id: string = type
): KitSection => ({
  id,
  type,
  enabled: true,
  props,
});
const input = (
  sections: KitSection[],
  over: Partial<SalesInput> = {}
): SalesInput => ({
  sections,
  course: {
    title: 'Bone Deep',
    lede: 'A descent.',
    kicker: null,
    heroImageUrl: null,
    coverImageUrl: 'https://cdn/c/md.webp',
    filmsAttached: { intro: true, reel: false, hero: false },
  },
  stages: [stage(0), stage(1), stage(2)],
  testimonials: [],
  offer: offer({ paths: ['purchase'], purchase: { priceCents: 87600 } }),
  orgName: 'Of Blood & Bones',
  ...over,
});
const ids = (s: SalesInput) => salesPageOf(s).chapters.map((c) => c.id);

describe('the chapters', () => {
  it('opens on the first screen and closes on the price, the creator ordering what is between', () => {
    const s = input([
      section('pricing', { heading: 'Go down' }),
      section('instructor', { name: 'Ada Okafor' }),
      section('problem', { heading: 'You are tired.' }),
      section('curriculum'),
      section('hero', { eyebrow: 'A portal in three stages' }),
    ]);
    expect(ids(s)).toEqual([
      'film',
      'guide',
      'ache',
      'stage-0',
      'stage-1',
      'stage-2',
      'price',
    ]);
  });

  it('leaves out a chapter with nothing written, a second of a type, and types H has no chapter for', () => {
    const s = input([
      section('hero'),
      section('problem', {}),
      section('text', { heading: 'Why I made it' }),
      section('gallery'),
      section('faq', {
        items: [{ question: 'How long?', answer: 'Three hours.' }],
      }),
      section(
        'faq',
        { items: [{ question: 'Again?', answer: 'No.' }] },
        'faq-2'
      ),
      section('curriculum'),
    ]);
    expect(ids(s)).toEqual([
      'film',
      'faq',
      'stage-0',
      'stage-1',
      'stage-2',
      'price',
    ]);
  });

  it('stops on every stage even with no curriculum section: before the guide, else before the price', () => {
    expect(
      ids(
        input([
          section('hero'),
          section('instructor', { name: 'Ada' }),
          section('pricing'),
        ])
      )
    ).toEqual(['film', 'stage-0', 'stage-1', 'stage-2', 'guide', 'price']);
    expect(ids(input([section('hero')]))).toEqual([
      'film',
      'stage-0',
      'stage-1',
      'stage-2',
      'price',
    ]);
  });

  it('keeps a disabled section out', () => {
    const s = input([
      section('hero'),
      { ...section('problem', { heading: 'Hidden' }), enabled: false },
      section('curriculum'),
    ]);
    expect(ids(s)).not.toContain('ache');
  });

  it('leaves a film chapter out when the course has no film attached', () => {
    const s = input([
      section('hero'),
      section('preview', { heading: 'A look' }),
    ]);
    expect(ids(s)).not.toContain('reel');
  });

  // H kit/portalpage.js:149-151, :195: the film is the app's hero and intro
  // film, played from the FIRST screen; H has no film chapter of its own.
  it('draws no chapter for the intro film: it plays from the first screen', () => {
    const page = salesPageOf(
      input([section('hero'), section('video', { heading: 'A first look' })])
    );
    expect(
      page.chapters.map((c) => c.kind).filter((k) => k !== 'stage')
    ).toEqual(['film', 'price']);
    expect(
      page.chapters.some((c) => c.name === 'The film' && c.kind !== 'film')
    ).toBe(false);
  });
});

describe('the first screen', () => {
  const first = (
    filmsAttached: { intro: boolean; reel: boolean; hero: boolean },
    hero: Record<string, unknown> = {}
  ) => {
    const base = input([]).course;
    const c = salesPageOf(
      input([section('hero', hero)], { course: { ...base, filmsAttached } })
    ).chapters[0];
    return c?.kind === 'film' ? { name: c.name, film: c.film } : null;
  };

  it('plays the intro film where there is one, and is named The film', () => {
    expect(first({ intro: true, reel: false, hero: true })).toEqual({
      name: 'The film',
      film: 'intro',
    });
  });

  it('with no intro film, plays the hero’s clip, else it is The portal (H :195)', () => {
    expect(first({ intro: false, reel: true, hero: true })).toEqual({
      name: 'The film',
      film: 'hero',
    });
    // The creator chose the hero's still: no film plays from the first screen.
    expect(
      first({ intro: false, reel: false, hero: true }, { media: 'image' })
    ).toEqual({
      name: 'The portal',
      film: null,
    });
    expect(first({ intro: false, reel: true, hero: false })).toEqual({
      name: 'The portal',
      film: null,
    });
  });

  it('fills the screen unless the picture is lettered (H pfirst=mixed), and is light with no picture', () => {
    const full = salesPageOf(input([section('hero')])).chapters[0];
    const lettered = salesPageOf(input([section('hero')], { lettered: true }))
      .chapters[0];
    const none = salesPageOf(
      input([section('hero')], {
        course: {
          ...input([]).course,
          coverImageUrl: null,
          heroImageUrl: null,
        },
      })
    ).chapters[0];
    expect(full?.kind === 'film' && full.look).toBe('full');
    expect(lettered?.kind === 'film' && lettered.look).toBe('poster');
    expect(none?.kind === 'film' && none.look).toBe('light');
  });

  it('carries the creator’s label and promise, the guide and the numbers as one quiet line', () => {
    const film = salesPageOf(
      input([
        section('hero', {
          eyebrow: 'For the weight you carry',
          body: 'Room to grieve.',
        }),
        section('instructor', { name: 'Ada Okafor' }),
      ])
    ).chapters[0];
    expect(film?.kind).toBe('film');
    if (film?.kind !== 'film') return;
    expect(film.eyebrow).toBe('For the weight you carry');
    expect(film.lede?.text).toBe('Room to grieve.');
    expect(film.meta).toBe(
      'Guided by Ada Okafor · 3 stages · 6 practices · about 1 h 30 min'
    );
    expect(film.next).toBe('stage I, Stage name 0');
  });
});

describe('the stages', () => {
  it('gives each of up to six stages its own screen, and folds more into screens of three', () => {
    expect(
      stageScreens(pathOf(Array.from({ length: 6 }, (_, i) => stage(i)))).length
    ).toBe(6);
    const thirteen = stageScreens(
      pathOf(Array.from({ length: 13 }, (_, i) => stage(i)))
    );
    expect(thirteen.map((c) => c.id)).toEqual([
      'stage-0',
      'stage-3',
      'stage-6',
      'stage-9',
      'stage-12',
    ]);
    expect(thirteen[1]?.name).toBe('Stages IV to VI');
    expect(thirteen[1]?.many).toBe(true);
  });

  it('draws every stop: the ones passed, the one it is on, the ones to come', () => {
    const screens = stageScreens(
      pathOf([stage(0), stage(1), stage(2), stage(3)])
    );
    expect(screens[2]?.stops.map((s) => s.state)).toEqual([
      'past',
      'past',
      'on',
      'ahead',
    ]);
    expect(screens[2]?.where).toBe('The path · stage 3 of 4');
  });

  // H P4: each stage plays its own clip, its still the poster (Codex-4mxee.10.2).
  it('plays a stage’s clip where it has one, its still the poster', () => {
    const [one, two] = stageScreens(
      pathOf([
        stage(0, {
          imageUrl: 'https://cdn/s0.webp',
          clipUrl: 'https://cdn/c/hls/m0/preview/preview.m3u8',
        }),
        stage(1, { imageUrl: 'https://cdn/s1.webp' }),
      ])
    );
    expect(one?.stages[0]?.clip).toBe(
      'https://cdn/c/hls/m0/preview/preview.m3u8'
    );
    expect(one?.stages[0]?.image).toBe('https://cdn/s0.webp');
    expect(two?.stages[0]?.clip).toBeNull();
  });

  it('leads with what a stage is about, and says its practices and minutes in one quiet line', () => {
    const [one] = stageScreens(
      pathOf([
        stage(0, {
          gloss: 'Cross over.',
          about: 'Before going down, you stop at the edge.',
          imageUrl: 'https://cdn/s0.webp',
        }),
      ])
    );
    const s = one?.stages[0];
    expect(s?.gloss).toBe('Cross over.');
    expect(s?.about?.text).toBe('Before going down, you stop at the edge.');
    expect(s?.image).toBe('https://cdn/s0.webp');
    expect(s?.quiet).toBe('2 practices · 30 min');
    expect(s?.practices).toEqual([
      { title: 'First of 0', line: 'Recording · 10 min' },
      { title: 'Second of 0', line: 'Video · 20 min' },
    ]);
  });
});

describe('the quotes and the guide', () => {
  it('puts the course’s own testimonials first, then the creator’s', () => {
    const s = input(
      [
        section('testimonials', {
          items: [{ quote: 'It never pushed.', name: 'A member' }],
        }),
      ],
      {
        testimonials: [
          {
            id: 't',
            quote: 'I sleep now.',
            authorName: 'Sam',
            authorContext: 'in Leeds',
            sortOrder: 0,
          },
        ],
      }
    );
    const proof = salesPageOf(s).chapters.find((c) => c.kind === 'proof');
    expect(
      proof?.kind === 'proof' && proof.quotes.map((q) => [q.quote.text, q.by])
    ).toEqual([
      ['I sleep now.', 'Sam, in Leeds'],
      ['It never pushed.', 'A member'],
    ]);
  });

  it('needs the guide’s name, and ends their line with a stop', () => {
    expect(
      ids(input([section('instructor', { role: 'Teacher' })]))
    ).not.toContain('guide');
    const guide = salesPageOf(
      input([
        section('instructor', {
          name: 'Ada Okafor',
          quote: 'I will be with you',
        }),
      ])
    ).chapters.find((c) => c.kind === 'guide');
    expect(guide?.kind === 'guide' && [guide.initials, guide.quote]).toEqual([
      'AO',
      'I will be with you.',
    ]);
  });

  it('keeps every credential to 60 characters, at most six', () => {
    const long = 'x'.repeat(80);
    const guide = salesPageOf(
      input([
        section('instructor', {
          name: 'Ada',
          credentials: [long, 'a', 'b', 'c', 'd', 'e', 'f'],
        }),
      ])
    ).chapters.find((c) => c.kind === 'guide');
    expect(
      guide?.kind === 'guide' && guide.credentials.map((c) => c.length)
    ).toEqual([60, 1, 1, 1, 1, 1]);
  });
});

describe('the offer', () => {
  it('leads with the lowest monthly price, the one-off second (the owner: never the highest first)', () => {
    expect(
      leadOf(
        offer({
          paths: ['purchase', 'subscription', 'tier'],
          purchase: { priceCents: 89800 },
          subscription: { planId: 'p', priceMonthly: 1200, priceAnnual: 12000 },
          tiers: [tier],
        })
      )
    ).toEqual({
      kind: 'tier',
      label: 'Begin, from £8 a month',
      second: 'or £898 to own',
    });
    expect(
      leadOf(offer({ paths: ['purchase'], purchase: { priceCents: 24000 } }))
    ).toEqual({
      kind: 'purchase',
      label: 'Begin for £240',
      second: 'Once, and yours to keep',
    });
  });

  it('lists the ways in the lead first, each with its checkout path', () => {
    const o = offer({
      paths: ['purchase', 'tier'],
      purchase: { priceCents: 6900 },
      tiers: [tier],
    });
    const ways = waysOf(o, 'Of Blood & Bones');
    expect(ways.map((w) => [w.pathId, w.button])).toEqual([
      ['tier:t1', 'Become a member'],
      ['purchase', 'Buy for £69'],
    ]);
    expect(ways[0]?.ticks).toEqual([
      'This portal, and everything else Of Blood & Bones makes',
      'Save 20% with a year. Cancel any time.',
    ]);
  });

  // The app has no free portal (H's sample does): a course with no way in is
  // not open for enrolment, and the checkout says so. Nothing on the page may
  // send a visitor there (sell-page-purchase.spec.ts, round 1's fix).
  it('offers no way in, and no lead, when no path is open', () => {
    expect(leadOf(offer())).toBeNull();
    const closed = salesPageOf(input([section('hero')], { offer: offer() }));
    expect(closed.lead).toBeNull();
    const price = closed.chapters.at(-1);
    expect(price?.kind === 'price' && price.ways).toEqual([]);
  });

  it('counts only the paths the offer read says are open', () => {
    // A price is set, but the course is not taking it (`offer.paths`, the
    // authoritative list): not a way in.
    const priced = offer({
      paths: ['tier'],
      purchase: { priceCents: 4900 },
      subscription: { planId: 'p', priceMonthly: 900, priceAnnual: 9000 },
      tiers: [tier],
    });
    expect(waysOf(priced, 'Of Blood & Bones').map((w) => w.pathId)).toEqual([
      'tier:t1',
    ]);
    expect(leadOf(priced)).toEqual({
      kind: 'tier',
      label: 'Begin, from £8 a month',
      second: null,
    });
    expect(leadOf(offer({ purchase: { priceCents: 4900 } }))).toBeNull();
  });

  // Codex-2hxff.60: an owner whose payment is disputed is paused, not
  // redirected inside; they are offered no Buy or Join, only the notice.
  it('offers a disputed owner no way in, only the notice', () => {
    const open = offer({ paths: ['purchase'], purchase: { priceCents: 4900 } });
    const held = salesPageOf(
      input([section('hero')], { offer: open, hold: 'subscription_dispute' })
    );
    expect(held.lead).toBeNull();
    const price = held.chapters.at(-1);
    expect(price?.kind === 'price' && price.ways).toEqual([]);
    expect(price?.kind === 'price' && price.paused).toEqual({
      title: COPY.cta.pausedTitle,
      body: COPY.cta.pausedSubscription,
    });
    const bought = salesPageOf(
      input([section('hero')], { offer: null, hold: 'purchase_dispute' })
    ).chapters.at(-1);
    expect(bought?.kind === 'price' && bought.paused?.body).toBe(
      COPY.cta.pausedPurchase
    );
    expect(bought?.kind === 'price' && bought.ways).toEqual([]);
    const visitor = salesPageOf(input([section('hero')], { offer: open }));
    expect(visitor.chapters.at(-1)).toMatchObject({ paused: null });
  });

  it('shows no price when the offer could not be read', () => {
    const price = salesPageOf(
      input([section('hero')], { offer: null })
    ).chapters.at(-1);
    expect(price?.kind === 'price' && price.ways).toBeNull();
    expect(salesPageOf(input([], { offer: null })).lead).toBeNull();
  });
});

describe('the words', () => {
  it('shows a long text’s first sentences, a little over is shown whole', () => {
    expect(cutText('a'.repeat(230), 200).short).toBeNull();
    const t = `${'One two three four five six seven eight nine ten. '.repeat(3)}${'More words follow here. '.repeat(10)}`;
    const cut = cutText(t, 200);
    expect(cut.short?.endsWith('.')).toBe(true);
    expect((cut.short ?? '').length).toBeLessThanOrEqual(201);
  });

  it('says what it asks of you in numbers from the curriculum', () => {
    expect(factsOf(pathOf([stage(0), stage(1)]))).toEqual([
      ['4', 'practices'],
      ['10 to 20 min', 'each'],
      ['1 h', 'in all'],
      ['2', 'stages'],
    ]);
  });
});

// Codex-4mxee.10.18 step 3: a press to a sales page holds its ground at the
// first chapter's glow (`SalesHeld`, `arcAt([], 0)`) before the page is read,
// so the first chapter must always be the film, at the film's arc.
describe('the first chapter, as a held page draws it', () => {
  it('is always the film, at the arc a held page draws (arcAt([], 0))', () => {
    for (const sections of [
      [],
      [section('hero')],
      [section('video'), section('hero'), section('pricing')],
    ]) {
      const { chapters } = salesPageOf(input(sections));
      expect(chapters[0]?.kind).toBe('film');
      expect(arcAt(chapters, 0)).toEqual(arcAt([], 0));
    }
  });
});
