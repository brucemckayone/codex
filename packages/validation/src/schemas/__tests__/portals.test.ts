import type { PortalDoc } from '@codex/shared-types';
import { describe, expect, it } from 'vitest';
import {
  discardPortalDraftQuerySchema,
  listPortalsQuerySchema,
  makePortalBodySchema,
  portalAddressBodySchema,
  portalDocSchema,
  portalDrawingsQuerySchema,
  portalPictureKindQuerySchema,
  portalPiecesQuerySchema,
  savePortalDraftBodySchema,
} from '../portals';

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const PIECE = '33333333-3333-4333-8333-333333333333';

const stage = (id = ID, practices = [{ content: PIECE, tryIt: false }]) => ({
  id,
  name: 'Going under',
  gloss: '',
  about: '',
  picture: null,
  practices,
});

/** A portal with something in every field. */
const full = (): PortalDoc => ({
  title: 'Of bone ',
  line: 'A line, still being typed ',
  forYou: 'Said large.\nAnd what follows, small.',
  after: ['One', ''],
  needs: '',
  guide: {
    name: 'Somebody',
    role: '',
    words: '',
    picture: { key: 'a/b/guide', w: null, h: null },
  },
  voices: [{ text: 'It held.', by: 'A member' }],
  faq: [{ question: 'When?', answer: '' }],
  off: ['why', 'faq'],
  page: 'today',
  choices: {
    today: {
      world: 'mist',
      lettered: true,
      signs: ['One', 'Two'],
      feel: [{ title: 'Rest', line: '' }],
      reel: OTHER,
      none: null,
      picture: { key: 'a/b/choice', w: 1200, h: 800 },
      empty: [],
    },
    through: {},
  },
  cover: { key: 'a/b/cover', w: 1600, h: 900, drawn: 'marrow-1' },
  firstPicture: { key: 'a/b/first', w: 1600, h: 900 },
  film: OTHER,
  searchWords: { title: '', line: '' },
  stages: [stage(), stage(OTHER, [])],
  price: { once: 3, monthly: null, yearly: 0, memberships: [ID] },
  payWords: {
    ways: {
      purchase: {
        name: 'Walk it with me',
        line: 'All of it',
        points: ['A map'],
      },
      [`tier:${OTHER}`]: { name: '', line: '', points: [] },
    },
    best: `tier:${OTHER}`,
    note: 'Begin whenever you like',
  },
  ours: ['You start strong, then life gets in the way.'],
  oldWords: [{ part: 'text', title: true, text: 'Before you begin' }],
});

const refused = (change: Partial<PortalDoc>): boolean =>
  !portalDocSchema.safeParse({ ...full(), ...change }).success;

describe('a portal document', () => {
  it('has words only for a way that the checkout could have', () => {
    const { payWords } = full();
    const way = { name: 'A', line: '', points: [] };
    for (const id of ['', 'gift', 'tier:gold', 'purchase '])
      expect(
        refused({
          payWords: { ...payWords, ways: Object.fromEntries([[id, way]]) },
        }),
        id
      ).toBe(true);
    expect(refused({ payWords: { ...payWords, best: 'gift' } })).toBe(true);
    expect(refused({ payWords: { ...payWords, best: null } })).toBe(false);
  });

  it('comes back exactly as it was typed', () => {
    expect(portalDocSchema.parse(full())).toEqual(full());
  });

  it('is saved while it is not ready: no name, no stages, no price', () => {
    const doc: PortalDoc = {
      ...full(),
      title: '',
      stages: [],
      price: { once: null, monthly: 900, yearly: null, memberships: [] },
    };
    expect(portalDocSchema.parse(doc)).toEqual(doc);
  });

  it('takes words as long as today’s builder can store', () => {
    expect(refused({ forYou: 'a'.repeat(16_384) })).toBe(false);
    expect(refused({ forYou: 'a'.repeat(16_385) })).toBe(true);
  });

  it('refuses a document too large to save', () => {
    const long = 'a'.repeat(16_000);
    expect(refused({ after: Array.from({ length: 17 }, () => long) })).toBe(
      true
    );
    expect(refused({ after: Array.from({ length: 15 }, () => long) })).toBe(
      false
    );
  });

  it('refuses a field it does not know, so nothing is dropped in silence', () => {
    expect(
      portalDocSchema.safeParse({ ...full(), nobody: 'knows' }).success
    ).toBe(false);
    expect(
      portalDocSchema.safeParse({
        ...full(),
        stages: [{ ...stage(), film: ID }],
      }).success
    ).toBe(false);
  });

  it('refuses a missing field', () => {
    for (const key of Object.keys(full())) {
      const doc: Record<string, unknown> = { ...full() };
      delete doc[key];
      expect(portalDocSchema.safeParse(doc).success, key).toBe(false);
    }
  });

  it('holds a stage once, and a piece once in a stage', () => {
    expect(refused({ stages: [stage(), stage()] })).toBe(true);
    const twice = { content: PIECE, tryIt: false };
    expect(refused({ stages: [stage(ID, [twice, twice])] })).toBe(true);
    // The same piece in two stages is kept: some portals have it.
    expect(refused({ stages: [stage(ID), stage(OTHER)] })).toBe(false);
  });

  it('refuses a picture without its key', () => {
    expect(refused({ cover: { key: '', w: 1, h: 1, drawn: null } })).toBe(true);
  });
});

