/**
 * The square code, read back: the squares of its path, the mask it says it
 * wears, its letters block by block, and that each block's repair is right. A
 * phone's own reader is asked in a browser.
 */
import { describe, expect, it } from 'vitest';
import { squareCode } from './square-code';

/** For each size: how its letters lie, and where its small squares stand. */
const SHAPES: Record<
  number,
  { blocks: number; size: number; repair: number; small: number[] }
> = {
  21: { blocks: 1, size: 19, repair: 7, small: [] },
  25: { blocks: 1, size: 34, repair: 10, small: [6, 18] },
  29: { blocks: 1, size: 55, repair: 15, small: [6, 22] },
  33: { blocks: 1, size: 80, repair: 20, small: [6, 26] },
  37: { blocks: 1, size: 108, repair: 26, small: [6, 30] },
  41: { blocks: 2, size: 68, repair: 18, small: [6, 34] },
  45: { blocks: 2, size: 78, repair: 20, small: [6, 22, 38] },
  49: { blocks: 2, size: 97, repair: 24, small: [6, 24, 42] },
  53: { blocks: 2, size: 116, repair: 30, small: [6, 26, 46] },
};
const MASKS = [
  (y: number, x: number) => (y + x) % 2,
  (y: number) => y % 2,
  (_: number, x: number) => x % 3,
  (y: number, x: number) => (y + x) % 3,
  (y: number, x: number) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2,
  (y: number, x: number) => ((y * x) % 2) + ((y * x) % 3),
  (y: number, x: number) => (((y * x) % 2) + ((y * x) % 3)) % 2,
  (y: number, x: number) => (((y + x) % 2) + ((y * x) % 3)) % 2,
];

function read(address: string): { said: string; sound: boolean } {
  const code = squareCode(address);
  if (!code) throw new Error('no code');
  const { n, d } = code;
  const shape = SHAPES[n];
  if (!shape) throw new Error(`no shape for ${n}`);
  const dark = Array.from({ length: n }, () => Array<number>(n).fill(0));
  for (const [, x, y, wide] of d.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
    for (let i = 0; i < Number(wide); i++) {
      const row = dark[Number(y)];
      if (row) row[Number(x) + i] = 1;
    }
  }
  const at = (y: number, x: number) => dark[y]?.[x] ?? 0;

  // The mask is said in the row under the first large square.
  const bits = [0, 1, 2, 3, 4, 5, 7, 8].map((x) => at(8, x)).join('');
  const said = Number.parseInt(bits.slice(0, 5), 2) ^ 0b10101;
  expect(said >> 3).toBe(1); // the lowest level of repair
  const mask = MASKS[said & 7];

  const isFixed = (y: number, x: number) => {
    const corner =
      (y < 9 && x < 9) || (y < 9 && x > n - 9) || (y > n - 9 && x < 9);
    const dotted = y === 6 || x === 6;
    const small = shape.small.some((a) =>
      shape.small.some(
        (b) =>
          !(
            (a === 6 && b === 6) ||
            (a === 6 && b === n - 7) ||
            (a === n - 7 && b === 6)
          ) &&
          Math.abs(y - a) < 3 &&
          Math.abs(x - b) < 3
      )
    );
    const version = n > 41 && ((y < 6 && x > n - 12) || (x < 6 && y > n - 12));
    return corner || dotted || small || version;
  };
  let all = '';
  let up = true;
  for (let x = n - 1; x > 0; x -= 2, up = !up) {
    if (x === 6) x -= 1;
    for (let t = 0; t < n; t++) {
      const y = up ? n - 1 - t : t;
      for (const c of [x, x - 1]) {
        if (!isFixed(y, c)) all += at(y, c) ^ (mask?.(y, c) ? 0 : 1);
      }
    }
  }
  const { blocks, size, repair } = shape;
  const letters = Array.from({ length: blocks * (size + repair) }, (_, i) =>
    Number.parseInt(all.slice(i * 8, i * 8 + 8), 2)
  );
  const parts = Array.from({ length: blocks }, (_, b) => [
    ...Array.from({ length: size }, (_, i) => letters[i * blocks + b] ?? 0),
    ...Array.from(
      { length: repair },
      (_, i) => letters[(size + i) * blocks + b] ?? 0
    ),
  ]);

  // Read as a sum of powers, a sound block is nothing at each of the first ones.
  const times = (a: number, b: number) => {
    let out = 0;
    for (let x = a, y = b; y; y >>= 1, x = (x << 1) ^ (x > 127 ? 0x11d : 0)) {
      if (y & 1) out ^= x;
    }
    return out;
  };
  let power = 1;
  let sound = true;
  for (let i = 0; i < repair; i++) {
    for (const part of parts) {
      if (part.reduce((sum, one) => times(sum, power) ^ one, 0)) sound = false;
    }
    power = times(power, 2);
  }

  const ours = parts
    .flatMap((part) => part.slice(0, size))
    .map((one) => one.toString(2).padStart(8, '0'))
    .join('');
  expect(ours.slice(0, 4)).toBe('0100'); // bytes
  const length = Number.parseInt(ours.slice(4, 12), 2);
  const bytes = Array.from({ length }, (_, i) =>
    Number.parseInt(ours.slice(12 + i * 8, 20 + i * 8), 2)
  );
  return { said: new TextDecoder().decode(new Uint8Array(bytes)), sound };
}

describe('the square code of an address', () => {
  const PAGE = 'https://of-blood-and-bones.revelations.studio';
  it('says every length there is a code for', () => {
    for (let length = 10; length <= 230; length += 5) {
      const address = 'https://a.test/'.padEnd(length, 'words-');
      expect(read(address), String(length)).toEqual({
        said: address,
        sound: true,
      });
    }
  });

  it.each([
    `${PAGE}/content/womb-meditation`,
    `${PAGE}/content/${'a-very-long-name-'.repeat(4)}x`,
    `${PAGE}/content/${'a-very-long-name-'.repeat(6)}`,
    `${PAGE}/content/${'a-very-long-name-'.repeat(9)}é`,
  ])('says it, whole: %s', (address) => {
    expect(read(address)).toEqual({ said: address, sound: true });
  });

  it('is none at all when the address is too long for one', () => {
    expect(squareCode(`${PAGE}/${'x'.repeat(200)}`)).toBeNull();
  });
});
