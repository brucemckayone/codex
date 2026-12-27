/**
 * How large words are broken: over the gap between two slabs, on one slab, and
 * a whole sentence in the room there is. Always as large as they will go. PURE:
 * `ew` says how wide a text is, in its letters' own heights.
 */
export type Wide = (text: string) => number;

/** Every way to break words into so many lines. */
function* waysTo(
  words: readonly string[],
  rows: number
): Generator<string[][]> {
  if (rows === 1) {
    yield [[...words]];
    return;
  }
  for (let i = 1; i <= words.length - rows + 1; i++)
    for (const rest of waysTo(words.slice(i), rows - 1))
      yield [words.slice(0, i), ...rest];
}
const said = (words: readonly string[]): string => words.join(' ');
const wordsIn = (text: string): string[] => text.trim().split(/\s+/);
const widest = (lines: readonly string[], ew: Wide): number =>
  Math.max(...lines.map(ew));

/** With more words than this, lines of the same length read better than small words that stand with what they belong to. */
const LONG = 5;
/**
 * Words in so many lines, none wider than it has to be, or than `may`. In a
 * short title each line begins as early as that allows, so a small word stands
 * with what it belongs to; in a long one they are as even as they can be, so
 * no word stands alone. Line by line and not by trying every way: thirty words
 * have a hundred thousand ways into six lines.
 */
function narrowest(
  words: readonly string[],
  most: number,
  ew: Wide,
  may = 0
): { em: number; lines: string[] } {
  const n = words.length;
  const rows = Math.min(most, n);
  if (!rows) return { em: 0, lines: [] };
  const wide = words.map((_, i) =>
    words.slice(i).map((_, k) => ew(said(words.slice(i, i + k + 1))))
  );
  const line = (from: number, to: number) => wide[from][to - from - 1];
  /** least[row][i]: how wide the words from there on have to be, in row + 1 lines. */
  const least = [words.map((_, i) => line(i, n))];
  for (let row = 1; row < rows; row++)
    least.push(
      words.map((_, i) => {
        let em = Number.POSITIVE_INFINITY;
        for (let j = i + 1; j < n; j++)
          em = Math.min(em, Math.max(line(i, j), least[row - 1][j]));
        return em;
      })
    );
  const room = Math.max(may, least[rows - 1][0]) + 1e-9;
  /** rough[row][i]: how uneven they are at best, in row + 1 lines, and where the second of those begins. */
  const rough = [words.map((_, i) => ({ sum: line(i, n) ** 2, to: n }))];
  for (let row = 1; row < rows; row++)
    rough.push(
      words.map((_, i) => {
        let best = { sum: Number.POSITIVE_INFINITY, to: n };
        for (let j = i + 1; j < n; j++) {
          if (Math.max(line(i, j), least[row - 1][j]) > room) continue;
          const sum = n > LONG ? line(i, j) ** 2 + rough[row - 1][j].sum : j;
          if (sum < best.sum) best = { sum, to: j };
        }
        return best;
      })
    );
  const lines: string[] = [];
  for (let row = rows - 1, from = 0; row >= 0; row--) {
    const { to } = rough[row][from];
    lines.push(said(words.slice(from, to)));
    from = to;
  }
  return { em: widest(lines, ew), lines };
}

/** A title over the gap: what stands on the left slab and what on the right, line by line. */
export interface Across {
  rows: [left: string, right: string][];
  /** One word, broken: its two halves belong together. */
  joined: boolean;
  /** Read down one slab, and then down the other. */
  columns: boolean;
}

