/**
 * A cover's two drawings: both are checked before either is kept, they are
 * named together, and a pair is only ever deleted once its portal has been
 * asked whether it still names it.
 *
 * The processor is replaced (its arithmetic is processor.test.ts's; that a
 * clear ground survives it is `cover-engraving-pixels.test.ts`), so what is
 * under test is the names, the refusals and the clean-up.
 */
import type { R2Service } from '@codex/cloudflare-clients';
import type { Database } from '@codex/database';
import { COVER_ENGRAVING_MAX_STORED_BYTES } from '@codex/validation';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { OrphanedFileService } from '../orphaned-file-service';
import * as processor from '../processor';
import { ImageProcessingService } from '../service';

vi.mock('../processor', () => ({
  processStillVariants: vi.fn(),
  processShareJpeg: vi.fn(),
  processExactPicture: vi.fn(),
}));

const COURSE = '2c000000-0000-4000-8000-000000000001';
const COVER = `courses/${COURSE}/cover/1400x933-0a1b2c3d`;
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0,
]);
const png = (name: string) => new File([PNG], name, { type: 'image/png' });
const files = () => ({ paper: png('paper'), dark: png('dark') });
const cover = (coverEngraving: string | null = null) => ({
  courseId: COURSE,
  coverImageKey: COVER,
  coverEngraving,
});

let r2: { put: Mock; delete: Mock };
let recordOrphanedFiles: Mock;
let recordForDraft: Mock;
/** Whether the portal names the drawing asked about; a function may throw. */
let named: () => boolean;
let service: ImageProcessingService;

beforeEach(() => {
  vi.clearAllMocks();
  named = () => false;
  r2 = {
    put: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  recordOrphanedFiles = vi.fn().mockResolvedValue([]);
  recordForDraft = vi.fn().mockResolvedValue(undefined);
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({ limit: async () => (named() ? [{ id: COURSE }] : []) }),
        // The portal's draft, which names nothing here.
        innerJoin: () => ({ where: () => ({ limit: async () => [] }) }),
      }),
    }),
  };
  service = new ImageProcessingService({
    db: db as unknown as Database,
    environment: 'test',
    r2Service: r2 as unknown as R2Service,
    r2PublicUrlBase: 'https://cdn.test',
    orphanedFileService: {
      recordOrphanedFiles,
      recordForDraft,
    } as unknown as OrphanedFileService,
  });
  vi.mocked(processor.processExactPicture).mockReturnValue(new Uint8Array([6]));
});

const put = () => r2.put.mock.calls.map(([key]) => key as string).sort();
const deleted = () => r2.delete.mock.calls.map(([key]) => key as string).sort();
const pair = (word: string) => [
  `${COVER}/${word}-dark.webp`,
  `${COVER}/${word}-paper.webp`,
];

