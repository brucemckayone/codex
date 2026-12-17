/**
 * The Front's settings on the brand row (Codex-4mxee.12.3, D2 decision 1).
 *
 * Two writers share `branding_settings.front`: the org's save writes its own
 * part, and the uploads alone write `picture` and `poster`. These pin that the
 * save keeps the uploads, that clearing the org's part keeps them too, that a
 * picture write hands back the one it replaced, and that every reader gets
 * the value through `readFront`.
 *
 * DB-BACKED: written, not run in the lane (the local database is shared).
 */

import { schema } from '@codex/database';
import {
  type Database,
  setupTestDatabase,
  takeFirst,
  teardownTestDatabase,
} from '@codex/test-utils';
import { readFront } from '@codex/validation';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BrandingSettingsService } from '../services/branding-settings-service';

describe('BrandingSettingsService: the Front', () => {
  let db: Database;
  let organizationId: string;

  const pictureKey = (n: number) =>
    `front/${organizationId}/pictures/0000000${n}-0000-4000-8000-000000000000`;

  beforeAll(async () => {
    db = setupTestDatabase();
    const org = takeFirst(
      await db
        .insert(schema.organizations)
        .values({
          id: crypto.randomUUID(),
          name: 'Front Organization',
          slug: `front-org-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        })
        .returning()
    );
    organizationId = org.id;
  });

  afterAll(async () => {
    await db
      .delete(schema.organizations)
      .where(eq(schema.organizations.id, organizationId));
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await db
      .delete(schema.brandingSettings)
      .where(eq(schema.brandingSettings.organizationId, organizationId));
    await db
      .delete(schema.platformSettings)
      .where(eq(schema.platformSettings.organizationId, organizationId));
  });

  const service = () =>
    new BrandingSettingsService({ db, environment: 'test', organizationId });

  it('stores the org part and reads it back', async () => {
    const saved = await service().update({
      front: JSON.stringify({ look: 'letter', say: "Don't wait" }),
    });
    expect(readFront(saved.front)).toEqual({
      look: 'letter',
      say: "Don't wait",
    });
    expect(readFront((await service().get()).front).look).toBe('letter');
  });

  it('a save keeps the picture and the poster the uploads wrote', async () => {
    const picture = { key: pictureKey(1), w: 1400, h: 1050 };
    await service().setFrontPicture(picture);
    await service().setFrontPoster({ colours: 'abcdef0123456789' });

    const saved = await service().update({
      front: JSON.stringify({ look: 'stage' }),
    });

    expect(readFront(saved.front)).toEqual({
      look: 'stage',
      picture,
      poster: { colours: 'abcdef0123456789' },
    });
  });

  it('clearing the org part keeps the uploads; nothing at all stores null', async () => {
    await service().update({ front: JSON.stringify({ look: 'stage' }) });
    expect((await service().update({ front: null })).front).toBeNull();

    await service().setFrontPicture({ key: pictureKey(1), w: 1, h: 1 });
    const cleared = await service().update({ front: null });
    expect(readFront(cleared.front)).toEqual({
      picture: { key: pictureKey(1), w: 1, h: 1 },
    });
  });

  it('refuses a save that names a picture, and changes nothing', async () => {
    await service().setFrontPicture({ key: pictureKey(1), w: 1, h: 1 });
    await expect(
      service().update({
        front: JSON.stringify({
          picture: { key: pictureKey(2), w: 1, h: 1 },
        }),
      })
    ).rejects.toThrow(/front must be valid JSON/);
    expect(readFront((await service().get()).front).picture?.key).toBe(
      pictureKey(1)
    );
  });

  it('a picture write hands back the one it replaced, once', async () => {
    const first = await service().setFrontPicture({
      key: pictureKey(1),
      w: 1,
      h: 1,
    });
    expect(first.replaced).toBeUndefined();

    const second = await service().setFrontPicture({
      key: pictureKey(2),
      w: 2,
      h: 2,
    });
    expect(second.replaced?.key).toBe(pictureKey(1));

    const cleared = await service().clearFrontPicture();
    expect(cleared.replaced?.key).toBe(pictureKey(2));
    expect(readFront(cleared.branding.front).picture).toBeUndefined();
  });

  it('a brand save without `front` leaves it as it is', async () => {
    await service().update({ front: JSON.stringify({ look: 'letter' }) });
    const saved = await service().update({ primaryColorHex: '#E11D48' });
    expect(readFront(saved.front).look).toBe('letter');
  });
});
