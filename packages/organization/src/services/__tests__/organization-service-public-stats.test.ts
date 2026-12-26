/**
 * `getPublicStats` and what is only inside a portal (Codex-i1o4a; owner,
 * 2026-12-26: leave it out). The public catalogue does not list such a piece,
 * so none of the four figures may know of it: not the counts, the hours, the
 * views nor the topics.
 */
import * as schema from '@codex/database/schema';
import {
  createTestContentInput,
  createTestMediaItemInput,
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OrganizationService } from '../organization-service';

describe('getPublicStats, and what is only inside a portal', () => {
  let db: Database;
  let service: OrganizationService;
  let ownerId: string;

  beforeAll(async () => {
    db = setupTestDatabase();
    service = new OrganizationService({ db, environment: 'test' });
    [ownerId] = (await seedTestUsers(db, 1)) as [string];
  });
  afterAll(async () => {
    await teardownTestDatabase();
  });

  async function space() {
    const slug = createUniqueSlug('counts');
    const { id } = await service.create({ name: slug, slug }, ownerId);
    /** A published piece with a film or a recording of so many seconds. */
    const piece = async (
      kind: 'video' | 'audio',
      durationSeconds: number,
      viewCount: number,
      category: string,
      courseOnly: boolean
    ) => {
      const [media] = await db
        .insert(schema.mediaItems)
        .values(
          createTestMediaItemInput(ownerId, {
            mediaType: kind,
            status: 'ready',
            durationSeconds,
          })
        )
        .returning({ id: schema.mediaItems.id });
      const [row] = await db
        .insert(schema.content)
        .values(
          createTestContentInput(ownerId, {
            organizationId: id,
            mediaItemId: media?.id,
            contentType: kind,
            status: 'published',
            publishedAt: new Date(),
            viewCount,
            category,
            courseOnly,
          })
        )
        .returning({ id: schema.content.id });
      if (!row) throw new Error('no piece was made');
      return row.id;
    };
    return { slug, piece };
  }

  it('is in none of the figures, until it opens on its own as well', async () => {
    const { slug, piece } = await space();
    await piece('video', 60, 5, 'Breath', false);
    const inside = await piece('audio', 600, 7, 'Rest', true);

    expect(await service.getPublicStats(slug)).toMatchObject({
      content: { total: 1, video: 1, audio: 0, written: 0 },
      totalDurationSeconds: 60,
      totalViews: 5,
      categories: [{ name: 'Breath', count: 1 }],
    });

    await db
      .update(schema.content)
      .set({ courseOnly: false })
      .where(eq(schema.content.id, inside));
    const opened = await service.getPublicStats(slug);
    expect(opened).toMatchObject({
      content: { total: 2, video: 1, audio: 1, written: 0 },
      totalDurationSeconds: 660,
      totalViews: 12,
    });
    expect(opened.categories.map(({ name }) => name).sort()).toEqual([
      'Breath',
      'Rest',
    ]);
  });

  it('a space with nothing outside its portals counts nothing, and still its people', async () => {
    const { slug, piece } = await space();
    await piece('video', 60, 5, 'Breath', true);

    expect(await service.getPublicStats(slug)).toEqual({
      content: { total: 0, video: 0, audio: 0, written: 0 },
      totalDurationSeconds: 0,
      creators: 1,
      totalViews: 0,
      categories: [],
    });
  });
});
