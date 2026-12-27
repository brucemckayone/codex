/**
 * Every `<img>` that draws a stored still chooses the file for its slot
 * (Codex-kk9nv.1-.3): a `srcset` the browser picks from, or a size helper on
 * its `src`. A raw `src` draws whichever file the row happens to store, which
 * was an 800px file in an 80px tile and a 200px file across a phone. The
 * likeliest way back to that is a NEW image, so this is a census of every
 * `<img>` with a dynamic `src`, not a test of the ones fixed today.
 *
 * Comments are stripped before the search, so a commented-out `srcset` does
 * not count. A `srcset` needs its `sizes`: without one the browser assumes the
 * image is as wide as the viewport, which is the regression itself.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..', '..');

/** A `src` that picks its own file. */
const SIZE_HELPER = /\b(getThumbnailUrl|getShareImage|resolvePageImageUrl)\(/;

/** A logo is stored as uploaded, one file with no sizes (owner: "Leave logos out"). */
const LOGO = /\blogoUrl\b/;

/**
 * A declaration in another file: the code that makes the value the markup
 * draws (the held page's picture is read at the press, before it is drawn).
 */
interface DeclaredIn {
  in: string;
  is: RegExp;
}

/** Your saved picture on You, sized by the module that edits it. */
const YOUR_PICTURE: DeclaredIn = {
  in: 'lib/you/edit-profile.svelte.ts',
  is: /const saved = \$derived\.by\([^;]*;\s*return image \? getThumbnailUrl\(image, 'md'\) : null;/,
};

/** The guide’s photograph on a drawn sales page, sized where the page is handed it. */
const GUIDE_ON_A_DRAWN_PAGE: DeclaredIn = {
  in: 'lib/components/portal-page/drawn/SalesPage.svelte',
  is: /const guideImage = \$derived\(guideFrom \? getThumbnailUrl\(guideFrom, 'lg'\)/,
};

/**
 * `src` values the file sizes where it declares them. Each names the
 * declaration that does it, which must still be in the file (or in the file
 * it names): a value put back to the raw URL fails here, not only a value
 * that is renamed.
 */
const SIZED_AT_DECLARATION: Record<
  string,
  Record<string, (RegExp | DeclaredIn)[]>
> = {
  'lib/components/ui/Avatar/AvatarImage.svelte': {
    src: [
      /const src = \$derived\([^;]*getThumbnailUrl\(restProps\.src, 'sm'\)/,
    ],
  },
  'lib/components/layout/StudioSidebar/StudioSidebar.svelte': {
    brandImageUrl: [
      /const brandImageUrl = \$derived\([^;]*getThumbnailUrl\(brand\.imageUrl, 'sm'\)/,
    ],
  },
  'lib/components/page-builder/editor/ImageField.svelte': {
    thumb: [
      /const thumb = \$derived\([^;]*\bthumbUrl\)/,
      /const thumbUrl = \$derived\([^;]*resolvePageImageUrl\(ref, 'sm'/,
    ],
  },
  'lib/components/page-builder/editor/FocalPointField.svelte': {
    src: [/const src = \$derived\(resolvePageImageUrl\(image, 'md'/],
  },
  // A small still of each sales page, shipped with the app: one file each,
  // 480 wide, so there is no other to choose.
  'lib/components/page-builder/editor/SalesPagePicker.svelte': {
    'STILLS[`./sales-page-stills/${page}.webp`]': [
      /const STILLS = import\.meta\.glob<string>\('\.\/sales-page-stills\/\*\.webp'/,
    ],
  },
  // A cover in the portal maker: sized where it is declared, and its red
  // drawings, one file each (as `Engraving.svelte` says).
  'lib/components/studio/portal-maker/about/CoverBox.svelte': {
    shown: [/const shown = \$derived\([^;]*getThumbnailUrl\(address, 'lg'\)/],
    'drawn[ground]': [
      {
        in: 'lib/components/studio/portal-maker/about/WhatItIs.svelte',
        is: /const drawn = \$derived\(coverEngravingAt\(/,
      },
    ],
  },
  // An old page's first picture, while its creator chooses between the two.
  'lib/components/studio/portal-maker/about/FirstPicture.svelte': {
    picture: [/const picture = \$derived\(getThumbnailUrl\(address, 'sm'\)\)/],
  },
  // The same stills, where the portal maker offers the pages.
  'lib/components/studio/portal-maker/page/HowItLooks.svelte': {
    'stillOf(card.id)': [/const STILLS = import\.meta\.glob<string>\(/],
  },
  // One of a few to choose between: those stills, and small ones of its own.
  'lib/components/studio/portal-maker/page/PictureChoice.svelte': {
    'picture.src': [
      {
        in: 'lib/components/studio/portal-maker/page/HowItLooks.svelte',
        is: /const STILLS = import\.meta\.glob<string>\(/,
      },
      {
        in: 'lib/components/studio/portal-maker/page/PageQuestion.svelte',
        is: /const STILLS = import\.meta\.glob<string>\(/,
      },
    ],
  },
  // You's face (Codex-4mxee.10.7), in today's look and in the drawn one: the
  // saved picture is sized where it is declared, in the module both share;
  // while editing, a picture just chosen is its own local file.
  'lib/components/you/YouProfile.svelte': {
    'edit.shown': [YOUR_PICTURE],
  },
  'lib/look/drawn/you/Face.svelte': {
    shown: [
      /const shown = \$derived\(src && src !== failed \? src : null\)/,
      {
        in: 'lib/look/drawn/you/Who.svelte',
        is: /<Face src=\{edit\.shown\} \/>/,
      },
      YOUR_PICTURE,
    ],
  },
  // The peek's waiting picture (Codex-4mxee.9.1) is the pressed card's own:
  // the file the card's srcset and sizes already chose (`currentSrc`), so it
  // shows at once from cache. The page's hero, sized for the sheet, replaces
  // it when the page lands; a srcset here would fetch a second file first.
  'lib/components/piece/PiecePeekHost.svelte': {
    'one.card.image': [/image: card\.querySelector\('img'\)\?\.currentSrc/],
  },
  // The held page's picture (Codex-4mxee.10.18, a desktop card opens into
  // its page) is the pressed card's own, as the peek's: the file the card's
  // srcset and sizes already chose, read at the press (`hold-of.ts`), so the
  // page grows out of the card with its picture at once, from cache. The
  // page's hero replaces it when the page lands; a srcset here would fetch a
  // second file first, and the held hero would stand empty while it came.
  'lib/components/piece/PieceHeld.svelte': {
    'held.image': [
      {
        in: 'lib/piece/hold-of.ts',
        is: /const picture = card\.querySelector\('img\.sc__img'\)/,
      },
      {
        in: 'lib/piece/hold-of.ts',
        is: /image:\s*picture instanceof HTMLImageElement \? picture\.currentSrc/,
      },
    ],
  },
  // The share drawer shows the very file a chat asks for, so that it is made
  // before the link is sent: a srcset would fetch another. Where there is none
  // it is the page's own picture, at the one size of the drawer's card; and
  // with no picture at all the space's mark, one file of the app's.
  'lib/look/drawn/share/Inside.svelte': {
    picture: [
      /\[shared\.share\?\.url, shared\.picture && getThumbnailUrl\(shared\.picture, 'lg'\)\]/,
      /const picture = \$derived\(pictures\[lost\]\)/,
    ],
    MARK: [/import MARK from '\.\.\/art\/mark-288\.webp\?url'/],
  },
  // A portal's red engraving is one file, 960 wide, on paper and in the dark:
  // like a logo, there is no other to choose. The photograph it stands in for
  // until it is made has every size, and its `<img>` has a srcset.
  'lib/look/drawn/parts/Engraving.svelte': {
    paper: [/const paper = \$derived\(ok\(engraving\?\.paper\)\)/],
    dark: [/const dark = \$derived\(ok\(engraving\?\.dark\)\)/],
  },
  // The same two files, shown to the creator in the studio.
  'lib/components/studio/cover-engraving/CoverDrawings.svelte': {
    'drawings[ground]': [
      /const drawings = \$derived\(sellMedia\.coverEngraving\)/,
    ],
  },
  // And the same two on a drawn sales page. The photograph beside it is another
  // `<img>`, with a srcset.
  'lib/components/portal-page/drawn/Cover.svelte': {
    drawing: [
      /const drawn = \$derived\(cover\.drawn\?\.\[on\] \?\? null\)/,
      /const drawing = \$derived\(drawn === lost \? null : drawn\)/,
    ],
  },
  // A maker's face at the top of what they made, sized where it is declared.
  'lib/look/drawn/explore/VisitorMaker.svelte': {
    face: [
      /const face = \$derived\([^;]*getThumbnailUrl\(maker\.avatarUrl, 'sm'\)/,
    ],
  },
  // Somebody who makes things here, beside their words.
  'lib/look/drawn/people/Person.svelte': {
    face: [
      /const face = \$derived\([^;]*getThumbnailUrl\(person\.avatarUrl, 'sm'\)/,
    ],
  },
  // The space's own mark in the sun over the lake, shipped with the look: one
  // file, drawn at the size it is shown.
  'lib/look/drawn/joining/Shell.svelte': {
    MARK: [/import MARK from '\.\.\/art\/mark-288\.webp\?url'/],
  },
  // What plays, small: its still in the dock's ring and on the corner's film,
  // and as wide as the film itself until that has a picture of its own.
  'lib/look/drawn/player/Docked.svelte': {
    src: [/\[getThumbnailUrl\(of\.poster, 'sm'\)\] : \[\] as src/],
  },
  'lib/look/drawn/player/Tile.svelte': {
    src: [
      /\{#each still \? \[still\] : \[\] as src/,
      /const still = \$derived\([^;]*getThumbnailUrl\(piece\.poster, 'sm'\)/,
    ],
  },
  'lib/look/drawn/player/Film.svelte': {
    src: [
      /const still = \$derived\(poster && getThumbnailUrl\(poster, 'xl'\)\)/,
    ],
  },
  // The guide's photograph is drawn on the page, and this `<img>` is the same
  // file for a screen reader. It is sized where the page is handed it; a srcset
  // here would fetch a second file for a picture that is not shown.
  'lib/components/portal-page/drawn/touch/Touch.svelte': {
    guideImage: [GUIDE_ON_A_DRAWN_PAGE],
  },
  'lib/components/portal-page/drawn/gathering/Gathering.svelte': {
    guideImage: [GUIDE_ON_A_DRAWN_PAGE],
  },
  'lib/components/portal-page/drawn/around/Around.svelte': {
    guideImage: [GUIDE_ON_A_DRAWN_PAGE],
  },
  'lib/components/portal-page/drawn/light/Light.svelte': {
    guideImage: [GUIDE_ON_A_DRAWN_PAGE],
  },
  'lib/components/portal-page/drawn/between/Between.svelte': {
    guideImage: [GUIDE_ON_A_DRAWN_PAGE],
  },
};

function svelteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return svelteFiles(path);
    return entry.name.endsWith('.svelte') ? [path] : [];
  });
}

/** Every `.svelte` and `.ts` file a page is built from: no tests, no generated messages. */
function codeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === '__tests__' || entry.name === 'paraglide'
        ? []
        : codeFiles(path);
    }
    const isCode = /\.(svelte|ts)$/.test(entry.name);
    return isCode && !/\.(test|spec)\.ts$/.test(entry.name) ? [path] : [];
  });
}

/** A `<script>` or `<style>` block: its opening tag, tag name, body and close. */
const CODE_BLOCK = /(<(script|style)\b[^>]*>)([\s\S]*?)(<\/\2>)/g;

/** Script without its `/* … *\/` and `//` comments. */
function codeWithoutComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

/**
 * The source without comments: markup comments anywhere, and code comments
 * only where they can be, `/* … *\/` in `<script>` and `<style>`, `//` in
 * `<script>`. In markup both are text: a ` // ` in an alt, or the `/*` in
 * `accept="image/*"`, which would otherwise run to the next `*\/` in the file
 * and hide every `<img>` between them.
 */
function withoutComments(source: string): string {
  return source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(
      CODE_BLOCK,
      (_block, open: string, tag: string, body: string, close: string) => {
        const stripped =
          tag === 'script'
            ? codeWithoutComments(body)
            : body.replace(/\/\*[\s\S]*?\*\//g, '');
        return open + stripped + close;
      }
    );
}

/** The end of the `{…}` expression that opens at `start`. */
function closingBrace(source: string, start: number): number {
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return i;
  }
  return source.length;
}

/** Each `<img …>` tag, read past any `>` inside a `{…}` attribute. */
function imgTags(source: string): string[] {
  const tags: string[] = [];
  const opening = /<img[\s/>]/g;
  for (let match = opening.exec(source); match; match = opening.exec(source)) {
    let end = match.index + 4;
    while (end < source.length && source[end] !== '>') {
      end = source[end] === '{' ? closingBrace(source, end) + 1 : end + 1;
    }
    tags.push(source.slice(match.index, end + 1));
  }
  return tags;
}

/**
 * The `src` expression of a tag: `src={x}`, `{src}`, or a quoted value with a
 * `{…}` in it; null for a fixed `src="…"`.
 */
function srcExpression(tag: string): string | null {
  if (/\s\{src\}/.test(tag)) return 'src';
  const quoted = /\ssrc="([^"]*\{[^"]*)"/.exec(tag)?.[1];
  if (quoted !== undefined) return quoted;
  const open = /\ssrc=\{/.exec(tag);
  if (!open) return null;
  const start = open.index + open[0].length - 1;
  return tag.slice(start + 1, closingBrace(tag, start)).trim();
}

const sources = new Map(
  svelteFiles(SRC).map((path) => [
    relative(SRC, path),
    withoutComments(readFileSync(path, 'utf8')),
  ])
);

const images = [...sources].flatMap(([file, source]) =>
  imgTags(source).flatMap((tag) => {
    const src = srcExpression(tag);
    return src === null ? [] : [{ file, src, tag }];
  })
);

/** A code file's script without its comments, or nothing if it has gone. */
function codeIn(file: string): string {
  const path = join(SRC, file);
  return existsSync(path)
    ? codeWithoutComments(readFileSync(path, 'utf8'))
    : '';
}

/** The declarations that size `src` in `file`, all still present; false if unlisted. */
function sizedAtDeclaration(file: string, src: string): boolean {
  const declarations = SIZED_AT_DECLARATION[file]?.[src];
  const source = sources.get(file) ?? '';
  return (
    declarations?.every((declaration) =>
      declaration instanceof RegExp
        ? declaration.test(source)
        : declaration.is.test(codeIn(declaration.in))
    ) === true
  );
}

function choosesItsFile({
  file,
  src,
  tag,
}: {
  file: string;
  src: string;
  tag: string;
}): boolean {
  const offersSizes =
    /\s(srcset=|\{srcset\})/.test(tag) && /\s(sizes=|\{sizes\})/.test(tag);
  return (
    offersSizes ||
    SIZE_HELPER.test(src) ||
    LOGO.test(src) ||
    sizedAtDeclaration(file, src)
  );
}

describe('every stored still chooses the file for its slot', () => {
  it('finds the images at all (the census is not empty)', () => {
    expect(images.length).toBeGreaterThanOrEqual(50);
  });

  for (const file of new Set(images.map((image) => image.file))) {
    it(file, () => {
      const raw = images
        .filter((image) => image.file === file && !choosesItsFile(image))
        .map((image) => `src={${image.src}}`);
      expect(raw).toEqual([]);
    });
  }

  it('lists no allowlisted src that has gone, so the list cannot go stale', () => {
    for (const [file, sources] of Object.entries(SIZED_AT_DECLARATION)) {
      const found = images.filter((image) => image.file === file);
      for (const src of Object.keys(sources)) {
        expect(found.map((image) => image.src)).toContain(src);
      }
    }
  });
});

/**
 * No `sizes` value uses min(), max() or clamp(). Safari before 26.4 ignores an
 * entry that does, and calc() around one, and falls back to 100vw (WebKit bug
 * 304915): the file for the whole viewport, in every slot (Codex-kk9nv.3).
 * Outside `<style>` blocks, `style` attributes and Dialog.Content's
 * `maxWidth`/`maxHeight`, a CSS math function with a length in it is a `sizes`
 * value in this app, so every one is a failure. That includes the page
 * builder's generators since Codex-sntzy.
 */
describe('no sizes value uses a math function', () => {
  const MATH_FUNCTION = /(?<![.\w$-])(min|max|clamp)\(/g;
  /** A length in the arguments, written out or after a `${…}`, or a `${…}` itself. */
  const LENGTH = /[\d}](r?em|px|[sdl]?v[whib]|vmin|vmax|ch|ex|cq[whib]|%)|\$\{/;

  /** A template literal, with what is written into it. */
  const TEMPLATE = /`(?:\\[\s\S]|\$\{(?:[^{}`]|`[^`]*`)*\}|[^`\\])*`/g;
  /** What only a shader has: the function the graphics card starts it at. */
  const SHADER = /\bvoid\s+main\s*\(/;

  /**
   * The code a `sizes` value can be written in: no styles, no comments. No
   * shader either: its `min(…)` runs on the graphics card, and a number written
   * into it (`${2 * NEAR}`) looks like a length here. Only the shader's own
   * text goes: a `sizes` beside it in the same file is still read. Nor
   * Dialog.Content's `maxWidth="…"` and `maxHeight="…"`: the panel writes
   * them straight into its own `max-width`/`max-height`, so they are CSS
   * lengths, as a `style` attribute is, and never reach an image.
   */
  function sizesCode(source: string, isTs: boolean): string {
    if (isTs) {
      return codeWithoutComments(source).replace(TEMPLATE, (text) =>
        SHADER.test(text) ? '``' : text
      );
    }
    return withoutComments(source)
      .replace(CODE_BLOCK, (block, open: string, tag: string) =>
        tag === 'style' ? open : block
      )
      .replace(/\s(style(:[\w-]+)?|maxWidth|maxHeight)="[^"]*"/g, '');
  }

  /** The `(…)` that opens at `start`, with what it holds. */
  function parenthesised(source: string, start: number): string {
    let depth = 0;
    for (let i = start; i < source.length; i++) {
      if (source[i] === '(') depth++;
      else if (source[i] === ')' && --depth === 0) {
        return source.slice(start, i + 1);
      }
    }
    return source.slice(start);
  }

  /** Each math function in `code` with a length in its arguments. */
  function mathFunctions(code: string): string[] {
    return [...code.matchAll(MATH_FUNCTION)].flatMap((match) => {
      const args = parenthesised(code, match.index + match[0].length - 1);
      return LENGTH.test(args) ? [`${match[1]}${args}`] : [];
    });
  }

  const uses = codeFiles(SRC).flatMap((path) =>
    mathFunctions(
      sizesCode(readFileSync(path, 'utf8'), path.endsWith('.ts'))
    ).map((use) => `${relative(SRC, path)}: ${use}`)
  );

  // The page builder's generators were written like these before
  // Codex-sntzy; the census must still see each one, in script and markup,
  // and pass over a style and a math function with no length in it.
  it('finds the shapes it looks for (the census is not blind)', () => {
    const script = `const s = \`min(\${vw}vw, \${rem}rem)\`, n = Math.min(a, 3);`;
    expect(mathFunctions(sizesCode(script, true))).toEqual([
      `min(\${vw}vw, \${rem}rem)`,
    ]);
    const markup = [
      "<script>const s = 'clamp(16rem, 34vw, 28rem)';</script>",
      '<img sizes="min(100vw, 52rem)" alt="" />',
      '<img sizes={`min(90vw, 40rem)`} alt="" />',
      '<div style="width: min(100%, 4rem)"></div>',
      '<Dialog.Content maxWidth="min(35rem, 90vw)" maxHeight="min(60vh, 40rem)">',
      '<style>a { width: max(1rem, 2vw); }</style>',
    ].join('');
    expect(mathFunctions(sizesCode(markup, false))).toEqual([
      'clamp(16rem, 34vw, 28rem)',
      'min(100vw, 52rem)',
      'min(90vw, 40rem)',
    ]);
  });

  it('passes over a shader, and still reads what stands beside it', () => {
    const shader = `const A = \`\${HEAD}
      void main(){ o = min(a, b/\${2 * NEAR}.); }\`;`;
    const before = `const one = \`min(\${w}px, 60vw)\`;`;
    const after = "const two = 'clamp(16rem, 34vw, 28rem)';";
    expect(mathFunctions(sizesCode(shader, true))).toEqual([]);
    expect(
      mathFunctions(sizesCode([before, shader, after].join('\n'), true))
    ).toEqual([`min(\${w}px, 60vw)`, 'clamp(16rem, 34vw, 28rem)']);
  });

  it('finds none', () => {
    expect(uses).toEqual([]);
  });
});
