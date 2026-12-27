/**
 * Numbers in half the room, as the graphics card keeps a map of them. Made in
 * a worker, or the page would have to stand still while a large map is turned
 * into them: the last one is fourteen million numbers, and it comes while
 * somebody is scrolling.
 */
export function halvesOf(
  numbers: Float32Array<ArrayBuffer>
): Uint16Array<ArrayBuffer> {
  const bits = new Uint32Array(
    numbers.buffer,
    numbers.byteOffset,
    numbers.length
  );
  const out = new Uint16Array(numbers.length);
  for (let i = 0; i < out.length; i++) {
    const x = bits[i];
    const sign = (x >>> 16) & 0x8000;
    const power = ((x >>> 23) & 0xff) - 112;
    const rest = x & 0x7fffff;
    if (power >= 31) {
      out[i] = sign | 0x7c00;
    } else if (power > 0) {
      // Up to the nearest: the one that is carried is right too.
      out[i] = (sign | (power << 10) | (rest >>> 13)) + ((rest >>> 12) & 1);
    } else if (power >= -10) {
      const small = rest | 0x800000;
      const by = 14 - power;
      out[i] = (sign | (small >>> by)) + ((small >>> (by - 1)) & 1);
    } else {
      out[i] = sign;
    }
  }
  return out;
}
