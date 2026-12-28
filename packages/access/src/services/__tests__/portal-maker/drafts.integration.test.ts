/**
 * The draft of a portal: made, saved over and over from more than one tab, and
 * thrown away. Nothing here changes what a visitor or a member has.
 */
import {
  courseStages,
  courses,
  courseTierAccess,
  landingPages,
  portalDrafts,
  stripeConnectAccounts,
} from '@codex/database/schema';
import type { OrphanedFileService } from '@codex/image-processing';
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  dropPlansOf,
  type Portal,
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
import { draftStaysWithItsPage, saveDraft } from '../../portal-maker/drafts';
import { holdPortal } from '../../portal-maker/find';
import {
  docOf,
  makerOn,
  meanwhile,
  PICTURES,
  stageOf,
  type TestTx,
} from '../helpers/portal-maker';

const db = setupTestDatabase();
const maker = makerOn(db);
const journey = new CourseJourneyService({
  db,
  environment: 'test',
  offers: undefined,
});
let world: PortalReadersWorld;
let me: string;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'maker-drafts');
  me = world.person('team');
}, 60_000);
afterEach(() => world.clear());
afterAll(teardownTestDatabase);

const save = (id: string, rev: number, doc = docOf(), changes = 1) =>
  maker.save(world.orgId, id, me, { rev, doc, changes });
const open = (id: string) => maker.open(world.orgId, id, me, PICTURES);
const make = (title = 'Bone deep') => maker.make(world.orgId, me, { title });
const courseOf = async (id: string) =>
  (await db.select().from(courses).where(eq(courses.id, id)))[0];
const pageOf = async (id: string) =>
  (await db.select().from(landingPages).where(eq(landingPages.id, id)))[0];
const duplicate = async (name: Portal) =>
  (
    await journey.duplicateJourneyPage(
      world.orgId,
      me,
      world.id(`page ${name}`)
    )
  ).id;

const putUp = (tx: TestTx, pageId: string) =>
  tx
    .update(landingPages)
    .set({ status: 'published', publishedAt: new Date() })
    .where(eq(landingPages.id, pageId));

/** A save that has not ended yet, for `meanwhile`. */
const halfSaved =
  (id: string, rev: number, doc = docOf()) =>
  async (tx: TestTx) => {
    const portal = await holdPortal(tx, world.orgId, id);
    if (!portal) throw new Error('no portal');
    await saveDraft(tx, world.orgId, portal, me, { rev, doc, changes: 1 });
  };

describe('a new portal', () => {
  it('has its name and nothing else, and nobody can see it', async () => {
    const made = await make('Of bone & blood');
    expect(made).toEqual({
      id: made.id,
      slug: 'of-bone-blood',
      rev: 1,
    });
    expect(await open(made.id)).toMatchObject({
      id: made.id,
      state: 'draft',
      pageUp: false,
      from: 'maker',
      oldPage: null,
      live: null,
      rev: 1,
      draft: docOf({ title: 'Of bone & blood' }),
    });
    expect(await courseOf(made.id)).toMatchObject({
      status: 'draft',
      creatorId: me,
      organizationId: world.orgId,
    });
  });

  it('of a name that is taken, or not a name, has an address', async () => {
    const slugs = [
      await make(),
      await make(),
      await make('…'),
      await maker.make(world.orgId, me, { doc: docOf({ title: '  ' }) }),
    ].map(({ slug }) => slug);
    expect(slugs).toEqual([
      'bone-deep',
      'bone-deep-2',
      'untitled',
      'untitled-2',
    ]);
  });

  it('of a very long name has an address that can be changed to itself', async () => {
    const { id, slug } = await make(`${'Of bone '.repeat(62)}`.trim());
    expect(slug.length).toBeLessThanOrEqual(150);
    // As a change of address asks for it, wherever the name was cut.
    expect(slug).toMatch(/^of-bone-of(-[a-z]+)+$/);
    expect(await maker.moveTo(world.orgId, id, me, slug)).toEqual({ slug });
    expect((await open(id)).draft?.title).toHaveLength(495);
  });

  it('of one name, made twice at the same moment, is two', async () => {
    const made = await Promise.all([make(), make(), make()]);
    expect(made.map(({ slug }) => slug).sort()).toEqual([
      'bone-deep',
      'bone-deep-2',
      'bone-deep-3',
    ]);
  });

  it('comes with a document, but never with another’s stage', async () => {
    const mine = docOf({ stages: [stageOf(world.id('new stage'))] });
    const { id } = await maker.make(world.orgId, me, { doc: mine });
    expect((await open(id)).draft).toEqual(mine);

    const theirs = docOf({ stages: [stageOf(world.stage('live', 'one'))] });
    await expect(
      maker.make(world.orgId, me, { doc: theirs })
    ).rejects.toMatchObject({ statusCode: 400 });
    // And nothing of it was written.
    const left = await db
      .select()
      .from(courses)
      .where(
        and(
          eq(courses.organizationId, world.orgId),
          eq(courses.status, 'draft')
        )
      );
    expect(left.filter(({ title }) => title === 'Bone deep')).toHaveLength(1);
  });
});

