/**
 * The practices of a space's published portals, by name: the portals the
 * discovery list shows and the names their sales pages show, no others.
 *
 * Real DB. Every row hangs off this file's own organisation and people.
 */
import {
  content,
  courseStages,
  courses,
  landingPages,
} from '@codex/database/schema';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { portalWorld } from './helpers/portal-world';

const world = await portalWorld();
const { db, journey, newOrg, portal, page, stage, practice, hold } = world;
let { orgId } = world;

afterAll(() => world.clear());

/** A portal out in the open, with this many practices in two stages. */
async function out() {
  const { id, stageId } = await portal({ organizationId: orgId });
  await page(id);
  await db
    .update(landingPages)
    .set({ organizationId: orgId })
    .where(eq(landingPages.subjectId, id));
  const second = await stage(id, 7);
  const add = (stageOf: string, title: string, values = {}) =>
    practice(stageOf, { organizationId: orgId, title, ...values });
  // The second stage's first: the order is the path's, not the rows'.
  await add(second, 'The last');
  const first = await add(stageId, 'The first');
  return { id, stageId, second, first, add };
}
/** The names by portal, as the list has them. */
async function names() {
  const rows = await journey.listPortalPracticeNames(orgId);
  const pages = await journey.listPublishedJourneys(orgId, { limit: 50 });
  return rows.map((row) => ({
    courseId: pages.find((p) => p.pageId === row.pageId)?.courseId,
    practices: row.practices,
  }));
}

describe('the practices of the published portals', () => {
  beforeEach(async () => {
    orgId = await newOrg();
  });

  it('are the ones the sales page names, in the order of the path', async () => {
    const p = await out();
    // In two stages it is one practice.
    await hold(p.second, p.first);
    await p.add(p.stageId, 'Not out yet', { status: 'draft' });
    const gone = await p.add(p.stageId, 'Deleted');
    await db
      .update(content)
      .set({ deletedAt: new Date() })
      .where(eq(content.id, gone));
    const dropped = await stage(p.id, 9);
    await p.add(dropped, 'In a dropped stage');
    await db
      .update(courseStages)
      .set({ deletedAt: new Date() })
      .where(eq(courseStages.id, dropped));

    expect(await names()).toEqual([
      { courseId: p.id, practices: ['The first', 'The last'] },
    ]);
    const [card] = await journey.listPublishedJourneys(orgId);
    const sales = await journey.getCoursePage(orgId, card?.slug ?? '');
    const said = sales?.stages.flatMap((s) => s.practices.map((x) => x.title));
    expect(new Set(said)).toEqual(new Set(['The first', 'The last']));
  });

  it.each([
    ['one whose page is taken down', 'page', { status: 'draft' }],
    ['one whose page is deleted', 'page', { deletedAt: new Date() }],
    ['one that is taken down', 'course', { status: 'draft' }],
    ['one that is deleted', 'course', { deletedAt: new Date() }],
  ] as const)('says nothing of %s', async (_what, which, values) => {
    const shown = await out();
    const hidden = await out();
    if (which === 'page') {
      await db
        .update(landingPages)
        .set(values)
        .where(eq(landingPages.subjectId, hidden.id));
    } else {
      await db.update(courses).set(values).where(eq(courses.id, hidden.id));
    }
    expect((await names()).map((row) => row.courseId)).toEqual([shown.id]);
  });

  it('says nothing of another space’s', async () => {
    await out();
    orgId = await newOrg();
    expect(await names()).toEqual([]);
  });
});
