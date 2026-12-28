import { FOCUS_KEY, LEAD_KEY } from '@codex/validation';
import { describe, expect, test } from 'vitest';
import {
  BLOCKS,
  blockRows,
  changedBlock,
  type FrontFacts,
  frontFacts,
  frontToSave,
  leadNa,
  mediaNa,
  ownFront,
  pairNote,
  shownLead,
  shownMedia,
  shownTop,
  withCta,
  withFocus,
  withLayout,
  withLead,
  withLook,
  withPending,
  withQuote,
  withShown,
  withWords,
} from './front-editor';
import type { FrontPerson, FrontPiece } from './front-model';

const ALL: FrontFacts = {
  film: true,
  filmFrame: true,
  picture: true,
  pictures: { work: true, portal: true, person: true },
  free: true,
  portal: true,
  subjects: true,
  person: true,
  several: true,
};
const BARE: FrontFacts = {
  film: false,
  filmFrame: false,
  picture: false,
  pictures: { work: false, portal: false, person: false },
  free: false,
  portal: false,
  subjects: false,
  person: false,
  several: false,
};

describe('the blocks, in their order (H BLOCKS)', () => {
  test('eight, top first and close last, each with its rule', () => {
    expect(BLOCKS.map((b) => b.key)).toEqual([
      'top',
      'taste',
      'portal',
      'inside',
      'who',
      'proof',
      'offer',
      'close',
    ]);
    expect(BLOCKS.filter((b) => b.rule === 'choice').map((b) => b.key)).toEqual(
      ['who', 'proof']
    );
  });
});

describe('the lead: one that needs what the org has not got falls back', () => {
  test('a piece of work needs a free piece, a portal a portal', () => {
    expect(leadNa(BARE)).toEqual({
      work: 'Needs a free piece. You have none yet.',
      portal: 'Needs a portal. You have none yet.',
    });
    expect(leadNa(ALL)).toEqual({});
  });

  test('what the page opens with when the lead cannot', () => {
    expect(shownLead('work', BARE)).toBe('idea');
    expect(shownLead('subjects', { ...ALL, subjects: false })).toBe('idea');
    expect(shownLead('portal', ALL)).toBe('portal');
  });

  test('the pair note says what happens, in words', () => {
    expect(pairNote('mixed', 'idea', ALL)).toBe(
      'The usual pairing: the page opens with what the Home is built around.'
    );
    expect(pairNote('mixed', 'work', BARE)).toBe(
      'A piece of work needs something you have not got, so the page opens with the idea instead.'
    );
    expect(pairNote('read', 'portal', ALL)).toBe(
      'Visitors see the selling page and members see the Home, so they can differ. Yours opens with the main portal and the Home is built for mostly articles. Nothing is hidden.'
    );
  });
});

describe('behind the words: the choices that would break are greyed', () => {
  test('Letter has no world; no film or picture greys them', () => {
    expect(mediaNa('letter', 'idea', ALL)).toEqual({
      world: 'Not in Letter: its words stand on your own ground.',
    });
    expect(mediaNa('world', 'idea', BARE)).toEqual({
      picture: 'Needs a picture. You have none yet.',
      film: 'Needs a film. You have none yet.',
    });
  });

  test('a film needs its first frame, or the org picture', () => {
    const noFrame = { ...ALL, filmFrame: false, picture: false };
    expect(mediaNa('world', 'idea', noFrame).film).toBe(
      'Needs your film’s first frame, or a picture of your own.'
    );
    expect(mediaNa('world', 'idea', { ...noFrame, picture: true }).film).toBe(
      undefined
    );
  });

  test('a lead with its own picture is a picture', () => {
    const own = {
      ...BARE,
      free: true,
      pictures: { ...BARE.pictures, work: true },
    };
    expect(mediaNa('stage', 'work', own).picture).toBeUndefined();
    expect(mediaNa('stage', 'idea', own).picture).toBeDefined();
  });

  test('what the page draws: the asked media, else its fallback', () => {
    expect(shownMedia({ look: 'stage' }, 'idea', ALL)).toBe('picture');
    expect(shownMedia({ look: 'stage' }, 'idea', BARE)).toBe('world');
    expect(shownMedia({ look: 'letter' }, 'idea', BARE)).toBe('none');
    expect(
      shownMedia({ look: 'letter', layouts: { media: 'world' } }, 'idea', ALL)
    ).toBe('picture');
    expect(
      shownMedia({ layouts: { media: 'film' } }, 'idea', {
        ...ALL,
        film: false,
      })
    ).toBe('picture');
  });

  test('beside a framed picture falls back with nothing to frame', () => {
    expect(shownTop({ look: 'letter' }, 'idea', ALL)).toBe('side');
    expect(shownTop({ look: 'letter' }, 'idea', BARE)).toBe('centre');
    expect(
      shownTop({ look: 'stage', layouts: { top: 'side' } }, 'idea', BARE)
    ).toBe('low');
  });
});

