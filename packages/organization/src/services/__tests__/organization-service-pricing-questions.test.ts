/**
 * `getPublicPricingQuestions` (Codex-a66cp): the questions a space wrote for
 * under its plans, for anybody, and nothing else of the settings it is kept in.
 */
import * as schema from '@codex/database/schema';
import {
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OrganizationNotFoundError } from '../../errors';
import { OrganizationService } from '../organization-service';

const one = (id: string, order: number) => ({
  id,
  question: `${id}?`,
  answer: `${id}, said.`,
  order,
});

describe('getPublicPricingQuestions', () => {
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

  /** A space with `stored` as its questions' text; undefined: no settings. */
  async function space(stored?: string | null) {
    const slug = createUniqueSlug('questions');
    const { id } = await service.create({ name: slug, slug }, ownerId);
    if (stored !== undefined) {
      await db
        .insert(schema.platformSettings)
        .values({ organizationId: id })
        .onConflictDoNothing();
      await db
        .insert(schema.brandingSettings)
        .values({
          organizationId: id,
          primaryColorHex: '#123456',
          pricingFaq: stored,
        })
        .onConflictDoUpdate({
          target: schema.brandingSettings.organizationId,
          set: { pricingFaq: stored },
        });
    }
    return { id, slug };
  }

  it('gives them in their order, four fields each', async () => {
    const { slug } = await space(
      JSON.stringify([{ ...one('later', 4), note: 'mine' }, one('first', 1)])
    );
    expect(await service.getPublicPricingQuestions(slug)).toEqual([
      one('first', 1),
      one('later', 4),
    ]);
    expect(await service.getPublicPricingQuestions(slug.toUpperCase())).toEqual(
      [one('first', 1), one('later', 4)]
    );
  });

  it("never gives one space another's", async () => {
    const { slug } = await space(JSON.stringify([one('a', 0)]));
    const other = await space(JSON.stringify([one('b', 0)]));
    expect(await service.getPublicPricingQuestions(slug)).toEqual([
      one('a', 0),
    ]);
    expect(await service.getPublicPricingQuestions(other.slug)).toEqual([
      one('b', 0),
    ]);
  });

  it.each([
    ['has no settings', undefined],
    ['wrote none', null],
    ['took them all away', '[]'],
  ])('gives none for a space that %s', async (_, stored) => {
    const { slug } = await space(stored);
    expect(await service.getPublicPricingQuestions(slug)).toEqual([]);
  });

  it.each([
    ['is not JSON', 'Can I leave?'],
    ['is no list', '{"question":"Can I leave?"}'],
    ['holds something that is no question', '[{"id":"a","order":0}]'],
  ])('throws, and never says "none", when what is stored %s', async (_, stored) => {
    const { slug } = await space(stored);
    await expect(service.getPublicPricingQuestions(slug)).rejects.toMatchObject(
      { statusCode: 500 }
    );
  });

  it('gives nothing of a space that is deleted, or was never there', async () => {
    const { id, slug } = await space(JSON.stringify([one('a', 0)]));
    await service.delete(id);
    await expect(
      service.getPublicPricingQuestions(slug)
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);
    await expect(
      service.getPublicPricingQuestions('nobody-is-here')
    ).rejects.toBeInstanceOf(OrganizationNotFoundError);
  });
});
