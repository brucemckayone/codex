/**
 * The look on the brand row, through the save itself: the lock, the space's
 * own address, and the Front written in the same save. What the map becomes
 * is `overrides-to-store.test.ts`.
 *
 * Needs a database.
 */
import { schema } from '@codex/database';
import {
  type Database,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import { LOOK_KEY, mayChooseLook, readFront } from '@codex/validation';
import { eq, inArray } from 'drizzle-orm';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { BrandingSettingsService } from '../services/branding-settings-service';

// A look is allowed by address, and the real one may already be in the
// database these run on, so the list is asked for this file's own space.
const LOOKS_HERE = vi.hoisted(() => ({ slug: '' }));
vi.mock('@codex/validation', async (original) => ({
  ...(await original<typeof import('@codex/validation')>()),
  mayChooseLook: (slug: string | null | undefined) => slug === LOOKS_HERE.slug,
}));

const DRAWN = { [LOOK_KEY]: 'drawn' };

describe('BrandingSettingsService: the look', () => {
  let db: Database;
  const ours = crypto.randomUUID();
  const other = crypto.randomUUID();

  beforeAll(async () => {
    db = setupTestDatabase();
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    LOOKS_HERE.slug = `look-org-${tag}`;
    await db.insert(schema.organizations).values([
      { id: ours, name: 'Look Organization', slug: LOOKS_HERE.slug },
      { id: other, name: 'Plain Organization', slug: `plain-org-${tag}` },
    ]);
  });

  afterAll(async () => {
    await db
      .delete(schema.organizations)
      .where(inArray(schema.organizations.id, [ours, other]));
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    for (const id of [ours, other]) {
      await db
        .delete(schema.brandingSettings)
        .where(eq(schema.brandingSettings.organizationId, id));
      await db
        .delete(schema.platformSettings)
        .where(eq(schema.platformSettings.organizationId, id));
    }
  });

  const service = (organizationId = ours) =>
    new BrandingSettingsService({ db, environment: 'test', organizationId });
  const mapNow = async (organizationId = ours) => {
    const { tokenOverrides } = await service(organizationId).get();
    return tokenOverrides ? JSON.parse(tokenOverrides) : null;
  };

  it('the space it stands in for is on the list by its own address', async () => {
    const real =
      await vi.importActual<typeof import('@codex/validation')>(
        '@codex/validation'
      );
    expect(real.mayChooseLook('of-blood-and-bones')).toBe(true);
    expect(real.mayChooseLook('plain-org')).toBe(false);
    expect(mayChooseLook(LOOKS_HERE.slug)).toBe(true);
  });

  it('an older tab keeps the look, and its other changes land', async () => {
    await service().update({
      tokenOverrides: JSON.stringify({ 'card-style': 'soft' }),
      look: 'drawn',
    });
    const saved = await service().update({
      primaryColorHex: '#A80D14',
      tokenOverrides: JSON.stringify({ 'card-style': 'frost' }),
    });
    expect(saved.primaryColorHex).toBe('#A80D14');
    expect(await mapNow()).toEqual({ 'card-style': 'frost', ...DRAWN });
  });

  it('holds when the selling page is saved with it', async () => {
    await service().update({ look: 'drawn' });
    await service().setFrontPoster({ colours: 'abcdef0123456789' });
    const saved = await service().update({
      tokenOverrides: null,
      front: JSON.stringify({ look: 'letter' }),
    });
    expect(await mapNow()).toEqual(DRAWN);
    expect(readFront(saved.front)).toEqual({
      look: 'letter',
      poster: { colours: 'abcdef0123456789' },
    });
  });

  it('a save that sends neither leaves the map alone', async () => {
    await service().update({ look: 'drawn' });
    await service().update({ primaryColorHex: '#A80D14' });
    expect(await mapNow()).toEqual(DRAWN);
  });

  it('refuses a look from a space that may not have one, and writes nothing', async () => {
    for (const look of ['drawn', 'today'] as const) {
      await expect(
        service(other).update({ look, primaryColorHex: '#A80D14' })
      ).rejects.toMatchObject({ statusCode: 403 });
    }
    const now = await service(other).get();
    expect(now.tokenOverrides).toBeNull();
    expect(now.primaryColorHex).not.toBe('#A80D14');
  });

  it('does not take a look out of the map of a space that may not have one', async () => {
    await service(other).update({
      tokenOverrides: JSON.stringify({ 'card-style': 'soft', ...DRAWN }),
    });
    expect(await mapNow(other)).toEqual({ 'card-style': 'soft' });
  });

  it('a stored map it cannot read is kept, repaired or refused, and logged', async () => {
    const broken = '{"broken';
    const breakIt = () =>
      db
        .update(schema.brandingSettings)
        .set({ tokenOverrides: broken })
        .where(eq(schema.brandingSettings.organizationId, ours));
    await service().update({ primaryColorHex: '#111111' });
    await breakIt();

    // A look alone has no map to go in: refused, and nothing is changed.
    await expect(
      service().update({ primaryColorHex: '#A80D14', look: 'drawn' })
    ).rejects.toMatchObject({ statusCode: 422 });
    expect(await service().get()).toMatchObject({
      tokenOverrides: broken,
      primaryColorHex: '#111111',
    });

    // Sent back untouched, as the brand page does: the colour is saved.
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(
      await service().update({
        primaryColorHex: '#A80D14',
        tokenOverrides: broken,
      })
    ).toMatchObject({ primaryColorHex: '#A80D14', tokenOverrides: broken });
    const lines = said.mock.calls.flat().map(String);
    said.mockRestore();
    expect(lines.filter((line) => line.includes(ours))).toHaveLength(1);
    expect(lines.join()).not.toContain('broken');

    // Something new was set: the map is repaired.
    await service().update({
      tokenOverrides: JSON.stringify({ 'card-style': 'frost' }),
    });
    expect(await mapNow()).toEqual({ 'card-style': 'frost' });
  });

  it('compares with what is stored now, not with what a page once read', async () => {
    // One tab read broken text; another has repaired it since. The first
    // tab's save must not put the broken text back.
    await service().update({ look: 'drawn' });
    await expect(
      service().update({ tokenOverrides: '{"broken' })
    ).rejects.toMatchObject({ statusCode: 422 });
    expect(await mapNow()).toEqual(DRAWN);
  });

  it('two saves at once cannot lose the look, on a first save either', async () => {
    for (let round = 0; round < 6; round += 1) {
      await db
        .delete(schema.brandingSettings)
        .where(eq(schema.brandingSettings.organizationId, ours));
      await Promise.all([
        service().update({ look: 'drawn' }),
        service().update({
          tokenOverrides: JSON.stringify({ 'card-style': 'soft' }),
        }),
        service().update({
          tokenOverrides: JSON.stringify({ 'card-style': 'frost' }),
        }),
      ]);
      expect((await mapNow())?.[LOOK_KEY]).toBe('drawn');
    }
  });
});