it('one begun in today’s builder opens with all its course holds', async () => {
  const id = world.portal('neverOut');
  await db
    .update(landingPages)
    .set({ publishedAt: null })
    .where(eq(landingPages.id, world.id('page neverOut')));
  const opened = await open(id);
  expect(opened).toMatchObject({ from: 'oldPage', rev: 0, draft: null });
  expect(opened.oldPage).toMatchObject({
    wasPublic: false,
    stages: [{ id: world.stage('neverOut', 'one') }],
    price: { once: 4005, monthly: 700, yearly: 7000 },
  });
  // From its first save on, that is the document's.
  await save(id, 0);
  expect(await open(id)).toMatchObject({ from: 'maker', oldPage: null });
});

describe('a save', () => {
  it('keeps the whole document, and counts on', async () => {
    const { id } = await make();
    const doc = docOf({ line: 'Begin here ', needs: '' });
    const saved = await save(id, 1, doc, 3);
    expect(saved.rev).toBe(2);
    expect(Math.abs(Date.parse(saved.savedAt) - Date.now())).toBeLessThan(
      60_000
    );
    expect(await open(id)).toMatchObject({ rev: 2, draft: doc });
  });

  it('is refused when somebody has saved since, and says who', async () => {
    const id = world.portal('live');
    await save(id, 0);
    await maker.save(world.orgId, id, world.person('creator'), {
      rev: 1,
      doc: docOf({ line: 'Theirs' }),
      changes: 1,
    });
    await expect(save(id, 1)).rejects.toMatchObject({
      statusCode: 412,
      context: { rev: 2, by: 'creator', at: expect.any(String) },
    });
    // Nor one that thinks there is no draft yet.
    await expect(save(id, 0)).rejects.toMatchObject({ statusCode: 412 });
    // Nor one from a number that was never given.
    await expect(save(id, 7)).rejects.toMatchObject({ statusCode: 412 });
    expect((await open(id)).draft?.line).toBe('Theirs');
  });

  it.each([
    ['the first', 0],
    ['a later', 1],
  ])('of two at the same moment, %s save, the first is kept', async (_, rev) => {
    const id = world.portal('live');
    if (rev === 1) await save(id, 0);
    const late = await meanwhile(
      db,
      halfSaved(id, rev, docOf({ line: 'A' })),
      () => save(id, rev, docOf({ line: 'B' }))
    );
    expect(late).toMatchObject({ statusCode: 412, context: { rev: rev + 1 } });
    expect(await open(id)).toMatchObject({
      rev: rev + 1,
      draft: { line: 'A' },
    });
  });

  it('changes nothing that people have', async () => {
    const id = world.portal('live');
    const slug = world.slug('portal-live');
    const read = async () => [
      await journey.getCoursePage(world.orgId, slug),
      await journey.getJourneyForBuilder(world.orgId, world.id('page live')),
      await db.select().from(courseStages).where(eq(courseStages.courseId, id)),
      await courseOf(id),
      await pageOf(world.id('page live')),
    ];
    const before = await read();
    await save(id, 0, docOf({ title: 'Another name', stages: [] }));
    expect(await read()).toEqual(before);
  });

  it('names one nobody has seen, wherever the studio says its name', async () => {
    const { id } = await make();
    await save(id, 1, docOf({ title: ' Bone deeper ' }));
    expect(await courseOf(id)).toMatchObject({
      title: 'Bone deeper',
      slug: 'bone-deep',
    });
    // An emptied box leaves the last name.
    await save(id, 2, docOf({ title: '  ' }));
    expect(await courseOf(id)).toMatchObject({ title: 'Bone deeper' });
  });

  it('never takes a stage of another portal', async () => {
    await expect(
      save(
        world.portal('live'),
        0,
        docOf({ stages: [stageOf(world.stage('second', 'one'))] })
      )
    ).rejects.toMatchObject({ statusCode: 400 });
    // Its own, one it dropped among them, it does.
    await save(
      world.portal('live'),
      0,
      docOf({ stages: [stageOf(world.stage('live', 'dropped'))] })
    );
  });

  it('doesn’t meet a creator who leaves at that moment', async () => {
    const id = world.portal('live');
    // As their leaving does: the course first, and then its page.
    const saved = await meanwhile(
      db,
      (tx) =>
        tx
          .update(courses)
          .set({ offSaleAt: new Date() })
          .where(eq(courses.id, id)),
      () => save(id, 0),
      (tx) =>
        tx
          .update(landingPages)
          .set({ updatedAt: new Date() })
          .where(eq(landingPages.id, world.id('page live')))
    );
    expect(saved).toMatchObject({ rev: 1 });
  });

  it('stands when the clean-up can’t be told what it let go of', async () => {
    const wait = vi.fn(async () => {
      throw new Error('down');
    });
    const maker = makerOn(db, {
      orphanedFileService: {
        waitOutDraft: wait,
      } as unknown as OrphanedFileService,
    });
    const id = world.portal('live');
    const key = `courses/${id}/cover/9x6-0f0f0f0f`;
    const put = (rev: number, cover: string | null) =>
      maker.save(world.orgId, id, me, {
        rev,
        changes: 1,
        doc: docOf({
          cover: cover ? { key: cover, w: 9, h: 6, drawn: null } : null,
        }),
      });
    await put(0, key);
    expect(wait).not.toHaveBeenCalled();
    await expect(put(1, null)).resolves.toMatchObject({ rev: 2 });
    expect(wait).toHaveBeenCalledTimes(1);
  });
});

