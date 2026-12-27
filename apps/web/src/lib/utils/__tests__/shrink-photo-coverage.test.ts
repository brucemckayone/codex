/**
 * Every file input that uploads a still must shrink the photo first
 * (Codex-kk9nv.12). The server refuses anything over `MAX_IMAGE_PIXELS`, so an
 * input that skips `shrink-photo` turns every phone photo into an error. The
 * likeliest way back to that is a NEW upload input, so this is a census of
 * all of them, not a test of the eight wired today.
 *
 * Comments are stripped before the search, so a commented-out handler does
 * not count as wired.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..', '..');

/** File inputs that never carry a still the server decodes, and why. */
const NOT_A_STILL: Record<string, string> = {
  'lib/components/studio/LogoUpload.svelte':
    'a logo is stored as uploaded and never decoded (owner: "Leave logos out")',
  'lib/components/studio/MediaUpload.svelte':
    'video and audio, which the transcoder handles',
  'lib/components/studio/media-library/MediaPickerDialog.svelte':
    'video and audio only (mediaFileAccept), handed to the upload queue and the transcoder',
  'lib/components/studio/portal-maker/path/Chooser.svelte':
    'video and audio only, handed to the upload queue and the transcoder',
  'routes/shader-gallery/+page.svelte': 'an audio file for a dev-only page',
};

/**
 * Modules that take a picked photo for whichever component draws the input,
 * and shrink it there. The component must make one and hand its input's
 * `change` to it (`wired`); the module is held to the call itself, below.
 */
const SHRINKS_FOR_IT: Record<string, { wired: RegExp[]; call: RegExp }> = {
  // You's picture, in today's look and in the drawn one.
  'lib/you/edit-profile.svelte.ts': {
    wired: [
      /\bimport \{[^}]*\bcreateProfileEdit\b[^}]*\} from '\$lib\/you\/edit-profile\.svelte'/,
      /\bconst edit = createProfileEdit\(/,
      /\bonchange=\{edit\.picked\}/,
    ],
    call: /\basync function picked\([^)]*\) \{[\s\S]*?\bconst file = await shrinkPhotoInput\(input\);[\s\S]*?\bURL\.createObjectURL\(file\)/,
  },
  // A portal's own picture, in the portal maker.
  'lib/portal-maker/cover.svelte.ts': {
    wired: [
      /\bimport type \{ CoverWork \} from '\$lib\/portal-maker\/cover\.svelte'/,
      /\bif \(file\) void work\.choose\(file\)/,
      /\bonchange=\{pick\}/,
    ],
    call: /\boptions\.shrink \?\? shrinkPhoto;[\s\S]*?\bconst small = await shrink\(file\);[\s\S]*?\.keepPicture\(small, 'cover'\)/,
  },
  // Its stages' and its guide's. Whoever draws the box hands on what was picked.
  'lib/portal-maker/stage-pictures.svelte.ts': {
    wired: [
      /\bonchoose: \(file: File\) => void/,
      /\bif \(file\) onchoose\(file\)/,
      /\bonchange=\{pick\}/,
    ],
    call: /\boptions\.shrink \?\? shrinkPhoto;[\s\S]*?\bawait shrink\(file\)\s*\.then\(\(small\) =>[\s\S]*?\.keepPicture\(small, 'guide'\)[\s\S]*?\.keepPicture\(small, 'stage', stage\)/,
  },
};

const shrinksThroughAModule = (source: string): boolean =>
  Object.values(SHRINKS_FOR_IT).some(({ wired }) =>
    wired.every((part) => part.test(source))
  );

function svelteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return svelteFiles(path);
    return entry.name.endsWith('.svelte') ? [path] : [];
  });
}

function withoutComments(source: string): string {
  return source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const inputs = svelteFiles(SRC)
  .map((path) => ({
    file: relative(SRC, path),
    source: withoutComments(readFileSync(path, 'utf8')),
  }))
  .filter(({ source }) => /type="file"|\.as\('file'\)/.test(source));

describe('every still upload shrinks the photo first', () => {
  it('finds the upload inputs at all (the census is not empty)', () => {
    expect(inputs.length).toBeGreaterThanOrEqual(8);
  });

  for (const { file, source } of inputs) {
    if (file in NOT_A_STILL) continue;
    it(file, () => {
      if (shrinksThroughAModule(source)) return;
      expect(source).toMatch(
        /\bshrinkPhoto(Input|AndSubmit)?\(|\{shrinkPhotoAndSubmit\}/
      );
    });
  }

  for (const [module, { call }] of Object.entries(SHRINKS_FOR_IT)) {
    it(`${module} shrinks what it is handed, and shows that one`, () => {
      expect(withoutComments(readFileSync(join(SRC, module), 'utf8'))).toMatch(
        call
      );
      // And somebody hands it theirs, so the entry cannot go stale.
      expect(inputs.some(({ source }) => shrinksThroughAModule(source))).toBe(
        true
      );
    });
  }

  it('lists no allowlisted file that has gone, so the list cannot go stale', () => {
    const found = new Set(inputs.map(({ file }) => file));
    for (const file of Object.keys(NOT_A_STILL)) expect(found).toContain(file);
  });
});
