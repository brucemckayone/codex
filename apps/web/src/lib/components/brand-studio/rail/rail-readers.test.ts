/**
 * Every studio control has a reader (Codex-4mxee.12; the owner, 2026-12-17,
 * on the three controls nothing read: "Remove them now").
 *
 * A control writes a setting; a page outside the studio must read it, or the
 * control changes nothing anyone sees. Each control names its reader here:
 * the file that reads what it writes, and the read, which must still be in
 * that file (comments stripped). The reader must be outside the editor (the
 * editor reading its own setting back does not count) and live: a route
 * file, or a file another source file imports. So a new control fails here
 * until it names a reader, and a reader that is taken away fails here too.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type RailControlId, railGroups } from './rail-model';

const SRC = join(__dirname, '..', '..', '..', '..');
const LAYOUT = 'routes/_org/[slug]/+layout.svelte';

interface Reader {
  /** From apps/web/src. */
  file: string;
  reads: RegExp;
}

const READERS: Partial<Record<RailControlId, readonly Reader[]>> = {
  colours: [{ file: LAYOUT, reads: /'--brand-color': brandPrimary/ }],
  shape: [
    { file: LAYOUT, reads: /'--brand-radius': brandRadius/ },
    { file: LAYOUT, reads: /'--brand-density': brandDensity/ },
  ],
  typography: [{ file: LAYOUT, reads: /'--brand-font-heading':/ }],
  logo: [
    { file: 'lib/components/front/Front.svelte', reads: /front\.org\.logoUrl/ },
  ],
  'hero-text': [{ file: 'lib/front/front-page.ts', reads: /org\.description/ }],
  'hero-effects': [
    {
      file: 'lib/page-builder/org-grounds.ts',
      reads: /overrides\['shader-preset'\]/,
    },
  ],
  'hero-film': [{ file: 'lib/front/front-page.ts', reads: /org\.introFilm/ }],
  cards: [{ file: LAYOUT, reads: /resolveCardStyle\(cardOverrides\)/ }],
  front: [
    { file: 'lib/front/front-page.ts', reads: /readFront\(org\.front\)/ },
  ],
  look: [{ file: 'lib/look/pages.ts', reads: /lookOf\(org\)/ }],
};

/**
 * Controls the owner kept while nothing reads them, each with why. Hero
 * colours writes nine `--brand-hero-*` tokens that the old landing's hero and
 * the Showreel read; both are gone. The owner kept it (2026-12-17, "Keep Hero
 * text, Effects, Film and Colours"), and it is raised again.
 */
const KEPT_WITHOUT_READER: Partial<Record<RailControlId, string>> = {
  'hero-colours':
    'kept by the owner 2026-12-17; its readers went with the old hero',
};

/** The editor's own files: a read here is the editor reading itself back. */
const EDITOR = [
  'lib/brand-editor/',
  'lib/components/brand-editor/',
  'lib/components/brand-studio/',
  'routes/_org/[slug]/studio/',
];

function codeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === '__tests__' || entry.name === 'paraglide'
        ? []
        : codeFiles(path);
    }
    return /\.(svelte|ts)$/.test(entry.name) &&
      !/\.(test|spec)\.ts$/.test(entry.name)
      ? [path]
      : [];
  });
}

const withoutComments = (code: string) =>
  code
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const SOURCES = codeFiles(SRC).map((path) => ({
  file: relative(SRC, path),
  code: readFileSync(path, 'utf8'),
}));

/** A route file, or one another source file imports. */
function isLive(file: string): boolean {
  if (/\/\+(page|layout)(\.server)?\.(svelte|ts)$/.test(file)) return true;
  const name = basename(file).replace(/\.ts$/, '');
  const from = new RegExp(
    `from\\s+['"][^'"]*/${name.replace(/[.$[\]]/g, '\\$&')}['"]`
  );
  return SOURCES.some((s) => s.file !== file && from.test(s.code));
}

// Every control any org can be offered.
const CONTROLS = railGroups(true).flatMap((group) =>
  group.controls.map((control) => control.id)
);

describe('every studio control has a reader', () => {
  it.each(CONTROLS)('%s names its reader', (id) => {
    expect(
      READERS[id] ?? KEPT_WITHOUT_READER[id],
      `${id}: nothing outside the studio reads what it writes`
    ).toBeDefined();
  });

  it('names no control the rail does not have', () => {
    const named = [
      ...Object.keys(READERS),
      ...Object.keys(KEPT_WITHOUT_READER),
    ];
    expect(
      named.filter((id) => !CONTROLS.includes(id as RailControlId))
    ).toEqual([]);
  });

  const readers = Object.entries(READERS).flatMap(([id, list]) =>
    (list ?? []).map((reader) => ({ id, ...reader }))
  );

  it.each(readers)('$id: $file reads it, and is live', ({ file, reads }) => {
    expect(
      EDITOR.some((dir) => file.startsWith(dir)),
      `${file} is the editor's own`
    ).toBe(false);
    expect(existsSync(join(SRC, file)), `${file} is gone`).toBe(true);
    expect(withoutComments(readFileSync(join(SRC, file), 'utf8'))).toMatch(
      reads
    );
    expect(isLive(file), `${file} is not a route and nothing imports it`).toBe(
      true
    );
  });
});
