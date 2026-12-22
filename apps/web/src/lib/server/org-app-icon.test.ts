/**
 * Reading an org's logo as its app icon (Codex-4mxee.10.5): only from the
 * platform's own CDN (the public bucket's binding), or the dev CDN on
 * localhost in dev; never any other address. A logo that cannot be an icon,
 * or a read that fails, is no icon (the platform's stands in).
 */
import { describe, expect, it, vi } from 'vitest';
import { readOrgAppIcon, readOrgAppIconOutcome } from './org-app-icon';

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const served = vi.hoisted(() => ({
  response: null as Response | null,
  asked: [] as string[],
}));
vi.mock('./cdn-proxy', () => ({
  isPublicCdnHost: (host: string) => host.startsWith('cdn-assets.'),
  tryServeCdnAsset: async ({ url }: { url: URL }) => {
    served.asked.push(url.href);
    return served.response;
  },
}));

function png(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(64);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}
const ok = (bytes: Uint8Array<ArrayBuffer>) =>
  new Response(bytes, { status: 200 });

describe('readOrgAppIcon', () => {
  it('has no icon without a logo', async () => {
    const fetch = vi.fn();
    expect(
      await readOrgAppIcon(null, { platform: undefined, fetch, local: true })
    ).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reads a square PNG on the dev CDN, in dev', async () => {
    const fetch = vi.fn(async () => ok(png(512, 512)));
    const icon = await readOrgAppIcon('http://localhost:4100/org/logo.png', {
      platform: undefined,
      fetch,
      local: true,
    });
    expect(icon).toMatchObject({ width: 512, height: 512 });
    expect(icon?.bytes.byteLength).toBe(64);
  });

  it('never fetches localhost outside dev', async () => {
    const fetch = vi.fn(async () => ok(png(512, 512)));
    const icon = await readOrgAppIcon('http://localhost:4100/org/logo.png', {
      platform: undefined,
      fetch,
      local: false,
    });
    expect(icon).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('never fetches an address that is not the platform’s CDN', async () => {
    const fetch = vi.fn(async () => ok(png(512, 512)));
    const icon = await readOrgAppIcon('https://evil.example/logo.png', {
      platform: undefined,
      fetch,
      local: true,
    });
    expect(icon).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reads the platform CDN through its bucket, not the network', async () => {
    served.response = ok(png(1024, 1024));
    const fetch = vi.fn();
    const icon = await readOrgAppIcon(
      'https://cdn-assets.revelations.studio/logos/o/logo.png',
      {
        platform: undefined,
        fetch,
        local: false,
      }
    );
    expect(icon).toMatchObject({ width: 1024, height: 1024 });
    expect(served.asked).toContain(
      'https://cdn-assets.revelations.studio/logos/o/logo.png'
    );
    expect(fetch).not.toHaveBeenCalled();
    served.response = null;
  });

  it('has no icon for a logo that cannot be one: a wordmark, or not a PNG', async () => {
    const wordmark = vi.fn(async () => ok(png(800, 200)));
    expect(
      await readOrgAppIcon('http://localhost:4100/o/logo.png', {
        platform: undefined,
        fetch: wordmark,
        local: true,
      })
    ).toBeNull();
    const webp = vi.fn(async () =>
      ok(new TextEncoder().encode('RIFF....WEBPVP8 ................'))
    );
    expect(
      await readOrgAppIcon('http://localhost:4100/o/md.webp', {
        platform: undefined,
        fetch: webp,
        local: true,
      })
    ).toBeNull();
  });

  it('has no icon when the read fails, and never throws', async () => {
    const down = vi.fn(async () => {
      throw new Error('down');
    });
    expect(
      await readOrgAppIcon('http://localhost:4100/o/logo.png', {
        platform: undefined,
        fetch: down,
        local: true,
      })
    ).toBeNull();
    const missing = vi.fn(async () => new Response('no', { status: 404 }));
    expect(
      await readOrgAppIcon('http://localhost:4100/o/logo.png', {
        platform: undefined,
        fetch: missing,
        local: true,
      })
    ).toBeNull();
  });
});

describe('readOrgAppIconOutcome', () => {
  const at = (fetch: typeof globalThis.fetch) =>
    readOrgAppIconOutcome('http://localhost:4100/o/logo.png', {
      platform: undefined,
      fetch,
      local: true,
    });

  it('tells a failed read apart from a logo that cannot be an icon', async () => {
    const down = vi.fn(async () => {
      throw new Error('down');
    });
    expect(await at(down)).toEqual({ icon: null, failed: true });
    const missing = vi.fn(async () => new Response('no', { status: 503 }));
    expect(await at(missing)).toEqual({ icon: null, failed: true });
    const wordmark = vi.fn(async () => ok(png(600, 120)));
    expect(await at(wordmark)).toEqual({ icon: null, failed: false });
  });

  it('is none, for certain, without a logo', async () => {
    expect(
      await readOrgAppIconOutcome(null, {
        platform: undefined,
        fetch: vi.fn(),
        local: true,
      })
    ).toEqual({ icon: null, failed: false });
  });
});
