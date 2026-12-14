/**
 * Saved, with the account (Codex-4mxee.3.2): the service's queries, by what
 * it hands the driver. The rule for what may be saved and what the list
 * returns (published, not deleted, in no deleted org) is asserted on the
 * rendered SQL; what a real database does with it is
 * `content-access-service-saved.test.ts` (DB-backed).
 */

import { savedItems } from '@codex/database/schema';
import type { PurchaseService } from '@codex/purchase';
import { NotFoundError, type ServiceConfig } from '@codex/service-errors';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import { ContentAccessService } from '../ContentAccessService';

const USER_ID = 'user_abc';
const CONTENT_ID = '0b9c5a7e-2f4d-4c1e-9a3b-5d6e7f8a9b01';
const ORG_ID = '6f1c1d52-6d0e-4c43-9a52-6a3f8c2f7b11';

interface Chain {
  /** Every `.where(cond)` the chain saw. */
  wheres: SQL[];
  calls: Record<string, unknown[][]>;
}

/**
 * A chainable, awaitable stand-in for one drizzle query: every builder method
 * returns the chain, and awaiting it yields `rows`.
 */
function chain(rows: unknown[]): Chain & Record<string, unknown> {
  const state: Chain = { wheres: [], calls: {} };
  const builder: Record<string, unknown> = { ...state };
  for (const name of [
    'from',
    'leftJoin',
    'innerJoin',
    'where',
    'orderBy',
    'limit',
    'offset',
    'values',
    'onConflictDoUpdate',
    'set',
    'returning',
  ]) {
    builder[name] = (...args: unknown[]) => {
      state.calls[name] = [...(state.calls[name] ?? []), args];
      if (name === 'where') state.wheres.push(args[0] as SQL);
      return builder;
    };
  }
  // biome-ignore lint/suspicious/noThenProperty: intentional thenable — mimics Drizzle's awaitable query builder.
  builder.then = (resolve: (value: unknown[]) => unknown) => resolve(rows);
  builder.wheres = state.wheres;
  builder.calls = state.calls;
  return builder as Chain & Record<string, unknown>;
}

function buildService(db: Record<string, unknown>) {
  return new ContentAccessService({
    db: db as unknown as ServiceConfig['db'],
    environment: 'test',
    r2: { generateSignedUrl: vi.fn(), getObjectText: vi.fn() },
    purchaseService: { verifyPurchase: vi.fn() } as unknown as PurchaseService,
    r2PublicUrlBase: 'https://cdn.test',
  });
}

const render = (cond: SQL | undefined) =>
  new PgDialect().sqlToQuery(cond as SQL);

/** The visibility rule, rendered: published, not deleted, org live. */
const VISIBLE =
  '"content"."status" = $2 and "content"."deleted_at" is null and "organizations"."deleted_at" is null';

describe('ContentAccessService.saveItem', () => {
  it('saves only a piece whose page loads for anyone, and reports a change', async () => {
    const lookup = chain([{ id: CONTENT_ID }]);
    const upsert = chain([{ id: 'saved_1' }]);
    const service = buildService({
      select: vi.fn(() => lookup),
      insert: vi.fn(() => upsert),
    });

    await expect(service.saveItem(USER_ID, CONTENT_ID)).resolves.toBe(true);

    const visible = render(lookup.wheres[0]);
    expect(visible.sql).toBe(`("content"."id" = $1 and ${VISIBLE})`);
    expect(visible.params).toEqual([CONTENT_ID, 'published']);
    // The person's own row, one per piece.
    expect(upsert.calls.values?.[0]?.[0]).toEqual({
      userId: USER_ID,
      contentId: CONTENT_ID,
      savedAt: expect.any(Date),
    });
  });

  it('brings back a removed save, and leaves a live one alone', async () => {
    const upsert = chain([]);
    const service = buildService({
      select: vi.fn(() => chain([{ id: CONTENT_ID }])),
      insert: vi.fn(() => upsert),
    });

    // A live save is left as it was: nothing returned, nothing changed.
    await expect(service.saveItem(USER_ID, CONTENT_ID)).resolves.toBe(false);

    const conflict = upsert.calls.onConflictDoUpdate?.[0]?.[0] as {
      target: unknown;
      set: Record<string, unknown>;
      setWhere: SQL;
    };
    expect(conflict.target).toEqual([savedItems.userId, savedItems.contentId]);
    expect(conflict.set).toEqual({
      deletedAt: null,
      savedAt: expect.any(Date),
    });
    expect(render(conflict.setWhere).sql).toBe(
      '"saved_items"."deleted_at" is not null'
    );
  });

  it('is the same 404 for a piece the person may not see, and writes nothing', async () => {
    const insert = vi.fn();
    const service = buildService({
      select: vi.fn(() => chain([])),
      insert,
    });

    await expect(service.saveItem(USER_ID, CONTENT_ID)).rejects.toBeInstanceOf(
      NotFoundError
    );
    expect(insert).not.toHaveBeenCalled();
  });
});

