/**
 * The Front's picture and the world's poster (Codex-4mxee.12.3, D2 figures 4
 * and 6).
 *
 * The picture: the four WebP widths every still has, plus one JPEG at 1200
 * for link previews, under a fresh key per upload, each cached forever.
 * Raster only: an SVG is refused before anything is stored (R15).
 *
 * The poster: three files drawn in the studio, each exactly its size, under
 * one key per set of colours.
 *
 * The processor is replaced (its arithmetic is processor.test.ts's), so what
 * is under test is the keys, the headers, the refusals and the clean-up.
 */
import type { R2Service } from '@codex/cloudflare-clients';
import type { Database } from '@codex/database';
import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as processor from '../processor';
import { ImageProcessingService } from '../service';

vi.mock('../processor', () => ({
  processStillVariants: vi.fn(),
  processShareJpeg: vi.fn(),
  processExactPicture: vi.fn(),
}));

const ORG = '6e555555-5555-4555-8555-555555555555';
const CDN = 'https://cdn.test';
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0,
]);
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0,
]);

const file = (bytes: Uint8Array, type: string, name = 'x') =>
  new File([bytes], name, { type });

let r2: { put: Mock; delete: Mock };
let service: ImageProcessingService;

beforeEach(() => {
  vi.clearAllMocks();
  r2 = {
    put: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  service = new ImageProcessingService({
    db: {} as unknown as Database,
    environment: 'test',
    r2Service: r2 as unknown as R2Service,
    r2PublicUrlBase: CDN,
  });
  vi.mocked(processor.processStillVariants).mockReturnValue({
    variants: {
      sm: new Uint8Array([1]),
      md: new Uint8Array([2]),
      lg: new Uint8Array([3]),
      xl: new Uint8Array([4]),
    },
    width: 1400,
    height: 1050,
  });
  vi.mocked(processor.processShareJpeg).mockReturnValue(new Uint8Array([5]));
  vi.mocked(processor.processExactPicture).mockReturnValue(new Uint8Array([6]));
});

const puts = () =>
  r2.put.mock.calls.map(([key, , , meta]) => ({
    key: key as string,
    contentType: (meta as { contentType: string }).contentType,
    cacheControl: (meta as { cacheControl: string }).cacheControl,
  }));

describe('processFrontPicture', () => {
  it('stores four WebP widths and a share JPEG under a fresh key', async () => {
    const out = await service.processFrontPicture(ORG, file(PNG, 'image/png'));
    expect(out.key).toMatch(
      new RegExp(`^front/${ORG}/pictures/[0-9a-f-]{36}$`)
    );
    expect({ w: out.w, h: out.h }).toEqual({ w: 1400, h: 1050 });
    expect(out.url).toBe(`${CDN}/${out.key}/md.webp`);
    const written = puts();
    expect(written.map((p) => p.key).sort()).toEqual(
      ['lg.webp', 'md.webp', 'share.jpg', 'sm.webp', 'xl.webp'].map(
        (f) => `${out.key}/${f}`
      )
    );
    expect(written.find((p) => p.key.endsWith('share.jpg'))?.contentType).toBe(
      'image/jpeg'
    );
    for (const p of written) expect(p.cacheControl).toContain('immutable');
  });

  it('never reuses a key: two uploads share no folder', async () => {
    const a = await service.processFrontPicture(ORG, file(PNG, 'image/png'));
    const b = await service.processFrontPicture(ORG, file(PNG, 'image/png'));
    expect(a.key).not.toBe(b.key);
  });

  it('refuses an SVG, and stores nothing', async () => {
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    );
    await expect(
      service.processFrontPicture(ORG, file(svg, 'image/svg+xml'))
    ).rejects.toThrow(/Unsupported MIME type/);
    expect(r2.put).not.toHaveBeenCalled();
  });

  it('refuses SVG markup labelled as a PNG, and stores nothing', async () => {
    const svg = new TextEncoder().encode('<svg onload="alert(1)"></svg>');
    await expect(
      service.processFrontPicture(ORG, file(svg, 'image/png'))
    ).rejects.toThrow(/signature/);
    expect(r2.put).not.toHaveBeenCalled();
  });

  it('removes what landed when a put fails part way', async () => {
    r2.put.mockImplementation(async (key: string) => {
      if (key.endsWith('share.jpg')) throw new Error('R2 down');
    });
    await expect(
      service.processFrontPicture(ORG, file(PNG, 'image/png'))
    ).rejects.toThrow();
    const deleted = r2.delete.mock.calls.map(([k]) => k as string);
    expect(deleted).toHaveLength(5);
    expect(deleted.some((k) => k.endsWith('share.jpg'))).toBe(true);
  });
});

describe('deleteFrontPicture', () => {
  it('deletes all five files and never throws', async () => {
    r2.delete.mockRejectedValueOnce(new Error('R2 down'));
    await expect(
      service.deleteFrontPicture(`front/${ORG}/pictures/x`)
    ).resolves.toBeUndefined();
    expect(r2.delete).toHaveBeenCalledTimes(5);
  });
});

describe('processFrontPoster', () => {
  const files = () => ({
    wide: file(WEBP, 'image/webp'),
    tall: file(WEBP, 'image/webp'),
    share: file(WEBP, 'image/webp'),
  });

  it('stores each shape at its size under the colours it was drawn in', async () => {
    const out = await service.processFrontPoster(
      ORG,
      'abcdef0123456789',
      files()
    );
    expect(out).toEqual({ colours: 'abcdef0123456789' });
    const base = `front/${ORG}/posters/abcdef0123456789`;
    expect(puts().map((p) => [p.key, p.contentType])).toEqual([
      [`${base}/wide.webp`, 'image/webp'],
      [`${base}/tall.webp`, 'image/webp'],
      [`${base}/share.jpg`, 'image/jpeg'],
    ]);
    expect(
      vi.mocked(processor.processExactPicture).mock.calls.map((c) => c[1])
    ).toEqual([
      [720, 450],
      [195, 422],
      [1200, 630],
    ]);
  });

  it('refuses a shape that is not its size, and stores nothing', async () => {
    vi.mocked(processor.processExactPicture)
      .mockReturnValueOnce(new Uint8Array([6]))
      .mockReturnValueOnce(null);
    await expect(
      service.processFrontPoster(ORG, 'abcdef0123456789', files())
    ).rejects.toThrow(/tall shape must be 195 by 422/);
    expect(r2.put).not.toHaveBeenCalled();
  });
});