describe('the requests', () => {
  it('a save sends the number it was given and the whole document', () => {
    const body = { rev: 0, doc: full(), changes: 2 };
    expect(savePortalDraftBodySchema.parse(body)).toEqual(body);
    expect(
      savePortalDraftBodySchema.safeParse({ doc: full(), changes: 0 }).success
    ).toBe(false);
  });

  it('a new one has a name or a document, not both and not neither', () => {
    expect(makePortalBodySchema.parse({ title: ' Bone ' })).toEqual({
      title: 'Bone',
    });
    expect(makePortalBodySchema.parse({ doc: full() })).toEqual({
      doc: full(),
    });
    for (const body of [{}, { title: '  ' }, { title: 'a', doc: full() }]) {
      expect(makePortalBodySchema.safeParse(body).success).toBe(false);
    }
  });

  it('an address is small letters, numbers and single hyphens', () => {
    const ok = (slug: string) =>
      portalAddressBodySchema.safeParse({ slug }).success;
    expect(ok('of-blood-and-bones-2')).toBe(true);
    for (const slug of ['', 'Of', 'a--b', '-a', 'a b', 'a/b', 'é']) {
      expect(ok(slug), slug).toBe(false);
    }
  });

  it('a picture of a stage says which stage, and no other does', () => {
    const space = { organizationId: ID };
    const ok = (query: object) =>
      portalPictureKindQuerySchema.safeParse({ ...space, ...query }).success;
    expect(ok({ for: 'cover' })).toBe(true);
    expect(ok({ for: 'stage', stageId: OTHER })).toBe(true);
    expect(ok({ for: 'stage' })).toBe(false);
    expect(ok({ for: 'hero' })).toBe(false);
  });

  it('drawings name their cover and their inks', () => {
    const query = {
      organizationId: ID,
      key: 'courses/x/cover/1',
      inks: 'mono',
    };
    const ok = (over: object) =>
      portalDrawingsQuerySchema.safeParse({ ...query, ...over }).success;
    expect(ok({})).toBe(true);
    expect(ok({ inks: '../mono' })).toBe(false);
    expect(ok({ key: '' })).toBe(false);
  });

  it('a list has its page and limit, and never more than its limit', () => {
    const space = { organizationId: ID };
    expect(listPortalsQuerySchema.parse(space)).toEqual({
      ...space,
      page: 1,
      limit: 50,
    });
    expect(
      listPortalsQuerySchema.safeParse({ ...space, limit: '51' }).success
    ).toBe(false);
    expect(
      portalPiecesQuerySchema.parse({ ...space, unused: 'false' }).unused
    ).toBe(false);
    expect(
      portalPiecesQuerySchema.parse({ ...space, unused: 'true', limit: '24' })
    ).toEqual({ ...space, page: 1, limit: 24, unused: true });
  });

  it('throwing a draft away names the number in the address', () => {
    const query = { organizationId: ID, rev: '7' };
    expect(discardPortalDraftQuerySchema.parse(query).rev).toBe(7);
    expect(
      discardPortalDraftQuerySchema.safeParse({ organizationId: ID }).success
    ).toBe(false);
  });
});