describe('throwing it away', () => {
  it('goes back to what is live, and a stale tab can’t bring it back', async () => {
    const id = world.portal('live');
    await save(id, 0);
    const after = await maker.discard(world.orgId, id, me, 1, PICTURES);
    expect(after).toMatchObject({ id, rev: 2, draft: null });
    await expect(save(id, 1)).rejects.toMatchObject({ statusCode: 412 });
    expect((await save(id, 2)).rev).toBe(3);
  });

  it('is refused from a tab that hasn’t seen the last save', async () => {
    const id = world.portal('live');
    await save(id, 0);
    await save(id, 1);
    await expect(
      maker.discard(world.orgId, id, me, 1, PICTURES)
    ).rejects.toMatchObject({ statusCode: 412, context: { rev: 2 } });
  });

  it('is refused for one that was never on sale', async () => {
    const { id } = await make();
    await expect(
      maker.discard(world.orgId, id, me, 1, PICTURES)
    ).rejects.toMatchObject({ statusCode: 409 });
    expect((await open(id)).draft).not.toBeNull();
  });
});

describe('a second page of one course', () => {
  it('opens as a portal of its own, with stages of its own', async () => {
    const copy = await duplicate('live');
    const opened = await open(copy);
    expect(opened).toMatchObject({ id: copy, rev: 0, state: 'draft' });
    const stages = opened.oldPage?.stages ?? [];
    expect(stages).toHaveLength(3);
    // The same ones however often it is opened.
    expect((await open(copy)).oldPage?.stages).toEqual(stages);
    const taken = await db
      .select({ id: courseStages.id })
      .from(courseStages)
      .where(eq(courseStages.courseId, world.portal('live')));
    expect(taken.map(({ id }) => id)).not.toContain(stages[0]?.id);
    // Opening it wrote nothing.
    expect(await courseOf(copy)).toBeUndefined();
  });

  it('becomes one at its first save, and the first is left alone', async () => {
    const copy = await duplicate('live');
    const first = await courseOf(world.portal('live'));
    const { oldPage } = await open(copy);
    await save(copy, 0, docOf({ stages: oldPage?.stages ?? [] }));
    expect(await pageOf(copy)).toMatchObject({ subjectId: copy });
    expect(await courseOf(copy)).toMatchObject({
      organizationId: world.orgId,
      status: 'draft',
    });
    expect(await courseOf(world.portal('live'))).toEqual(first);
    expect((await open(copy)).rev).toBe(1);
    // By its page's id still, as links from before have it.
    expect((await open(world.id('page live'))).id).toBe(world.portal('live'));
  });

  it('goes by the payouts of whoever made it, before its first save as after', async () => {
    const first = world.portal('live');
    const copy = await duplicate('live');
    await db.insert(stripeConnectAccounts).values({
      userId: me,
      stripeAccountId: world.slug('acct'),
      status: 'active',
      chargesEnabled: true,
      payoutsEnabled: true,
    });
    const mine = { payoutsOf: { you: true }, payoutsReady: true };
    const theFirsts = { payoutsOf: { you: false }, payoutsReady: false };
    expect(await open(copy)).toMatchObject(mine);
    expect(await open(first)).toMatchObject(theFirsts);
    await save(copy, 0);
    expect(await open(copy)).toMatchObject(mine);
    // One that is public sells the first one's course.
    const second = await duplicate('live');
    await db.transaction((tx) => putUp(tx, second));
    expect(await open(second)).toMatchObject(theFirsts);
  });

  it('that was public once has nothing to go back to after that', async () => {
    const copy = await duplicate('live');
    await db
      .update(landingPages)
      .set({ publishedAt: new Date() })
      .where(eq(landingPages.id, copy));
    const opened = await open(copy);
    expect(opened).toMatchObject({
      state: 'off',
      oldPage: { wasPublic: true },
    });
    const doc = docOf({ stages: opened.oldPage?.stages ?? [] });
    await save(copy, 0, doc);
    expect((await open(copy)).oldPage?.wasPublic ?? false).toBe(false);
    // Its stages are in the draft alone, so the draft can't be thrown away.
    await expect(
      maker.discard(world.orgId, copy, me, 1, PICTURES)
    ).rejects.toMatchObject({ statusCode: 409 });
    expect((await open(copy)).draft).toEqual(doc);
  });

  it('isn’t split off while it is being published', async () => {
    const copy = await duplicate('live');
    const saved = await meanwhile(
      db,
      (tx) => putUp(tx, copy),
      () => save(copy, 0)
    );
    expect(saved).toMatchObject({ statusCode: 409 });
    expect(await pageOf(copy)).toMatchObject({
      status: 'published',
      subjectId: world.portal('live'),
    });
    expect(await courseOf(copy)).toBeUndefined();
  });

  it('can’t be saved while both are public', async () => {
    const copy = await duplicate('live');
    await db
      .update(landingPages)
      .set({ status: 'published', publishedAt: new Date() })
      .where(eq(landingPages.id, copy));
    await expect(save(copy, 0)).rejects.toMatchObject({ statusCode: 409 });
    const drafts = await db
      .select()
      .from(portalDrafts)
      .where(eq(portalDrafts.organizationId, world.orgId));
    expect(drafts).toEqual([]);
  });
});

