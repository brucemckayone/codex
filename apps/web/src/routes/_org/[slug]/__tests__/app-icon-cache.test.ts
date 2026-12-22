/**
 * The org's app icon and manifest cache an answer only when it is one
 * (Codex-4mxee review R5, S9): a definite "no logo" may be kept a day, but a
 * read of the org or its logo that FAILED stands in uncached, and an org that
 * could not be read is a 503, never a 404 for an org that exists.
 */
import { CACHE_PRESETS } from '@codex/constants';
import { describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({
  info: (async () => ({
    name: 'Bones',
    logoUrl: 'x',
  })) as () => Promise<unknown>,
  outcome: { icon: null, failed: false } as {
    icon: null | { bytes: Uint8Array; width: number; height: number };
    failed: boolean;
  },
}));

vi.mock('$app/environment', () => ({ dev: false, browser: false }));
vi.mock('$lib/server/api', () => ({
  createServerApi: () => ({ org: { getPublicInfo: () => seen.info() } }),
}));
vi.mock('$lib/server/org-app-icon', () => ({
  readOrgAppIconOutcome: async () => seen.outcome,
}));
vi.mock('$lib/org-app/app-icon', () => ({
  orgManifest: (_org: unknown, icon: unknown) => ({
    icons: icon ? [icon] : [],
  }),
}));

const { GET: icon } = await import('../app-icon.png/+server');
const { GET: manifest } = await import('../manifest.webmanifest/+server');

type Event = Parameters<typeof icon>[0];

/** The icon route's Cache-Control, whether it redirects or answers. */
async function iconCaching(): Promise<string | undefined> {
  const headers: Record<string, string> = {};
  const event = {
    params: { slug: 'bones' },
    platform: undefined,
    cookies: {},
    fetch,
    setHeaders: (h: Record<string, string>) => Object.assign(headers, h),
  } as unknown as Event;
  try {
    await icon(event);
  } catch {
    // the platform icon's redirect
  }
  return headers['Cache-Control'];
}

const manifestFor = () =>
  manifest({
    params: { slug: 'bones' },
    platform: undefined,
    cookies: {},
    fetch,
  } as unknown as Parameters<typeof manifest>[0]);

describe('the app icon', () => {
  it('keeps a definite "no icon" as static', async () => {
    seen.info = async () => ({ name: 'Bones', logoUrl: null });
    seen.outcome = { icon: null, failed: false };
    expect(await iconCaching()).toBe(CACHE_PRESETS.static);
  });

  it('keeps nothing when the logo read failed', async () => {
    seen.info = async () => ({ name: 'Bones', logoUrl: 'x' });
    seen.outcome = { icon: null, failed: true };
    expect(await iconCaching()).toBe(CACHE_PRESETS.fresh);
  });

  it('keeps nothing when the org read failed', async () => {
    seen.info = async () => {
      throw new Error('503 from the worker');
    };
    expect(await iconCaching()).toBe(CACHE_PRESETS.fresh);
  });
});

describe('the manifest', () => {
  it('is a 503, uncached, when the org could not be read', async () => {
    seen.info = async () => {
      throw new Error('timeout');
    };
    const res = await manifestFor();
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe(CACHE_PRESETS.fresh);
  });

  it('is a 404 for an org that is not there', async () => {
    seen.info = async () => null;
    expect((await manifestFor()).status).toBe(404);
  });

  it('keeps a manifest with no icon only when there is none for certain', async () => {
    seen.info = async () => ({ name: 'Bones', logoUrl: 'x' });
    seen.outcome = { icon: null, failed: false };
    expect((await manifestFor()).headers.get('Cache-Control')).toBe(
      CACHE_PRESETS.static
    );
    seen.outcome = { icon: null, failed: true };
    expect((await manifestFor()).headers.get('Cache-Control')).toBe(
      CACHE_PRESETS.fresh
    );
  });
});
