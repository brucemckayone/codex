/**
 * The square code (QR) of an address, worked out here: no library, and the
 * address goes nowhere to be drawn. The numbers are the standard's own (ISO
 * 18004): versions 1 to 9, at its lowest level of repair, letters as bytes.
 * Ported from the prototype (`inside/pages/qr.js`).
 */

/** Its squares each way, and the dark ones as a path in a box of that size. */
export interface SquareCode {
  n: number;
  d: string;
}

interface Version {
  /** Letters of repair in a block, how many blocks, and letters of ours in each. */
  repair: number;
  blocks: number;
  size: number;
  /** Where the small squares stand. */
  small: readonly number[];
}
const VERSIONS: readonly Version[] = [
  { repair: 7, blocks: 1, size: 19, small: [] },
  { repair: 10, blocks: 1, size: 34, small: [6, 18] },
  { repair: 15, blocks: 1, size: 55, small: [6, 22] },
  { repair: 20, blocks: 1, size: 80, small: [6, 26] },
  { repair: 26, blocks: 1, size: 108, small: [6, 30] },
  { repair: 18, blocks: 2, size: 68, small: [6, 34] },
  { repair: 20, blocks: 2, size: 78, small: [6, 22, 38] },
  { repair: 24, blocks: 2, size: 97, small: [6, 24, 42] },
  { repair: 30, blocks: 2, size: 116, small: [6, 26, 46] },
];

const MASKS: readonly ((y: number, x: number) => number)[] = [
  (y, x) => (y + x) % 2,
  (y) => y % 2,
  (_, x) => x % 3,
  (y, x) => (y + x) % 3,
  (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2,
  (y, x) => ((y * x) % 2) + ((y * x) % 3),
  (y, x) => (((y * x) % 2) + ((y * x) % 3)) % 2,
  (y, x) => (((y + x) % 2) + ((y * x) % 3)) % 2,
];

// ── The arithmetic its repair is made with ──
const POWER = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  POWER[i] = POWER[i + 255] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x > 127 ? 0x11d : 0);
}
const times = (a: number, b: number): number =>
  a && b ? (POWER[(LOG[a] ?? 0) + (LOG[b] ?? 0)] ?? 0) : 0;

function repairOf(data: Uint8Array, count: number): Uint8Array {
  let by = Uint8Array.of(1);
  for (let i = 0; i < count; i++) {
    const next = new Uint8Array(by.length + 1);
    next.set(by);
    by.forEach((v, j) => {
      next[j + 1] = (next[j + 1] ?? 0) ^ times(v, POWER[i] ?? 0);
    });
    by = next;
  }
  const left = new Uint8Array(data.length + count);
  left.set(data);
  for (let i = 0; i < data.length; i++) {
    const first = left[i] ?? 0;
    by.forEach((v, j) => {
      left[i + j] = (left[i + j] ?? 0) ^ times(v, first);
    });
  }
  return left.slice(data.length);
}

/** `value` with the bits after it that say whether it was read right. */
function checked(value: number, bits: number, by: number): number {
  const high = (v: number) => 31 - Math.clz32(v);
  let rest = value << bits;
  while (rest && high(rest) >= high(by)) rest ^= by << (high(rest) - high(by));
  return (value << bits) | rest;
}

/** The letters, what fills them up, and their repair, dealt out block by block. */
function lettersOf(text: Uint8Array, version: Version): number[] {
  const { repair, blocks, size } = version;
  const all = new Uint8Array(blocks * size);
  // Four bits say "bytes", eight how many: every letter lies across two.
  const put = [4, text.length >> 4, text.length & 15];
  for (const letter of text) put.push(letter >> 4, letter & 15);
  put.push(0);
  for (let i = 0; i < all.length; i++) {
    const half = i * 2;
    all[i] =
      half < put.length
        ? ((put[half] ?? 0) << 4) | (put[half + 1] ?? 0)
        : (i - put.length / 2) % 2
          ? 0x11
          : 0xec;
  }
  const ours = Array.from({ length: blocks }, (_, i) =>
    all.slice(i * size, (i + 1) * size)
  );
  const theirs = ours.map((block) => repairOf(block, repair));
  const dealt = (from: Uint8Array[], length: number) =>
    Array.from({ length }, (_, i) => from.map((block) => block[i] ?? 0)).flat();
  return [...dealt(ours, size), ...dealt(theirs, repair)];
}