describe('today’s builder, beside a draft', () => {
  const first = () => world.id('page neverOut');
  const id = () => world.portal('neverOut');
  /** Two pages of one course that nobody has seen, with nothing to pay for. */
  async function twoPages() {
    await db
      .update(landingPages)
      .set({ publishedAt: null })
      .where(eq(landingPages.id, first()));
    await dropPlansOf(db, [id()]);
    await db
      .delete(courseTierAccess)
      .where(eq(courseTierAccess.courseId, id()));
    await db
      .update(courses)
      .set({ priceCents: null })
      .where(eq(courses.id, id()));
    return duplicate('neverOut');
  }
  const stored = async (pageId: string) => {
    const page = await journey.getJourneyForBuilder(world.orgId, pageId);
    if (!page) throw new Error('no page');
    return page;
  };
  const publish = async (pageId: string) =>
    journey.saveJourneyPage(world.orgId, {
      ...(await stored(pageId)),
      status: 'published',
    });
  const remove = (pageId: string) =>
    journey.deleteJourneyPage(world.orgId, pageId);

  it('can’t hand it to another page of the same portal', async () => {
    const second = await twoPages();
    const doc = docOf({ line: 'Written for the first' });
    await save(id(), 0, doc);
    await expect(publish(second)).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringMatching(/portal maker/),
    });
    await expect(remove(first())).rejects.toMatchObject({ statusCode: 409 });
    expect(await open(id())).toMatchObject({ state: 'draft', draft: doc });
    expect(await pageOf(second)).toMatchObject({ status: 'draft' });
    // With no other page to take it, the first can go.
    await remove(second);
    await remove(first());
  });

  it('is waited for when it puts another page in this one’s place', async () => {
    const second = await twoPages();
    const saved = await meanwhile(
      db,
      (tx) =>
        draftStaysWithItsPage(tx, world.orgId, id(), () => putUp(tx, second)),
      () => save(id(), 0)
    );
    expect(saved).toMatchObject({ statusCode: 409 });
    expect(await open(id())).toMatchObject({ state: 'live', rev: 0 });
  });

  it('waits for a first save, and is refused then', async () => {
    const second = await twoPages();
    const published = await meanwhile(db, halfSaved(id(), 0), () =>
      publish(second)
    );
    expect(published).toMatchObject({
      statusCode: 409,
      message: expect.stringMatching(/portal maker/),
    });
    expect(await pageOf(second)).toMatchObject({ status: 'draft' });
  });

  it('does as ever where there is none', async () => {
    const second = await twoPages();
    await publish(second);
    expect(await pageOf(second)).toMatchObject({ status: 'published' });
    await remove(first());
  });

  it('publishes the page that is being written, and saves the others', async () => {
    const second = await twoPages();
    await save(id(), 0);
    await journey.saveJourneyPage(world.orgId, {
      ...(await stored(second)),
      title: 'Second',
    });
    await publish(first());
    expect(await open(id())).toMatchObject({ state: 'live', rev: 1 });
  });

  it('moves no draft by moving a card', async () => {
    const second = await twoPages();
    await save(id(), 0);
    await db
      .update(landingPages)
      .set({ sortOrder: -1 })
      .where(eq(landingPages.id, second));
    expect((await open(id())).rev).toBe(1);
    expect((await open(second)).id).toBe(second);
  });
});