/** One word is broken where a voice would break it: after a consonant, as near the middle as that allows. */
function split(word: string, ew: Wide): [string, string] {
  const w = [...word];
  const all = ew(word);
  const vowel = (letter: string | undefined) => /[aeiouy]/i.test(letter ?? '');
  const cost = (k: number): number => {
    const off = Math.abs(ew(w.slice(0, k).join('')) / all - 0.46);
    let bad = (vowel(w[k - 1]) ? 0.1 : 0) + (vowel(w[k]) ? 0.05 : 0);
    if (w[k - 1] === w[k]) bad += vowel(w[k + 1]) ? -0.06 : 0.2;
    else if (w[k - 2] === w[k - 1]) bad -= 0.08;
    return off + bad;
  };
  let k = 2;
  for (let i = 2; i <= w.length - 2; i++) if (cost(i) < cost(k)) k = i;
  return [w.slice(0, k).join(''), w.slice(k).join('')];
}

/** Which words stand on the left slab and which on the right, so that the letters come out largest. */
export function across(
  title: string,
  ew: Wide,
  { room, tall }: { room: number; tall: number }
): Across {
  const words = wordsIn(title);
  if (words.length === 1 && title.trim().length > 3)
    return { rows: [split(words[0], ew)], joined: true, columns: false };
  if (words.length > 5) return inColumns(words, ew, { room, tall });

  let best: { f: number; rows: Across['rows'] } | null = null;
  const shares = words.length === 1 ? [0] : [0.25, 0.32, 0.4, 0.5];
  for (let n = 1; n <= Math.min(4, words.length); n++)
    for (const lines of waysTo(words, n))
      for (const share of shares) {
        const rows = lines.map((line) => cutAt(line, share, ew));
        const left = Math.max(
          0.9,
          widest(
            rows.map(([l]) => l),
            ew
          )
        );
        const right = widest(
          rows.map(([, r]) => r),
          ew
        );
        // The left is read first: what stands there alone, under a line that begins on the right, is read before it.
        if (rows.some(([l], i) => l && i && !rows[i - 1][0])) continue;
        const none = rows.filter(([l]) => !l).length;
        // Smaller, and on both slabs, rather than larger with one of them left empty.
        const lopsided = none === n ? 0.35 : (0.12 * none) / n;
        const f =
          Math.min(room / (left + right + 0.5), tall / (n * 0.97)) *
          (1 - (words.length > 1 ? lopsided : 0));
        if (!best || f > best.f) best = { f, rows };
      }
  return { rows: best?.rows ?? [['', title]], joined: false, columns: false };
}
/** A line is cut where its left part comes nearest to the same share of the whole. */
function cutAt(line: string[], share: number, ew: Wide): [string, string] {
  const all = ew(said(line));
  let at = 0;
  let near = Number.POSITIVE_INFINITY;
  for (let k = 0; k <= line.length; k++) {
    const off = Math.abs(ew(said(line.slice(0, k))) - share * all);
    if (off < near && !(k === line.length && line.length > 1)) {
      at = k;
      near = off;
    }
  }
  return [said(line.slice(0, at)), said(line.slice(at))];
}
/** A long one is read down one slab, and then down the other. */
function inColumns(
  words: readonly string[],
  width: Wide,
  { room, tall }: { room: number; tall: number }
): Across {
  // The same few words are asked for again at every place it could be parted.
  const known = new Map<string, number>();
  const ew: Wide = (text) => {
    const em = known.get(text) ?? width(text);
    known.set(text, em);
    return em;
  };
  let best: { f: number; rows: Across['rows'] } | null = null;
  for (let k = 2; k < words.length - 1; k++)
    for (let a = 1; a <= Math.min(5, k); a++) {
      const left = narrowest(words.slice(0, k), a, ew);
      const right = narrowest(words.slice(k), Math.min(5, a + 1), ew);
      const n = Math.max(left.lines.length, right.lines.length);
      const f =
        Math.min(room / (left.em + right.em + 0.5), tall / (n * 0.97)) *
        (1 - 1.6 * Math.max(0, left.em / (left.em + right.em) - 0.44));
      if (!best || f > best.f)
        best = {
          f,
          rows: Array.from({ length: n }, (_, i) => [
            left.lines[i] ?? '',
            right.lines[i] ?? '',
          ]),
        };
    }
  return { rows: best?.rows ?? [], joined: false, columns: true };
}

