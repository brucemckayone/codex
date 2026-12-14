/**
 * An article's reading time on the public list (Codex-4mxee.5), against a
 * real database: `listPublic` reads each article's `readingSeconds` from the
 * body it already holds, before a catalogue read drops the body, so a card
 * says "9 min read" from the one list read. Null for any other kind and for
 * an article with nothing written; a by-slug read carries it too.
 *
 * DB-BACKED. Seeds a fresh org of its own (unique slug), so no other row in
 * the database reaches these org-scoped reads; calls no `cleanupDatabase`.
 */

import { randomUUID } from 'node:crypto';
import { content, organizations } from '@codex/database/schema';
import {
  createUniqueSlug,
  type Database,
  seedTestUsers,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContentService } from '../content-service';

describe('listPublic readingSeconds (Codex-4mxee.5)', () => {
  const token = `t${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  let db: Database;
  let contentService: ContentService;
  let creatorId: string;
  let orgId: string;
  const ids = { doc: '', legacy: '', empty: '', audio: '' };
  const slugs = { doc: '' };

  const words = (count: number) => Array(count).fill('word').join(' ');

  async function seedPiece(values: {
    contentType: 'audio' | 'written';
    contentBody?: string | null;
    contentBodyJson?: Record<string, unknown> | null;
    slug?: string;
  }): Promise<string> {
    const [row] = await db
      .insert(content)
      .values({
        creatorId,
        organizationId: orgId,
        title: `Piece ${token}`,
        slug: values.slug ?? createUniqueSlug('reading-time'),
        contentType: values.contentType,
        contentBody: values.contentBody ?? null,
        contentBodyJson: values.contentBodyJson ?? null,
        status: 'published',
        publishedAt: new Date('2026-12-01T09:00:00.000Z'),
        isFree: true,
      })
      .returning({ id: content.id });
    if (!row) throw new Error('failed to seed piece');
    return row.id;
  }

  beforeAll(async () => {
    db = setupTestDatabase();
    contentService = new ContentService({ db, environment: 'test' });

    const [creator] = await seedTestUsers(db, 1);
    if (!creator) throw new Error('failed to seed creator');
    creatorId = creator;

    const [org] = await db
      .insert(organizations)
      .values({
        name: `Reading time ${token}`,
        slug: createUniqueSlug('readt'),
      })
      .returning({ id: organizations.id });
    if (!org) throw new Error('failed to create org');
    orgId = org.id;

    slugs.doc = createUniqueSlug('reading-doc');
    // 2250 words at 250 a minute: 540 s.
    ids.doc = await seedPiece({
      contentType: 'written',
      slug: slugs.doc,
      contentBodyJson: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: words(1000) }] },
          { type: 'paragraph', content: [{ type: 'text', text: words(1250) }] },
        ],
      },
    });
    // Legacy HTML: 500 words, its tags left out: 120 s.
    ids.legacy = await seedPiece({
      contentType: 'written',
      contentBody: `<p>${words(250)}</p><p>${words(250)}</p>`,
    });
    ids.empty = await seedPiece({ contentType: 'written' });
    ids.audio = await seedPiece({
      contentType: 'audio',
      contentBody: words(900),
    });
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it('a catalogue read carries each article’s reading time, and no body', async () => {
    const result = await contentService.listPublic({
      orgId,
      page: 1,
      limit: 50,
      sort: 'newest',
    });
    const byId = new Map(result.items.map((item) => [item.id, item]));
    expect(byId.get(ids.doc)?.readingSeconds).toBe(540);
    expect(byId.get(ids.legacy)?.readingSeconds).toBe(120);
    expect(byId.get(ids.empty)?.readingSeconds).toBeNull();
    // Only an article reads: a recording's length is its media's.
    expect(byId.get(ids.audio)?.readingSeconds).toBeNull();
    for (const item of result.items) {
      expect(item.contentBody).toBeNull();
      expect(item.contentBodyJson).toBeNull();
    }
  });

  it('a by-slug read carries it too', async () => {
    const result = await contentService.listPublic({
      orgId,
      slug: slugs.doc,
      page: 1,
      limit: 1,
      sort: 'newest',
    });
    expect(result.items[0]?.readingSeconds).toBe(540);
  });
});
