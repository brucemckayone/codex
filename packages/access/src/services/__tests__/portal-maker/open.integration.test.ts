/**
 * One portal opened in the maker, the pieces it can choose from, and the people
 * inside it.
 */
import {
  content,
  courseSubscriptionPlans,
  courses,
  courseTestimonials,
  landingPages,
  mediaItems,
  organizationMemberships,
  practiceCompletions,
  stagePractices,
  stripeConnectAccounts,
  users,
} from '@codex/database/schema';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  type Piece,
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import { and, eq } from 'drizzle-orm';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { CourseJourneyService } from '../../course-journey-service';
import type { PieceSearch } from '../../portal-maker/pieces';
import {
  canBePaid,
  docOf,
  FEE,
  makerIs,
  makerOn,
  PICTURES,
  stageOf,
} from '../helpers/portal-maker';

const db = setupTestDatabase();
const maker = makerOn(db);
let world: PortalReadersWorld;
let me: string;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'maker-open');
  me = world.person('team');
}, 60_000);
afterEach(() => world.clear());
afterAll(teardownTestDatabase);

const open = (id: string, on = maker, by = me) =>
  on.open(world.orgId, id, by, PICTURES);

describe('one opened', () => {
  it('has its old page, and all that its course holds', async () => {
    const id = world.portal('live');
    const cover = `courses/${id}/cover/1200x800-0f0f0f0f`;
    const first = `courses/${id}/hero/1600x900-0f0f0f0f`;
    await db
      .update(courses)
      .set({
        coverImageKey: cover,
        heroImageKey: first,
        heroMediaId: world.id('media only'),
        coverEngraving: 'mono-0f0f0f0f',
        kicker: 'A portal',
        guide: { name: 'Somebody', bio: 'Of the sea' },
        guidePictureKey: `courses/${id}/guide`,
        introVideoMediaId: world.id('media free'),
        previewVideoMediaId: world.id('media paid'),
      })
      .where(eq(courses.id, id));
    await db.insert(courseTestimonials).values([
      { courseId: id, quote: 'Second', authorName: 'B', sortOrder: 2 },
      { courseId: id, quote: 'First', authorName: 'A', sortOrder: 1 },
      {
        courseId: id,
        quote: 'Taken out',
        authorName: 'C',
        sortOrder: 0,
        deletedAt: new Date(),
      },
    ]);
    const opened = await open(id);
    expect(opened).toMatchObject({
      id,
      state: 'live',
      pageUp: true,
      slug: world.slug('portal-live'),
      rev: 0,
      draft: null,
      live: null,
      from: 'oldPage',
      fee: FEE,
      payoutsReady: false,
      spacePayoutsReady: true,
      payers: { monthly: 2, yearly: 0 },
      lastPlan: null,
      inside: { bought: 3, given: 1, monthly: 1, members: 2 },
      memberships: [
        { id: world.tierAll, name: 'All', monthly: 900, hidden: false },
        { id: world.tierOther, name: 'Other', monthly: 1900, hidden: false },
      ],
      oldPage: {
        wasPublic: true,
        title: 'portal live',
        lede: 'The line of live',
        kicker: 'A portal',
        guide: {
          name: 'Somebody',
          bio: 'Of the sea',
          // From before sizes were kept in the name.
          picture: { key: `courses/${id}/guide`, w: null, h: null },
        },
        cover: { key: cover, w: 1200, h: 800, drawn: 'mono-0f0f0f0f' },
        firstPicture: { key: first, w: 1600, h: 900 },
        voices: [{ quote: 'First' }, { quote: 'Second' }],
        intro: world.id('media free'),
        clip: world.id('media only'),
        reel: world.id('media paid'),
        price: {
          once: 4000,
          monthly: 700,
          yearly: 7000,
          memberships: [world.tierAll, world.tierOther],
        },
      },
    });
    expect(world.written(opened.oldPage?.stages.map((s) => s.id))).toEqual([
      '<stage live one>',
      '<stage live two>',
      '<stage live three>',
    ]);
    expect(
      world.written(opened.oldPage?.stages[2]?.practices.map((p) => p.content))
    ).toEqual([
      '<piece draft>',
      '<piece withdrawn>',
      '<piece inTwoPortals>',
      '<piece free>',
    ]);
    expect(opened.pictures).toEqual({
      [cover]: `${PICTURES}/${cover}/md.webp`,
      [first]: `${PICTURES}/${first}/lg.webp`,
      [`courses/${id}/guide`]: `${PICTURES}/courses/${id}/guide/lg.webp`,
    });
    expect(opened.films).toEqual({
      [world.id('media free')]: {
        title: 'media free',
        minutes: 5,
        gone: false,
      },
      [world.id('media only')]: {
        title: 'media only',
        minutes: 10,
        gone: false,
      },
      [world.id('media paid')]: {
        title: 'media paid',
        minutes: 6,
        gone: false,
      },
    });
  });

  it('names every piece and film of the draft, those that are gone too', async () => {
    const other = await portalReadersWorld(db, 'maker-open-other');
    try {
      const id = world.portal('live');
      const pieces: Piece[] = ['free', 'only', 'draft', 'gone', 'members'];
      await maker.save(world.orgId, id, me, {
        rev: 0,
        changes: 1,
        doc: docOf({
          film: other.id('media free'),
          choices: { breath: { film: world.id('media recording') } },
          stages: [
            stageOf(world.id('new stage'), [
              ...pieces.map(world.piece),
              other.piece('free'),
            ]),
          ],
        }),
      });
      await db
        .update(mediaItems)
        .set({ deletedAt: new Date() })
        .where(eq(mediaItems.id, world.id('media recording')));
      const opened = await open(id);
      const named = (piece: Piece) => opened.pieces[world.piece(piece)];
      expect(named('free')).toEqual({
        title: 'piece free',
        kind: 'video',
        minutes: 5,
        picture: expect.stringContaining('maker-open/thumbs/free'),
        published: true,
        // In a portal, and free: nothing but the save of one takes it out.
        leavesLibrary: true,
        portalsOnly: false,
        gone: false,
        left: false,
      });
      expect(named('only')).toMatchObject({ portalsOnly: true, gone: false });
      expect(named('members')).toMatchObject({
        leavesLibrary: false,
        portalsOnly: false,
      });
      expect(named('draft')).toMatchObject({ published: false, gone: false });
      expect(named('gone')).toMatchObject({ title: 'piece gone', gone: true });
      // Another space's says nothing of itself.
      expect(opened.pieces[other.piece('free')]).toMatchObject({
        title: '',
        gone: true,
      });
      expect(opened.films[other.id('media free')]).toEqual({
        title: '',
        minutes: null,
        gone: true,
      });
      expect(opened.films[world.id('media recording')]).toMatchObject({
        title: 'media recording',
        gone: true,
      });
    } finally {
      await other.clear();
    }
  });

  it('names no film of somebody who only pays to be a member', async () => {
    const payer = world.person('member');
    await db.insert(organizationMemberships).values({
      organizationId: world.orgId,
      userId: payer,
      role: 'subscriber',
      status: 'active',
    });
    const film = world.id('a film of their own');
    await db.insert(mediaItems).values({
      id: film,
      creatorId: payer,
      title: 'Private',
      mediaType: 'video',
      status: 'uploading',
      r2Key: `${world.slug('private')}/original`,
    });
    const id = world.portal('live');
    await maker.save(world.orgId, id, me, {
      rev: 0,
      changes: 1,
      doc: docOf({ film }),
    });
    expect((await open(id)).films[film]).toEqual({
      title: '',
      minutes: null,
      gone: true,
    });
  });

  it('opens all the same when its fee can’t be read', async () => {
    const feeFor = vi.fn(async () => {
      throw new Error('down');
    });
    const opened = await open(world.portal('live'), makerOn(db, { feeFor }));
    expect(opened.fee).toBeNull();
    // The fee of whoever is paid for it, not of whoever opens it.
    expect(feeFor).toHaveBeenCalledWith(world.orgId, world.person('creator'));
  });

  it('says whose payouts they are, by who made it and not by who opens it', async () => {
    const id = world.portal('live');
    const creator = world.person('creator');
    await db
      .update(users)
      .set({ name: 'Who made it' })
      .where(eq(users.id, creator));
    expect((await open(id, maker, creator)).payoutsOf).toEqual({ you: true });
    const theirs = { you: false, name: 'Who made it' };
    expect((await open(id)).payoutsOf).toEqual(theirs);
    // Whoever saved it last is still not who is paid.
    await maker.save(world.orgId, id, me, { rev: 0, changes: 1, doc: docOf() });
    const thrown = maker.discard(world.orgId, id, me, 1, PICTURES);
    expect((await thrown).payoutsOf).toEqual(theirs);
    // Nor is whoever its page goes by: its sales go by its course.
    await db
      .update(landingPages)
      .set({ creatorId: me })
      .where(eq(landingPages.id, world.id('page live')));
    expect((await open(id)).payoutsOf).toEqual(theirs);
  });

  it('says what it was sold for last, once it is sold so no more', async () => {
    const id = world.portal('live');
    const its = eq(courseSubscriptionPlans.courseId, id);
    await db
      .update(courseSubscriptionPlans)
      .set({ isActive: false })
      .where(its);
    expect(await open(id)).toMatchObject({
      lastPlan: { monthly: 700, yearly: 7000 },
      // Who pays goes on.
      payers: { monthly: 2, yearly: 0 },
      oldPage: { price: { monthly: null, yearly: null } },
    });
    // A copy never was, and nobody pays for it.
    const { id: copy } = await new CourseJourneyService({
      db,
      environment: 'test',
      offers: undefined,
    }).duplicateJourneyPage(world.orgId, me, world.id('page live'));
    expect(await open(copy)).toMatchObject({
      lastPlan: null,
      payers: { monthly: 0, yearly: 0 },
    });
  });

  it('says whether the space can be paid, where somebody else owns it', async () => {
    const id = world.portal('live');
    const creator = world.person('creator');
    const owns = (userId: string, role: 'owner' | 'admin') =>
      db
        .update(organizationMemberships)
        .set({ role })
        .where(
          and(
            eq(organizationMemberships.organizationId, world.orgId),
            eq(organizationMemberships.userId, userId)
          )
        );
    const ready = async () => {
      const { payoutsReady, spacePayoutsReady, spacePayoutsOf } =
        await open(id);
      return { payoutsReady, spacePayoutsReady, spacePayoutsOf };
    };
    await db
      .update(users)
      .set({ name: 'Who owns it' })
      .where(eq(users.id, creator));
    // Whoever made it owns it: their own account is asked for once.
    expect(await ready()).toEqual({
      payoutsReady: false,
      spacePayoutsReady: true,
      spacePayoutsOf: { you: false, name: 'Who owns it' },
    });
    await owns(creator, 'admin');
    await owns(me, 'owner');
    expect(await ready()).toEqual({
      payoutsReady: false,
      spacePayoutsReady: false,
      spacePayoutsOf: { you: true },
    });
    await canBePaid(db, me, world.orgId);
    expect((await ready()).spacePayoutsReady).toBe(true);
    for (const off of [
      { payoutsEnabled: false, chargesEnabled: true },
      { payoutsEnabled: true, chargesEnabled: false },
    ]) {
      await db
        .update(stripeConnectAccounts)
        .set(off)
        .where(eq(stripeConnectAccounts.userId, me));
      expect((await ready()).spacePayoutsReady).toBe(false);
    }
    await db
      .delete(stripeConnectAccounts)
      .where(eq(stripeConnectAccounts.userId, me));
  });

  it('says whether whoever made it is on the team still', async () => {
    const id = world.portal('live');
    const here = async () => (await open(id)).makerIsHere;
    expect(await here()).toBe(true);
    await makerIs(db, world, { status: 'inactive' });
    expect(await here()).toBe(false);
    // Come back to pay for a membership, which is the same row.
    await makerIs(db, world, { status: 'active', role: 'subscriber' });
    expect(await here()).toBe(false);
  });

  it('that has no course yet opens, and can be saved', async () => {
    const pageId = world.id('page neverOut');
    await db
      .update(landingPages)
      .set({ subjectId: null, subjectType: null, publishedAt: null })
      .where(eq(landingPages.id, pageId));
    await db
      .update(courses)
      .set({ deletedAt: new Date() })
      .where(eq(courses.id, world.portal('neverOut')));
    expect(await open(pageId)).toMatchObject({
      id: pageId,
      state: 'draft',
      inside: { bought: 0, given: 0, monthly: 0, members: 0 },
      oldPage: { stages: [] },
    });
    await maker.save(world.orgId, pageId, me, {
      rev: 0,
      doc: docOf(),
      changes: 1,
    });
    expect((await open(pageId)).rev).toBe(1);
  });
});