/** Words set in lines: how large they are, and what stands on each. */
export interface SetLines {
  f: number;
  lines: string[];
}

/** On one slab: lines of even length, as large as they will go. lead: how tall a line is. */
export function inLines(
  title: string,
  ew: Wide,
  {
    wide,
    tall,
    lead,
    most = Number.POSITIVE_INFINITY,
  }: { wide: number; tall: number; lead: number; most?: number }
): SetLines {
  const words = wordsIn(title);
  let best: SetLines | null = null;
  for (let rows = 1; rows <= Math.min(6, words.length); rows++) {
    const high = Math.min(most, tall / (rows * lead));
    const { em, lines } = narrowest(words, rows, ew, wide / high);
    const f = Math.min(high, wide / em);
    if (!best || f > best.f * 1.001) best = { f, lines };
  }
  return best ?? { f: 0, lines: [title] };
}

export interface Room {
  wide: number;
  tall: number;
  /** How tall a line is, in letters. */
  lead: number;
  /** The largest it may be, and in how many lines at most. */
  most: number;
  rows?: number;
  /** As large as it goes, even where a word stands alone for it. */
  exact?: boolean;
}
/** A sentence, as large as it will go in this much room: broken as it comes, and then evened out. */
export function flow(
  text: string,
  ew: Wide,
  { wide, tall, lead, most, rows = 99, exact = false }: Room
): SetLines {
  const words = wordsIn(text);
  /** Null where a word alone is too wide. */
  const cut = (room: number): string[] | null => {
    const out: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ew(next) <= room) {
        line = next;
        continue;
      }
      if (!line || ew(word) > room) return null;
      out.push(line);
      line = word;
    }
    return [...out, line];
  };
  let lo = 8;
  let hi = most;
  for (let i = 0; i < 22; i++) {
    const f = (lo + hi) / 2;
    const lines = cut(wide / f);
    if (lines && lines.length <= rows && lines.length * lead * f <= tall)
      lo = f;
    else hi = f;
  }
  // The same number of lines, with the least difference between them. A little smaller is better than one word alone.
  return (exact ? [1] : [1, 0.96, 0.92, 0.88, 0.84])
    .map((k) => {
      const f = lo * k;
      const even = evened(words, (cut(wide / f) ?? words).length, wide / f, ew);
      return { f, lines: even.lines, cost: even.cost + (1 - k) * 0.45 };
    })
    .reduce((a, b) => (b.cost < a.cost - 1e-6 ? b : a));
}
/** Words in n lines, each as full as the others. */
function evened(
  words: readonly string[],
  n: number,
  room: number,
  ew: Wide
): { lines: string[]; cost: number } {
  const m = words.length;
  /** [so many lines][so many words]: what it costs, and where its last line begins. */
  const best: ({ cost: number; from: number } | null)[][] = Array.from(
    { length: n + 1 },
    () => Array(m + 1).fill(null)
  );
  best[0][0] = { cost: 0, from: 0 };
  for (let k = 1; k <= n; k++)
    for (let j = k; j <= m; j++)
      for (let i = j - 1; i >= k - 1; i--) {
        const w = ew(said(words.slice(i, j)));
        if (w > room && j - i > 1) break;
        const before = best[k - 1][i];
        if (!before) continue;
        const cost = before.cost + (1 - Math.min(1, w / room)) ** 2 / n;
        const now = best[k][j];
        if (!now || cost < now.cost) best[k][j] = { cost, from: i };
      }
  const lines: string[] = [];
  for (let k = n, j = m; k > 0; k--) {
    const from = best[k][j]?.from ?? 0;
    lines.unshift(said(words.slice(from, j)));
    j = from;
  }
  return { lines, cost: best[n][m]?.cost ?? 9 };
}
