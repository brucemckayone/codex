/**
 * What a practice says of itself inside a portal: its description, and the
 * live topics of its own space it is in.
 *
 * Real DB. Every row hangs off this file's own organisation and people.
 */
import { categories, content, contentCategories } from '@codex/database/schema';
import { createUniqueSlug, takeFirst } from '@codex/test-utils';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { portalWorld } from './helpers/portal-world';

const world = await portalWorld();
const { db, journey, orgId, creator, person, portal, practice } = world;

afterAll(() => world.clear());

async function topic(name: string, sortOrder: number, deletedAt?: Date) {
  return takeFirst(
    await db
      .insert(categories)
      .values({
        organizationId: orgId,
        creatorId: creator,
        name,
        slug: createUniqueSlug(name.toLowerCase()),
        sortOrder,
        deletedAt,
      })
      .returning()
  );
}

it.each([
  'video',
  'written',
] as const)('a %s: its description, and its live topics in their order', async (contentType) => {
  const { id: courseId, stageId } = await portal();
  const contentId = await practice(stageId, {
    contentType,
    description: 'What it is for.',
  });
  const [second, first, gone] = [
    await topic('Rest', 2),
    await topic('Breath', 1),
    await topic('Gone', 0, new Date()),
  ];
  await db
    .insert(contentCategories)
    .values(
      [second, first, gone].map((t) => ({ contentId, categoryId: t.id }))
    );
  const { slug } = takeFirst(
    await db
      .select({ slug: content.slug })
      .from(content)
      .where(eq(content.id, contentId))
  );

  const there = await journey.getInCoursePractice(
    await person(),
    courseId,
    slug
  );
  expect(there).toMatchObject({
    description: 'What it is for.',
    topics: [
      { name: 'Breath', slug: first.slug },
      { name: 'Rest', slug: second.slug },
    ],
  });
  // Only a reading has a body: a film's row has the columns too.
  expect(there?.body === null).toBe(contentType === 'video');
});

it('says nothing where it has neither', async () => {
  const { id: courseId, stageId } = await portal();
  const contentId = await practice(stageId, { description: null });
  const { slug } = takeFirst(
    await db
      .select({ slug: content.slug })
      .from(content)
      .where(eq(content.id, contentId))
  );
  expect(
    await journey.getInCoursePractice(await person(), courseId, slug)
  ).toMatchObject({ description: null, topics: [] });
});