describe('the pieces to choose from', () => {
  const find = async (over: Partial<PieceSearch> = {}) => {
    const { items, total } = await maker.pieces(
      world.orgId,
      { unused: false, page: 1, limit: 24, ...over },
      PICTURES
    );
    return { items, total, names: items.map(({ title }) => title.slice(6)) };
  };

  it('are all that the space has, with the portals that hold each', async () => {
    const { items, total } = await find();
    // All but the one that was deleted.
    expect(total).toBe(13);
    const piece = (name: Piece) =>
      items.find(({ id }) => id === world.piece(name));
    expect(piece('inTwoPortals')?.inPortals).toEqual([
      { id: world.portal('live'), title: 'portal live' },
      { id: world.portal('second'), title: 'portal second' },
    ]);
    expect(piece('inDeletedStage')?.inPortals).toEqual([]);
    expect(piece('free')).toMatchObject({ free: true, portalsOnly: false });
    expect(piece('only')).toMatchObject({ portalsOnly: true });
    expect(piece('paid')).toMatchObject({ free: false, portalsOnly: false });
    expect(piece('draft')).toMatchObject({ published: false });
  });

  it('can be searched, by kind and by what is in none yet', async () => {
    expect((await find({ q: 'TWO' })).names).toEqual(['inTwoPortals']);
    // What somebody types is only text.
    expect((await find({ q: '%' })).names).toEqual([]);
    expect((await find({ q: '_' })).names).toEqual([]);
    expect((await find({ kind: 'audio' })).names).toEqual(['recording']);
    expect((await find({ kind: 'written' })).names).toEqual(['written']);
    expect((await find({ unused: true })).names.sort()).toEqual([
      'inDeletedStage',
      'inNoPortal',
    ]);
  });

  it('come a page at a time, each once, and none of another space', async () => {
    const other = await portalReadersWorld(db, 'maker-open-other');
    try {
      const pages = await Promise.all(
        [1, 2, 3].map((page) => find({ page, limit: 5 }))
      );
      const ids = pages.flatMap(({ items }) => items.map(({ id }) => id));
      expect(ids).toHaveLength(13);
      expect(new Set(ids).size).toBe(13);
      expect(pages.map(({ total }) => total)).toEqual([13, 13, 13]);
      expect(ids).not.toContain(other.piece('free'));
    } finally {
      await other.clear();
    }
  });
});