describe('ContentAccessService.unsaveItem', () => {
  it("soft-deletes the person's own live save", async () => {
    const update = chain([{ id: 'saved_1' }]);
    const service = buildService({ update: vi.fn(() => update) });

    await expect(service.unsaveItem(USER_ID, CONTENT_ID)).resolves.toBe(true);

    expect(update.calls.set?.[0]?.[0]).toEqual({ deletedAt: expect.any(Date) });
    const scope = render(update.wheres[0]);
    expect(scope.sql).toBe(
      '("saved_items"."user_id" = $1 and "saved_items"."content_id" = $2 and "saved_items"."deleted_at" is null)'
    );
    expect(scope.params).toEqual([USER_ID, CONTENT_ID]);
  });

  it('changes nothing when the piece was not saved', async () => {
    const service = buildService({ update: vi.fn(() => chain([])) });

    await expect(service.unsaveItem(USER_ID, CONTENT_ID)).resolves.toBe(false);
  });
});

describe('ContentAccessService.listSavedItems', () => {
  const row = {
    savedAt: new Date('2026-12-11T09:00:00.000Z'),
    contentId: CONTENT_ID,
    slug: 'breathwork',
    title: 'Breathwork',
    description: null,
    contentType: 'video',
    contentThumbnailUrl: null,
    mediaThumbnailKey: 'creator/thumbs/media_1/md.webp',
    mediaDurationSeconds: 300,
    orgId: ORG_ID,
    orgSlug: 'studio-alpha',
    publishedAt: new Date('2026-11-02T08:00:00.000Z'),
    contentBody: null,
    contentBodyJson: null,
  };

  function listService(total: number, rows: unknown[]) {
    const count = chain([{ total }]);
    const data = chain(rows);
    const select = vi.fn().mockReturnValueOnce(count).mockReturnValueOnce(data);
    return { service: buildService({ select }), count, data };
  }

  it("lists only the person's live saves of pieces they may still see, newest first", async () => {
    const { service, count, data } = listService(1, [row]);

    const page = await service.listSavedItems(USER_ID, { page: 1, limit: 20 });

    // The list and its count read the same rule, so the count is honest.
    const where = render(data.wheres[0]);
    expect(render(count.wheres[0])).toEqual(where);
    expect(where.sql).toBe(
      `("saved_items"."user_id" = $1 and "saved_items"."deleted_at" is null and ${VISIBLE})`
    );
    expect(where.params).toEqual([USER_ID, 'published']);
    expect(data.calls.limit?.[0]).toEqual([20]);
    expect(data.calls.offset?.[0]).toEqual([0]);

    expect(page).toEqual({
      items: [
        {
          savedAt: '2026-12-11T09:00:00.000Z',
          content: {
            id: CONTENT_ID,
            slug: 'breathwork',
            title: 'Breathwork',
            description: '',
            // A key is never sent: the CDN URL is built from it.
            thumbnailUrl: 'https://cdn.test/creator/thumbs/media_1/md.webp',
            contentType: 'video',
            durationSeconds: 300,
            organizationId: ORG_ID,
            organizationSlug: 'studio-alpha',
            // For Your library's Newest order (Codex-4mxee.7.2).
            publishedAt: '2026-11-02T08:00:00.000Z',
            readingSeconds: null,
          },
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
  });

  it("keeps one org's pieces on that org's site", async () => {
    const { service, data } = listService(0, []);

    await service.listSavedItems(USER_ID, {
      page: 2,
      limit: 10,
      organizationId: ORG_ID,
    });

    const where = render(data.wheres[0]);
    expect(where.sql).toBe(
      `("saved_items"."user_id" = $1 and "saved_items"."deleted_at" is null and ${VISIBLE} and "content"."organization_id" = $3)`
    );
    expect(where.params).toEqual([USER_ID, 'published', ORG_ID]);
    expect(data.calls.offset?.[0]).toEqual([10]);
  });

  it("an article carries its reading time, by the public list's own rule", async () => {
    const words = Array(500).fill('word').join(' ');
    const { service } = listService(1, [
      {
        ...row,
        contentType: 'written',
        contentBody: words,
        mediaDurationSeconds: null,
      },
    ]);

    const page = await service.listSavedItems(USER_ID, { page: 1, limit: 20 });

    // 500 words at 250 a minute (READING_WORDS_PER_MINUTE).
    expect(page.items[0]?.content.readingSeconds).toBe(120);
  });
});
