import { readdirSync, readFileSync } from 'node:fs';

/*
  The drawn pages' own files, as they are written. From the disk: Vitest hands
  every stylesheet over as nothing, `?raw` too, and a test that reads nothing
  finds nothing wrong.
*/
const HERE = `${import.meta.dirname}/../`;
const read = (path: string): string => {
  const text = readFileSync(HERE + path, 'utf8');
  if (!text.trim()) throw new Error(`${path} is empty`);
  return text;
};

export const shell = read('shell.css');
/** The parts and the sheet of every page that has both. */
export const pageFiles = readdirSync(HERE, { withFileTypes: true })
  .filter((one) => one.isDirectory())
  .flatMap(({ name }) => {
    const files = readdirSync(HERE + name);
    const parts = files.filter((file) => file.endsWith('.svelte'));
    return parts.length && files.includes(`${name}.css`)
      ? [
          {
            name,
            part: parts.map((file) => read(`${name}/${file}`)).join('\n'),
            sheet: read(`${name}/${name}.css`),
          },
        ]
      : [];
  });

interface Said {
  selector: string;
  weight: number;
  property: string;
  value: string;
  /** The `@media` it stands in, if any. */
  media: string;
}

/** Splits at commas, but not at those inside brackets. */
const parted = (list: string): string[] => {
  const out = [''];
  let deep = 0;
  for (const c of list) {
    if ('(['.includes(c)) deep++;
    if (')]'.includes(c)) deep--;
    if (c === ',' && !deep) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((one) => one.trim()).filter(Boolean);
};

/** How much a selector weighs, as the browser counts: ids, then classes, then elements. */
export function weightOf(selector: string): number {
  let sum = 0;
  let rest = selector;
  for (;;) {
    const found = /:(is|not|has|where)\(/.exec(rest);
    if (!found) break;
    const from = found.index + found[0].length;
    let to = from;
    for (let deep = 1; deep; to++) {
      if (rest[to] === '(') deep++;
      if (rest[to] === ')') deep--;
    }
    if (found[1] !== 'where')
      sum += Math.max(...parted(rest.slice(from, to - 1)).map(weightOf));
    rest = rest.slice(0, found.index) + rest.slice(to);
  }
  const count = (what: RegExp) => {
    const n = rest.match(what)?.length ?? 0;
    rest = rest.replace(what, ' ');
    return n;
  };
  sum += 1e4 * count(/#[\w-]+/g);
  const elements = count(/::[\w-]+(\([^)]*\))?/g);
  sum +=
    100 * (count(/\[[^\]]*\]/g) + count(/:[\w-]+(\([^)]*\))?/g)) +
    100 * count(/\.[\w-]+/g);
  return sum + elements + count(/[a-z][\w-]*/gi);
}

/** Every declaration in a sheet with its whole selector, those inside others and inside `@media` too. */
export function saidIn(css: string): Said[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Said[] = [];
  let i = 0;
  const walk = (parents: readonly string[] | null, media = ''): void => {
    let piece = '';
    let deep = 0;
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === '(') deep++;
      if (c === ')') deep--;
      if (deep || !'{};'.includes(c)) {
        piece += c;
        continue;
      }
      const own = piece.trim();
      piece = '';
      if (c === '{') {
        i++;
        if (/^@(keyframes|font-face|property)/.test(own)) walk([]);
        else if (own.startsWith('@')) walk(parents, `${media} ${own}`.trim());
        else
          walk(
            (parents ?? ['']).flatMap((parent) =>
              parted(own).map((one) =>
                one.includes('&')
                  ? one.replaceAll('&', parent)
                  : `${parent} ${one}`.trim()
              )
            ),
            media
          );
        continue;
      }
      const at = own.indexOf(':');
      if (at > 0)
        for (const selector of parents ?? [])
          out.push({
            selector,
            weight: weightOf(selector),
            property: own.slice(0, at).trim(),
            value: own.slice(at + 1).trim(),
            media,
          });
      if (c === '}') return;
    }
  };
  walk(null);
  return out;
}

/** What the app says of plain elements, wherever they stand: the drawn pages have to take it back, or mean it. */
export const appSays = ['reset', 'base', 'global']
  .flatMap((name) => saidIn(read(`../../../styles/${name}.css`)))
  .filter(
    ({ selector, weight, media }) =>
      weight < 100 && !media && !/^(html|body)\b|\*/.test(selector)
  );