describe('the people inside', () => {
  const people = (period: '7d' | 'all' = 'all', id = world.portal('live')) =>
    maker.people(world.orgId, id, period);

  it('are counted by how they came, and by how far they are', async () => {
    const found = await people();
    expect(found).toMatchObject({
      bought: 3,
      given: 1,
      monthly: 1,
      members: 2,
      inside: 7,
      active: 7,
      finished: 0,
      earned: 12_000,
    });
    expect(world.written(found.reached)).toEqual([
      { stageId: '<stage live one>', people: 7 },
      // Who did 'only', and who has done all of it.
      { stageId: '<stage live two>', people: 3 },
      { stageId: '<stage live three>', people: 2 },
    ]);
    // Nobody has been in for a week, and nobody paid.
    expect(await people('7d')).toMatchObject({
      inside: 7,
      active: 0,
      earned: 0,
    });
  });

  it('are those who can open it now, not all who ever ticked', async () => {
    // Had their money back, with the last stage done.
    await db.insert(practiceCompletions).values({
      userId: world.person('boughtRefunded'),
      contentId: world.piece('inTwoPortals'),
      source: 'manual',
    });
    expect((await people()).reached.at(-1)?.people).toBe(2);
    await db
      .delete(practiceCompletions)
      .where(
        and(
          eq(practiceCompletions.userId, world.person('member')),
          eq(practiceCompletions.contentId, world.piece('inTwoPortals'))
        )
      );
    expect((await people()).reached.at(-1)?.people).toBe(1);
  });

  it('are as far as they are on the path that is there now', async () => {
    // What two of them did in the last stage was taken out of it.
    await db
      .update(stagePractices)
      .set({ retiredAt: new Date() })
      .where(
        and(
          eq(stagePractices.stageId, world.stage('live', 'three')),
          eq(stagePractices.contentId, world.piece('inTwoPortals'))
        )
      );
    expect(world.written((await people()).reached)).toEqual([
      { stageId: '<stage live one>', people: 7 },
      { stageId: '<stage live two>', people: 2 },
      { stageId: '<stage live three>', people: 1 },
    ]);
  });

  it('of a portal with nothing in it are nobody further', async () => {
    expect((await people('all', world.portal('empty'))).reached).toEqual([]);
  });
});

it('a deleted piece is not offered', async () => {
  await db
    .update(content)
    .set({ deletedAt: new Date() })
    .where(eq(content.id, world.piece('inNoPortal')));
  const { total } = await maker.pieces(
    world.orgId,
    { unused: false, page: 1, limit: 24 },
    PICTURES
  );
  expect(total).toBe(12);
});
