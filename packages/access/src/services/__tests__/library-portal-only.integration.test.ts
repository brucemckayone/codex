/**
 * A free piece taken into a portal opens only inside one, and keeps its free
 * mark. The library lists it to the people it opens for and to nobody else:
 * for anybody else its card leads to a closed door, and for them it is what
 * they carry on with and have finished.
 *
 * Real DB. Every row hangs off this file's own organisation and people.
 */
import {
  courseStages,
  courses,
  entitlements,
  organizationFollowers,
} from '@codex/database/schema';
import type { ListUserLibraryInput } from '@codex/validation';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { portalWorld } from './helpers/portal-world';

const world = await portalWorld();
const { db, access, orgId, person, portal, practice } = world;

afterAll(() => world.clear());

/** Somebody who follows the space, with this membership. */
async function follower(membership?: 'none' | 'ended') {
  const userId = await person(membership);
  await db
    .insert(organizationFollowers)
    .values({ organizationId: orgId, userId })
    .onConflictDoNothing();
  return userId;
}

/** Whether their library lists it: in this space, and across all of them. */
async function listed(
  userId: string,
  contentId: string,
  accessType: ListUserLibraryInput['accessType'] = 'all'
) {
  const read = (organizationId?: string) =>
    access.listUserLibrary(userId, {
      organizationId,
      page: 1,
      limit: 100,
      filter: 'all',
      sortBy: 'recent',
      contentType: 'all',
      accessType,
      search: '',
    });
  const [here, everywhere] = [await read(orgId), await read()];
  // The count is of the rows there are.
  expect(here.pagination.total).toBe(here.items.length);
  const has = (r: typeof here) =>
    r.items.some((i) => i.content.id === contentId);
  expect(has(everywhere)).toBe(has(here));
  return has(here);
}

describe.each([
  ['free', { isFree: true, courseOnly: true }, 'free'],
  [
    'for followers',
    { isFree: false, isFollowerGated: true, courseOnly: true },
    'followers',
  ],
] as const)('a piece that was %s, and opens only in its portal', (_kind, values, arm) => {
  it('is in the library of the people it opens for, and of nobody else', async () => {
    const { id: courseId, stageId } = await portal();
    const contentId = await practice(stageId, values);
    const outside = await follower('none');
    const ended = await follower('ended');
    const member = await follower();
    const buyer = await follower('none');
    // In a portal, and not in this one.
    const elsewhere = await follower('none');
    await db.insert(entitlements).values(
      [
        { userId: buyer, courseId },
        { userId: elsewhere, courseId: (await portal()).id },
      ].map((grant) => ({
        ...grant,
        organizationId: orgId,
        source: 'course_purchase',
      }))
    );

    for (const who of [outside, ended, elsewhere, member, buyer]) {
      const opens = await access.canView(who, contentId);
      expect(opens).toBe(who === member || who === buyer);
      expect(await listed(who, contentId)).toBe(opens);
      expect(await listed(who, contentId, arm)).toBe(opens);
    }

    // Taken down, and then deleted: it goes on opening for the people inside,
    // so it goes on being in their library.
    for (const change of [{ status: 'draft' }, { deletedAt: new Date() }]) {
      await db.update(courses).set(change).where(eq(courses.id, courseId));
      for (const who of [outside, ended, elsewhere, member, buyer]) {
        const opens = await access.canView(who, contentId);
        expect(opens).toBe(who === member || who === buyer);
        expect(await listed(who, contentId)).toBe(opens);
      }
    }

    // Its stage gone, it opens for none of them.
    await db
      .update(courseStages)
      .set({ deletedAt: new Date() })
      .where(eq(courseStages.id, stageId));
    expect(await listed(buyer, contentId)).toBe(false);
  });

  it('in no portal closes nothing: every follower still has it', async () => {
    const { stageId } = await portal();
    const contentId = await practice(stageId, { ...values, courseOnly: false });
    expect(await listed(await follower('none'), contentId)).toBe(true);
  });
});
