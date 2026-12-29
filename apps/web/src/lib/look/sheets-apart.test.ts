// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { saidIn } from '$lib/components/portal-page/drawn/__fixtures__/sheets';

/*
  A stylesheet stays for the visit once it is loaded, and Kit loads a page's as
  soon as a pointer is over a link to it. So a class name that two sheets have
  breaks a page only after the other one was opened, or nearly was, and never
  when it is looked at by itself. On 28 December 2026 the head of Portals lay
  under what follows it: `.pp-top` was the bar over a sales page as well.

  Read here, from the disk: the look's page sheets, against every page and part
  that isn't the look's; and the sheets that those import for good, against the
  look's own.
*/
const SRC = join(import.meta.dirname, '../..');
const LOOK = join(SRC, 'lib/look/drawn');
/** Each file is taken apart once: every sheet is held against every page. */
function once<T>(work: (text: string) => T): (text: string) => T {
  const done = new Map<string, T>();
  return (text) => {
    const before = done.get(text);
    if (before !== undefined) return before;
    const now = work(text);
    done.set(text, now);
    return now;
  };
}

const read = once((file: string) => readFileSync(file, 'utf8'));
const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((one) => {
    const path = join(dir, one.name);
    if (!one.isDirectory()) return [path];
    return one.name.startsWith('__') ? [] : filesIn(path);
  });

/** A sheet's own words, and those of the sheets it imports. */
const withImports = (sheet: string, seen = new Set<string>()): string[] => {
  if (seen.has(sheet)) return [];
  seen.add(sheet);
  const said = read(sheet).replace(/\/\*[\s\S]*?\*\//g, '');
  return [
    sheet,
    ...[...said.matchAll(/@import '(\.[^']+)'/g)].flatMap(([, path]) =>
      withImports(join(dirname(sheet), path), seen)
    ),
  ];
};

const classesOf = (selector: string) =>
  [
    ...selector.replace(/:not\([^()]*\)/g, '').matchAll(/\.([a-z_][\w-]*)/gi),
  ].map(([, name]) => name);