/** How hard a pattern is to read: long runs, blocks of four, too much of one colour. */
function hardness(cells: Uint8Array, n: number): number {
  const at = (y: number, x: number) => cells[y * n + x] ?? 0;
  let hard = 0;
  let dark = 0;
  for (const get of [at, (y: number, x: number) => at(x, y)]) {
    for (let a = 0; a < n; a++) {
      let run = 0;
      let was = -1;
      let bits = 0;
      for (let b = 0; b < n; b++) {
        const now = get(a, b);
        run = now === was ? run + 1 : 1;
        was = now;
        if (run === 5) hard += 3;
        else if (run > 5) hard += 1;
        bits = ((bits << 1) | now) & 0x7ff;
        if (b > 9 && (bits === 0x5d0 || bits === 0x05d)) hard += 40;
      }
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const now = at(y, x);
      dark += now;
      const same =
        y > 0 &&
        x > 0 &&
        now === at(y - 1, x) &&
        now === at(y, x - 1) &&
        now === at(y - 1, x - 1);
      if (same) hard += 3;
    }
  }
  return hard + Math.floor(Math.abs(dark / (n * n) - 0.5) * 20) * 10;
}

/** @returns Null when the address is longer than 230 letters. */
export function squareCode(address: string): SquareCode | null {
  const text = new TextEncoder().encode(address);
  const which = VERSIONS.findIndex(
    ({ blocks, size }) => text.length <= blocks * size - 2
  );
  const version = VERSIONS[which];
  if (!version) return null;
  const n = 21 + 4 * which;
  const cells = new Uint8Array(n * n);
  /** What is the same in every code: nothing of ours goes there. */
  const fixed = new Uint8Array(n * n);
  const put = (y: number, x: number, dark: boolean | number) => {
    if (y < 0 || x < 0 || y >= n || x >= n) return;
    cells[y * n + x] = dark ? 1 : 0;
    fixed[y * n + x] = 1;
  };

  // The three large squares, the small ones, and the dotted lines between.
  const square = (y: number, x: number, out: number, light: number[]) => {
    for (let i = -out; i <= out; i++) {
      for (let j = -out; j <= out; j++) {
        const far = Math.max(Math.abs(i), Math.abs(j));
        put(y + i, x + j, !light.includes(far));
      }
    }
  };
  square(3, 3, 4, [2, 4]);
  square(3, n - 4, 4, [2, 4]);
  square(n - 4, 3, 4, [2, 4]);
  for (const y of version.small) {
    for (const x of version.small) {
      if (!fixed[y * n + x]) square(y, x, 2, [1]);
    }
  }
  for (let i = 8; i < n - 8; i++) {
    put(6, i, i % 2 === 0);
    put(i, 6, i % 2 === 0);
  }

  /** Which mask it wears, said twice, beside the large squares. */
  const about = (mask: number) => {
    const said = checked(8 | mask, 10, 0x537) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const bit = (said >> i) & 1;
      if (i < 6) put(i, 8, bit);
      else if (i < 8) put(i + 1, 8, bit);
      else put(n - 15 + i, 8, bit);
      if (i < 8) put(8, n - 1 - i, bit);
      else if (i < 9) put(8, 7, bit);
      else put(8, 14 - i, bit);
    }
    put(n - 8, 8, 1);
  };
  about(0);
  if (which >= 6) {
    const said = checked(which + 1, 12, 0x1f25);
    for (let i = 0; i < 18; i++) {
      const bit = (said >> i) & 1;
      const a = Math.floor(i / 3);
      const z = n - 11 + (i % 3);
      put(a, z, bit);
      put(z, a, bit);
    }
  }

  // Ours, two by two, up and down from the right.
  const free = fixed.map((one) => (one ? 0 : 1));
  const letters = lettersOf(text, version);
  let i = 0;
  let up = true;
  for (let x = n - 1; x > 0; x -= 2, up = !up) {
    if (x === 6) x -= 1;
    for (let t = 0; t < n; t++) {
      const y = up ? n - 1 - t : t;
      for (const at of [y * n + x, y * n + x - 1]) {
        if (!free[at]) continue;
        cells[at] = ((letters[i >> 3] ?? 0) >> (7 - (i & 7))) & 1;
        i++;
      }
    }
  }

  // Each mask is tried, and the one that is easiest to read is kept.
  const plain = cells.slice();
  let best = plain;
  let least = Number.POSITIVE_INFINITY;
  MASKS.forEach((mask, k) => {
    plain.forEach((cell, at) => {
      const turns = free[at] && !mask(Math.floor(at / n), at % n);
      cells[at] = turns ? cell ^ 1 : cell;
    });
    about(k);
    const hard = hardness(cells, n);
    if (hard < least) {
      least = hard;
      best = cells.slice();
    }
  });
  return { n, d: pathOf(best, n) };
}

/** Every run of dark ones in a row, as one piece. */
function pathOf(cells: Uint8Array, n: number): string {
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!cells[y * n + x]) continue;
      let wide = 1;
      while (x + wide < n && cells[y * n + x + wide]) wide++;
      d += `M${x} ${y}h${wide}v1h-${wide}z`;
      x += wide;
    }
  }
  return d;
}