describe('keepCoverEngraving', () => {
  it("keeps both in the cover's folder under one new word, for ever", async () => {
    const write = vi.fn().mockResolvedValue({ replaced: null });
    const word = await service.keepCoverEngraving(
      cover(),
      'ink1',
      files(),
      write
    );
    expect(word).toMatch(/^ink1-[0-9a-f]{8}$/);
    expect(write.mock.calls).toEqual([[word]]);
    expect(put()).toEqual(pair(word));
    for (const [, , , meta] of r2.put.mock.calls)
      expect(meta).toMatchObject({
        contentType: 'image/webp',
        cacheControl: expect.stringContaining('immutable'),
      });
    expect(deleted()).toEqual([]);
    // Drawing it again never reuses an address a browser has kept.
    const again = await service.keepCoverEngraving(
      cover(),
      'ink1',
      files(),
      write
    );
    expect(again).not.toBe(word);
  });

  it('asks for each at exactly its size, as a WebP', async () => {
    await service.keepCoverEngraving(cover(), 'ink1', files(), async () => ({
      replaced: null,
    }));
    for (const call of vi.mocked(processor.processExactPicture).mock.calls)
      expect(call.slice(1)).toEqual([[960, 640], 'webp']);
  });

  it('deletes the pair it replaced', async () => {
    await service.keepCoverEngraving(
      cover('ink1-aaaaaaaa'),
      'ink1',
      files(),
      async () => ({
        replaced: {
          courseId: COURSE,
          coverImageKey: COVER,
          word: 'ink1-aaaaaaaa',
        },
      })
    );
    expect(deleted()).toEqual(pair('ink1-aaaaaaaa'));
  });

  it.each([
    'paper',
    'dark',
  ] as const)('keeps neither when the %s one is refused', async (bad) => {
    const write = vi.fn();
    const refuse = (result: Uint8Array | null) =>
      vi
        .mocked(processor.processExactPicture)
        .mockReset()
        .mockReturnValueOnce(bad === 'paper' ? result : new Uint8Array([6]))
        .mockReturnValueOnce(bad === 'dark' ? result : new Uint8Array([6]));

    refuse(null);
    await expect(
      service.keepCoverEngraving(cover(), 'ink1', files(), write)
    ).rejects.toMatchObject({
      statusCode: 400,
      message: `The ${bad} drawing must be 960 by 640 pixels`,
    });

    refuse(new Uint8Array(COVER_ENGRAVING_MAX_STORED_BYTES + 1));
    await expect(
      service.keepCoverEngraving(cover(), 'ink1', files(), write)
    ).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringContaining('fewer inks'),
    });
    expect(r2.put).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it('refuses what is not a picture, whatever it says it is', async () => {
    const text = new File(['<svg onload=alert(1)>'], 'x', {
      type: 'image/png',
    });
    await expect(
      service.keepCoverEngraving(
        cover(),
        'ink1',
        { paper: text, dark: png('dark') },
        vi.fn()
      )
    ).rejects.toThrow();
    expect(r2.put).not.toHaveBeenCalled();
  });

  it('a file that does not land leaves neither, and names nothing', async () => {
    const write = vi.fn();
    // The other one is still on its way when the first fails. Deleted before
    // it lands, it would be left there with nothing naming it.
    const order: string[] = [];
    r2.put
      .mockRejectedValueOnce(new Error('r2 is down'))
      .mockImplementationOnce(
        (key: string) =>
          new Promise<void>((done) =>
            setTimeout(() => {
              order.push(`landed ${key}`);
              done();
            }, 20)
          )
      );
    r2.delete.mockImplementation(async (key: string) => {
      order.push(`deleted ${key}`);
    });
    await expect(
      service.keepCoverEngraving(cover(), 'ink1', files(), write)
    ).rejects.toThrow('r2 is down');
    await new Promise((done) => setTimeout(done, 40));
    expect(write).not.toHaveBeenCalled();
    const [first, late] = r2.put.mock.calls.map(([key]) => key as string);
    expect(order).toEqual([
      `landed ${late}`,
      `deleted ${first}`,
      `deleted ${late}`,
    ]);
  });

  it('a write that fails deletes the new pair and keeps the old one', async () => {
    // The portal still names the old pair: asked about it, it says so.
    const asked: boolean[] = [false, true];
    named = () => asked.shift() ?? false;
    await expect(
      service.keepCoverEngraving(
        cover('ink1-aaaaaaaa'),
        'ink1',
        files(),
        async () => {
          throw new Error('the cover has changed');
        }
      )
    ).rejects.toThrow('the cover has changed');
    expect(deleted()).toEqual(put());
  });

  it('a write that landed but said it failed keeps the new pair and drops the old', async () => {
    const asked: boolean[] = [true, false];
    named = () => asked.shift() ?? false;
    await expect(
      service.keepCoverEngraving(
        cover('ink1-aaaaaaaa'),
        'ink1',
        files(),
        async () => {
          throw new Error('lost reply');
        }
      )
    ).rejects.toThrow('lost reply');
    expect(deleted()).toEqual(pair('ink1-aaaaaaaa'));
  });
});

describe('dropCoverEngraving', () => {
  const drawing = {
    courseId: COURSE,
    coverImageKey: COVER,
    word: 'ink1-aaaaaaaa',
  };

  it('keeps a pair its portal still names, to be asked about later', async () => {
    named = () => true;
    await service.dropCoverEngraving(drawing);
    expect(deleted()).toEqual([]);
    expect(recordOrphanedFiles).not.toHaveBeenCalled();
    expect(
      recordForDraft.mock.calls[0]?.[0].map(
        ({ r2Key }: { r2Key: string }) => r2Key
      )
    ).toEqual(pair('ink1-aaaaaaaa').reverse());
  });

  it('leaves it to the sweep when the portal cannot be asked', async () => {
    named = () => {
      throw new Error('no database');
    };
    await expect(service.dropCoverEngraving(drawing)).resolves.toBeUndefined();
    expect(deleted()).toEqual([]);
    expect(recordOrphanedFiles.mock.calls[0]?.[0]).toEqual(
      pair('ink1-aaaaaaaa')
        .reverse()
        .map((r2Key) => ({
          r2Key,
          imageType: 'course_engraving',
          entityType: 'course',
          entityId: COURSE,
        }))
    );
  });

  it('records a file whose delete fails, and never throws', async () => {
    r2.delete.mockRejectedValueOnce(new Error('r2 is down'));
    await expect(service.dropCoverEngraving(drawing)).resolves.toBeUndefined();
    expect(recordOrphanedFiles.mock.calls[0]?.[0]).toEqual([
      expect.objectContaining({
        r2Key: `${COVER}/ink1-aaaaaaaa-paper.webp`,
        imageType: 'course_engraving',
      }),
    ]);
  });
});
