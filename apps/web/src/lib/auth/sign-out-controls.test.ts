/**
 * A census (Codex-4mxee.10.9): every sign-out control goes through `signOut`
 * (./sign-out.ts), which clears the origin before it leaves. A control that
 * posts `/logout` itself leaves an org origin holding the person's standing,
 * library and progress after they have signed out.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..');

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

/** Comments out, so a note that quotes the old call is not a finding. */
const withoutComments = (code: string) =>
  code
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/** A post to `/logout`: the form helper, or a form whose action is the route. */
const POSTS_LOGOUT =
  /submitFormPost\(\s*['"`]\/logout['"`]|action\s*=\s*\{?\s*['"`]\/logout['"`]/;

describe('every sign-out control', () => {
  it('goes through signOut: nothing else posts /logout', () => {
    const own = join(SRC, 'lib', 'auth', 'sign-out.ts');
    const found: string[] = [];
    for (const path of codeFiles(SRC)) {
      if (path === own) continue;
      const lines = withoutComments(readFileSync(path, 'utf8')).split('\n');
      lines.forEach((line, i) => {
        if (POSTS_LOGOUT.test(line))
          found.push(`${relative(SRC, path)}:${i + 1}`);
      });
    }
    expect(found).toEqual([]);
  });

  it('finds the forms it looks for, and not a comment', () => {
    expect(POSTS_LOGOUT.test("onclick={() => submitFormPost('/logout')}")).toBe(
      true
    );
    expect(POSTS_LOGOUT.test('<form method="POST" action="/logout">')).toBe(
      true
    );
    expect(POSTS_LOGOUT.test('onclick={signOut}')).toBe(false);
    expect(
      withoutComments("// submitFormPost('/logout')").includes('submitFormPost')
    ).toBe(false);
  });
});