describe('each block row', () => {
  test('names what is picked, greys side with nothing to frame', () => {
    const rows = blockRows({ look: 'letter' }, 'idea', BARE);
    const top = rows.find((r) => r.key === 'top');
    expect(top?.picked).toBe('Centred');
    expect(top?.choices.find((c) => c.value === 'side')?.na).toBe(
      'Beside a framed picture needs a picture or your film behind your words.'
    );
    expect(rows.find((r) => r.key === 'taste')?.needs).toBe(
      'Shows when you have a free piece.'
    );
  });

  test('with one person making the work, Who is their letter: neither layout is offered, each says why', () => {
    const one = { ...ALL, several: false };
    const who = blockRows({ layouts: { who: 'faces' } }, 'idea', one).find(
      (r) => r.key === 'who'
    );
    expect(who?.now).toBe('letter');
    expect(who?.choices.map((c) => c.na)).toEqual([
      'With one person making the work, your page shows them in their own words.',
      'With one person making the work, your page shows them in their own words.',
    ]);
  });

  test('with two people or more, Who offers both layouts, as saved', () => {
    const who = blockRows({ layouts: { who: 'faces' } }, 'idea', ALL).find(
      (r) => r.key === 'who'
    );
    expect(who?.now).toBe('faces');
    expect(who?.choices.every((c) => c.na === undefined)).toBe(true);
  });

  test('a switched-off block says so, and offers no layouts', () => {
    const who = blockRows({ off: ['who'] }, 'idea', ALL).find(
      (r) => r.key === 'who'
    );
    expect(who?.off).toBe(true);
    expect(who?.picked).toBe('Not shown');
    expect(who?.switchable).toBe(true);
  });
});

describe('the writers keep the stored value small', () => {
  test('a new look starts from its own layouts', () => {
    expect(
      withLook(
        { look: 'world', layouts: { taste: 'list' }, say: 'Hi' },
        'stage'
      )
    ).toEqual({ look: 'stage', say: 'Hi' });
  });

  test('a layout equal to the look’s own is not written', () => {
    expect(withLayout({ look: 'world' }, 'taste', 'lead')).toEqual({
      look: 'world',
      layouts: { taste: 'lead' },
    });
    expect(
      withLayout({ look: 'world', layouts: { taste: 'lead' } }, 'taste', 'row')
    ).toEqual({
      look: 'world',
    });
    expect(withLayout({}, 'taste', 'billboard')).toEqual({});
  });

  test('a switch writes the list of blocks off, once each', () => {
    expect(withShown({}, 'proof', false)).toEqual({ off: ['proof'] });
    expect(withShown({ off: ['proof', 'who'] }, 'proof', true)).toEqual({
      off: ['who'],
    });
    expect(withShown({ off: ['who'] }, 'who', true)).toEqual({});
  });

  test('empty words are not written; the button’s default is not either', () => {
    expect(withWords({ say: 'Old' }, 'say', '  ')).toEqual({});
    expect(withWords({}, 'line', 'A line')).toEqual({ line: 'A line' });
    expect(withCta({ cta: 'own', ctaWords: 'Come in' }, 'join')).toEqual({
      ctaWords: 'Come in',
    });
    expect(withCta({}, 'start')).toEqual({ cta: 'start' });
  });

  test('a quote is added, changed and taken away', () => {
    const q = { text: 'It changed me.', by: 'Ana', permission: true as const };
    const one = withQuote({}, 0, q);
    expect(one).toEqual({ quotes: [q] });
    expect(withQuote(one, 1, { ...q, by: 'Bo' }).quotes).toHaveLength(2);
    expect(withQuote(one, 0, null)).toEqual({});
  });

  test('focus resets the lead to its own; a lead equal to it is not written', () => {
    expect(withFocus({ [LEAD_KEY]: 'portal', x: '1' }, 'read')).toEqual({
      [FOCUS_KEY]: 'read',
      x: '1',
    });
    expect(withFocus({ [FOCUS_KEY]: 'read' }, 'mixed')).toEqual({});
    expect(withLead({}, 'portals', 'portal')).toEqual({});
    expect(withLead({}, 'portals', 'idea')).toEqual({ [LEAD_KEY]: 'idea' });
  });
});

describe('the preview opens at the block just changed', () => {
  test('a layout or a switch below the first screen names its block', () => {
    expect(changedBlock({}, { layouts: { offer: 'table' } })).toBe('offer');
    expect(changedBlock({}, { off: ['proof'] })).toBe('proof');
    expect(
      changedBlock(
        { quotes: [] },
        { quotes: [{ text: 'a', by: 'b', permission: true }] }
      )
    ).toBe('proof');
  });

  test('the first screen and the words stay at the top', () => {
    expect(changedBlock({}, { layouts: { top: 'low' } })).toBeNull();
    expect(changedBlock({}, { layouts: { media: 'none' } })).toBeNull();
    expect(changedBlock({}, { say: 'New' })).toBeNull();
  });
});

