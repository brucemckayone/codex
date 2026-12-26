/**
 * The app's words, in modules by who uses them.
 *
 * Paraglide cuts them into modules by the alphabet, 16 at a time (one module a
 * word runs the build out of memory). A page that uses one of the 16 loads
 * what any page uses of the other 15: Watch loaded 564 messages for the 210 it
 * says, about payouts and Stripe's set-up among them. And one word more, for
 * any page, moves every module after it, so every page fetched its words again.
 *
 * Here a word lies with the words of the file that says it. One said in more
 * than one file lies with the shared words of the first of them, never among
 * the words that file says alone: those would then come along. The files of an
 * org's look (`src/lib/look`) are counted last, so what they alone say is on
 * no page that does not draw one.
 */

/** Paraglide's own modules, one text each, as it wrote them. */
export interface CutWords {
  /** What makes a message, the same in every module. */
  make: string;
  /** Each message by its name, whole. */
  words: ReadonlyMap<string, string>;
}

/** Where one message begins: the type of what it takes. */
const NEXT = /\n\n(?=\/\*\* @typedef \{[^\n]*\} \w+Inputs \*\/\n)/;
const NAME = /\nexport \{ \w+ as "(\w+)" \};\s*$/;
const MAKERS = /^function \w+\([\s\S]*?^\}/gm;

/** Paraglide's modules taken apart. It throws where they are not written as this expects: a new version of it, to be looked at. */
export function cutWords(modules: readonly string[]): CutWords {
  const words = new Map<string, string>();
  let make = '';
  const makers = new Set<string>();
  for (const text of modules) {
    const [head = '', ...messages] = text.split(NEXT);
    if (head.length > make.length) make = head;
    for (const maker of head.match(MAKERS) ?? []) makers.add(maker);
    for (const message of messages) {
      const name = NAME.exec(message)?.[1];
      if (!name || words.has(name)) {
        throw new Error(`words: not one message: ${message.slice(-200)}`);
      }
      words.set(name, message);
    }
  }
  const missing = [...makers].filter((maker) => !make.includes(maker));
  if (words.size === 0 || missing.length > 0) {
    throw new Error('words: the modules do not make their messages alike');
  }
  return { make, words };
}

const isLook = (path: string) => /(?:^|\/)lib\/look\//.test(path);

/**
 * Which words lie together, by a name for each lot. `sources`: every file that
 * may say one, by its path under `src`. A word nobody says is in the last lot.
 */
export function lotsOf(
  names: Iterable<string>,
  sources: Iterable<readonly [path: string, text: string]>
): Map<string, string[]> {
  const saidIn = new Map<string, string[]>(
    [...names].map((name) => [name, []])
  );
  const files = [...sources].sort(
    ([a], [b]) =>
      Number(isLook(a)) - Number(isLook(b)) || (a < b ? -1 : a > b ? 1 : 0)
  );
  for (const [path, text] of files) {
    for (const word of new Set(text.match(/\b[A-Za-z_]\w*\b/g) ?? []))
      saidIn.get(word)?.push(path);
  }
  const lots = new Map<string, string[]>();
  for (const [name, [first, ...others]] of saidIn) {
    const lot = first ? `${first}${others.length > 0 ? '+' : ''}` : 'nobody';
    const there = lots.get(lot);
    if (there) there.push(name);
    else lots.set(lot, [name]);
  }
  return new Map([...lots].sort(([a], [b]) => (a < b ? -1 : 1)));
}

const makersOf = (make: string): string[] =>
  [...make.matchAll(/^function (\w+)\(/gm)].map((found) => found[1] ?? '');

/** The module that makes messages. `runtime`: where Paraglide's own is. */
export const makeModule = ({ make }: CutWords, runtime: string): string =>
  `${make.replaceAll("'../runtime.js'", () => JSON.stringify(runtime))}\nexport { ${makersOf(make).join(', ')} };\n`;

/** The module of one lot. `maker`: the id of the one above. */
export function lotModule(
  { make, words }: CutWords,
  names: readonly string[],
  maker: string
): string {
  const lot = names.map((name) => words.get(name) ?? '').join('\n\n');
  const bindings = [...lot.matchAll(/^const (\w+) = /gm)].map((x) => x[1]);
  if (new Set(bindings).size < bindings.length) {
    throw new Error(`words: two messages of one name in ${names.join(', ')}`);
  }
  return `import { ${makersOf(make).join(', ')} } from ${JSON.stringify(maker)};\n\n${lot}\n`;
}
