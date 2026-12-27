/**
 * A drawing has a clear ground, so the page's own paper shows through it. It
 * is opened and saved again on the way in: this is the real Photon doing it,
 * on real pixels, to hold it to keeping what is clear clear.
 */
import { deflateSync } from 'node:zlib';
import { PhotonImage } from '@cf-wasm/photon/node';
import { describe, expect, it, vi } from 'vitest';

// The package's own entry is the Worker's; under Node the same code is here.
vi.mock('@cf-wasm/photon', async () => await import('@cf-wasm/photon/node'));

const { processExactPicture } = await import('../processor');

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (bytes: Uint8Array) => {
  let c = 0xffffffff;
  for (const byte of bytes) c = (crcTable[(c ^ byte) & 255] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
}
/** A PNG with an alpha channel, from a function of each pixel. */
function pngOf(
  width: number,
  height: number,
  at: (x: number, y: number) => [number, number, number, number]
): Uint8Array {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      rows.set(at(x, y), y * (width * 4 + 1) + 1 + x * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', new Uint8Array()),
  ]);
}

/** Red ink in bands, half strength at their edges, and nothing between. */
const strength = (y: number) => [0, 128, 255, 128][Math.floor(y / 4) % 4] ?? 0;

describe('a drawing opened and saved again', () => {
  it('keeps its clear ground, its half strengths and its ink exactly', () => {
    const sent = pngOf(960, 640, (_x, y) => [168, 13, 20, strength(y)]);
    const kept = processExactPicture(sent, [960, 640], 'webp');
    expect(kept).not.toBeNull();
    const image = PhotonImage.new_from_byteslice(kept ?? new Uint8Array());
    const pixels = image.get_raw_pixels();
    expect([image.get_width(), image.get_height()]).toEqual([960, 640]);
    image.free();
    for (let y = 0; y < 640; y += 1) {
      const i = (y * 960 + 480) * 4;
      expect(pixels[i + 3], `row ${y}`).toBe(strength(y));
      if (strength(y) === 255)
        expect([...pixels.slice(i, i + 3)]).toEqual([168, 13, 20]);
    }
  });

  it.each([
    [959, 640],
    [960, 641],
    [1920, 1280],
  ])('is refused at %i by %i', (width, height) => {
    const sent = pngOf(width, height, () => [168, 13, 20, 255]);
    expect(processExactPicture(sent, [960, 640], 'webp')).toBeNull();
  });
});