describe('what the framed Front reports it has', () => {
  const img = { src: 'https://cdn.test/a.webp', w: 800, h: 450 };
  const piece = (over: Partial<FrontPiece> = {}): FrontPiece => ({
    id: 'a',
    slug: 'a',
    title: 'A',
    kind: 'video',
    image: img,
    seconds: 60,
    by: null,
    topic: null,
    access: 'free',
    priceCents: null,
    preview: true,
    publishedAt: '2026-12-01T00:00:00Z',
    desc: null,
    ...over,
  });
  const base = {
    settings: { focus: 'mixed' as const, lead: 'idea' as const },
    pieces: [] as FrontPiece[],
    portals: [],
    picture: null,
    film: null,
    leadTopics: null,
    leadPeople: null,
  };

  test('an org with nothing has nothing', () => {
    expect(frontFacts(base)).toEqual(BARE);
  });

  test('each fact from what the page draws from', () => {
    const facts = frontFacts({
      ...base,
      pieces: [piece(), piece({ id: 'b', access: 'members' })],
      portals: [
        {
          id: 'p',
          slug: 'p',
          title: 'P',
          desc: null,
          image: null,
          stages: 1,
          practices: 1,
          priceCents: null,
          onPlan: true,
          featured: true,
        },
      ],
      picture: { ...img, alt: '' },
      film: { title: 'F', length: '0:29', poster: null },
      leadTopics: ['a', 'b', 'c'].map((id) => ({
        id,
        name: id,
        slug: id,
        blurb: null,
        image: img,
        count: 1,
      })),
    });
    expect(facts).toEqual({
      film: true,
      filmFrame: false,
      picture: true,
      pictures: { work: true, portal: false, person: false },
      free: true,
      portal: true,
      subjects: true,
      person: false,
      several: false,
    });
  });

  test('two people or more is several; one is not', () => {
    const person = (id: string): FrontPerson => ({
      id,
      name: id,
      first: id,
      username: null,
      image: null,
      craft: null,
      bio: null,
      count: 1,
    });
    expect(frontFacts({ ...base, leadPeople: [person('a')] }).several).toBe(
      false
    );
    expect(
      frontFacts({ ...base, leadPeople: [person('a'), person('b')] }).several
    ).toBe(true);
  });

  test('a paid piece is no taste, and two subjects are not three', () => {
    const facts = frontFacts({
      ...base,
      pieces: [piece({ access: 'paid' })],
      leadTopics: ['a', 'b'].map((id) => ({
        id,
        name: id,
        slug: id,
        blurb: null,
        image: img,
        count: 1,
      })),
    });
    expect(facts.free).toBe(false);
    expect(facts.subjects).toBe(false);
  });
});

describe('what the brand save sends', () => {
  test('the org part only: the uploads are the server’s', () => {
    expect(
      ownFront({
        look: 'stage',
        say: 'Hi',
        picture: {
          key: 'front/00000000-0000-4000-8000-000000000000/pictures/00000000-0000-4000-8000-000000000001',
          w: 1,
          h: 1,
        },
        poster: { colours: '0123456789abcdef' },
      })
    ).toEqual({ look: 'stage', say: 'Hi' });
  });

  test('none set is null, a draft without the field sends nothing', () => {
    expect(frontToSave({})).toBeNull();
    expect(frontToSave(undefined)).toBeUndefined();
    expect(frontToSave({ look: 'letter' })).toBe('{"look":"letter"}');
  });
});

describe('the studio preview draws the unsaved choices', () => {
  const PICTURE = {
    key: 'front/00000000-0000-4000-8000-000000000000/pictures/00000000-0000-4000-8000-000000000001',
    w: 1600,
    h: 900,
  };
  const ORG = {
    id: '00000000-0000-4000-8000-000000000000',
    slug: 'obb',
    name: 'OBB',
    front: JSON.stringify({ look: 'stage', say: 'Saved', picture: PICTURE }),
    brandColors: { primary: '#C24129' },
    brandFineTune: { tokenOverrides: '{"card-style":"smoke"}' },
  };

  test('nothing open: the saved org', () => {
    expect(withPending(ORG, null)).toBe(ORG);
  });

  test('the draft’s words and look, the saved picture, the draft’s overrides', () => {
    const shown = withPending(ORG, {
      front: { look: 'letter' },
      tokenOverrides: { 'front-lead': 'portal' },
      primaryColor: '#112233',
      secondaryColor: null,
      accentColor: null,
      backgroundColor: '#FFFFFF',
    });
    expect(JSON.parse(shown.front ?? '{}')).toEqual({
      look: 'letter',
      picture: PICTURE,
    });
    expect(shown.brandFineTune?.tokenOverrides).toBe('{"front-lead":"portal"}');
    expect(shown.brandColors).toEqual({
      primary: '#112233',
      secondary: null,
      accent: null,
      background: '#FFFFFF',
    });
  });
});