/** The names a file's markup gives its elements, whichever way it says them. */
const namesIn = once((markup: string): Set<string> => {
  const text = markup.replace(/<style[\s\S]*?<\/style>/g, '');
  const names = new Set<string>();
  const add = (words: string) => {
    for (const word of words.split(/\s+/)) if (word) names.add(word);
  };
  for (const [whole, words] of text.matchAll(
    /class=(?:"([^"]*)"|\{(?:[^{}]|\{[^{}]*\})*\})/g
  )) {
    const said = whole.replace(/\$\{[^{}]*\}/g, ' ');
    add((words ?? '').replace(/\{[^}]*\}/g, ' '));
    for (const [, some] of said.matchAll(/['`]([\w -]+)['`]/g)) add(some);
  }
  for (const [, name] of text.matchAll(/class:([\w-]+)/g)) names.add(name);
  return names;
});

/** On every page of a space, whoever draws it: these alone say nothing of a page. */
const FRAME = ['org-layout', 'org-main', 'dr-page', 'dr-wrap'];

/** What each rule of a sheet asks for: all its class names, and those of the element itself. */
const rulesIn = once((sheet: string) =>
  [
    ...new Set(
      saidIn(sheet)
        .filter(({ property }) => !property.startsWith('--'))
        .map(({ selector }) => selector)
    ),
  ]
    .map((selector) => ({
      all: classesOf(selector),
      own: classesOf(
        selector.replace(/^.*[\s>+~](?![^(]*\))(?=[^\s>+~])/s, '')
      ),
    }))
    .filter(({ all }) => all.some((name) => !FRAME.includes(name)))
);

/** The names by which a sheet reaches an element of this markup. */
function reaches(sheet: string, markup: string): string[] {
  const names = namesIn(markup);
  const found = rulesIn(sheet).filter(
    ({ all, own }) =>
      own.every((name) => names.has(name)) &&
      all.every((name) => names.has(name) || FRAME.includes(name))
  );
  return [...new Set(found.flatMap(({ all }) => all.at(-1) ?? []))];
}

const markup = ['lib', 'routes']
  .flatMap((dir) => filesIn(join(SRC, dir)))
  .filter((file) => file.endsWith('.svelte'))
  .filter((file) => !/\.(test|stories)\./.test(file));
const ofTheLook = markup.filter((file) => file.startsWith(LOOK));
/** Not the studio's: it has no look, and none of the look's sheets. */
const ofToday = markup.filter(
  (file) => !file.startsWith(LOOK) && !/\/studio\//.test(file)
);

const styles = join(LOOK, 'styles');
const shared = new Set(withImports(join(styles, 'look.css')));
/** Loaded with one page or part of the look. The shared ones are `everyPage`, below. */
const lookSheets = filesIn(styles).filter(
  (file) => file.endsWith('.css') && !shared.has(file)
);
/** What a part of today's imports for good. */
const todaySheets = [
  ...new Set(
    ofToday.flatMap((file) =>
      [...read(file).matchAll(/import '([^']+\.css)'/g)]
        .map(([, path]) =>
          path.startsWith('$lib/')
            ? join(SRC, 'lib', path.slice(5))
            : join(dirname(file), path)
        )
        .filter((path) => !path.endsWith('styles/global.css'))
        .flatMap((path) => withImports(path))
    )
  ),
];

/** Names that two sides have, and why they never meet, or are meant to. */
const MEANT: Record<string, string> = {
  'prose-content': 'a written piece is set by the one sheet in both',
  'co-form': 'the checkout is drawn by the look or by today, never both',
  'co-gone': 'the checkout is drawn by the look or by today, never both',
  'fy-portal': 'For you is drawn by the look or by today, never both',
  pp: 'For you is drawn by the look or by today, never both',
  sr: 'the search is drawn by the look or by today, never both',
  sr__in: 'the search is drawn by the look or by today, never both',
  sr__q: 'the search is drawn by the look or by today, never both',
  sr__top: 'the search is drawn by the look or by today, never both',
  listen: 'the page builder’s own card, in the studio alone',
  listen__play: 'the page builder’s own card, in the studio alone',
  listen__still: 'the page builder’s own card, in the studio alone',
};

const meetings = (sheets: string[], pages: string[]) =>
  sheets.flatMap((sheet) => {
    const said = read(sheet);
    return pages.flatMap((page) =>
      reaches(said, read(page))
        .filter((name) => !(name in MEANT))
        .map(
          (name) =>
            `.${name}: ${relative(SRC, sheet)} in ${relative(SRC, page)}`
        )
    );
  });

/**
 * The sheets the look has on every page of its own. A sales page is not one of
 * those, it is the whole window by itself; but a member has these there too,
 * for the small player and the menus stand on it. A visitor has none there.
 */
const everyPage = [
  ...new Set([...shared, ...withImports(join(styles, 'visit.css'))]),
];
const salesPages = ofToday.filter((file) =>
  file.includes('/components/portal-page/')
);

describe('a sheet that stays for the visit', () => {
  it('is found out when it styles another page’s element', () => {
    const page =
      // biome-ignore lint/suspicious/noTemplateCurlyInString: markup, as a file has it
      '<header class="top" class:many><p class={`line ${on}`}></p></header>';
    expect(reaches('.top { position: absolute }', page)).toEqual(['top']);
    expect(
      reaches('@media (width > 1px) { .top.many { top: 0 } }', page)
    ).toEqual(['many']);
    expect(reaches('.org-main .line { margin: 0 }', page)).toEqual(['line']);
    expect(reaches('.other .top, .topmost { top: 0 }', page)).toEqual([]);
    expect(reaches('.dp { .top { top: 0 } }', page)).toEqual([]);
    // The page itself, and no part of today's is one.
    expect(reaches('.dr-page.top { top: 0 }', page)).toEqual([]);
    expect(reaches('.top p { margin: 0 }', page)).toEqual(['top']);
    expect(
      reaches('.org-layout[data-front] .org-main { top: 0 }', page)
    ).toEqual([]);
  });

  it('is asked of every sheet and every page', () => {
    const names = (files: string[]) => files.map((file) => relative(SRC, file));
    expect(names(lookSheets)).toEqual(
      expect.arrayContaining([
        'lib/look/drawn/styles/portals.css',
        'lib/look/drawn/styles/player.css',
      ])
    );
    expect(names(todaySheets)).toEqual(
      expect.arrayContaining([
        'lib/components/portal-page/portal-page-frame.css',
        'lib/styles/prose.css',
      ])
    );
    expect(ofTheLook.length).toBeGreaterThan(80);
    expect(ofToday.length).toBeGreaterThan(200);
  });

  it('leaves today’s pages, and the sales pages, as they are when it is the look’s', () => {
    expect(meetings(lookSheets, ofToday)).toEqual([]);
  });

  it('leaves the look’s pages as they are when it is today’s', () => {
    expect(meetings(todaySheets, ofTheLook)).toEqual([]);
  });

  /*
    Four names were in both: `.small`, `.row`, `.pr` and `.ink`. The small
    player's `.small` took the opening words, the prices and the buy button from
    every member who opened a portal's page, and no visitor saw it (found on 29
    December 2026). So nothing is meant here, and there is no list of exceptions.
  */
  it('leaves a sales page as it is when it is one of those on every page: a member has them there', () => {
    expect(salesPages.length).toBeGreaterThan(10);
    expect(
      everyPage.flatMap((sheet) =>
        salesPages.flatMap((page) =>
          reaches(read(sheet), read(page)).map(
            (name) =>
              `.${name}: ${relative(SRC, sheet)} in ${relative(SRC, page)}`
          )
        )
      )
    ).toEqual([]);
  });

  it('has no name on the list that no longer meets', () => {
    const all = [
      ...lookSheets.flatMap((sheet) =>
        ofToday.flatMap((page) => reaches(read(sheet), read(page)))
      ),
      ...todaySheets.flatMap((sheet) =>
        ofTheLook.flatMap((page) => reaches(read(sheet), read(page)))
      ),
    ];
    expect(Object.keys(MEANT).filter((name) => !all.includes(name))).toEqual(
      []
    );
  });
});
