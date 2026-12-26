/**
 * With no line, Kit leaves the page where it is (Codex-bcc8q): a link that
 * cannot be fetched, Back, and a load that is only run again. Kit 2 gives all
 * three to the browser, whose own page takes the place of ours.
 *
 * The mend is in our Kit patch, so this reads the Kit that is installed. If it
 * fails after an upgrade, turn the connection off, press a link, and see
 * whether the page is still there before this test goes.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const kit = dirname(
  createRequire(import.meta.url).resolve('@sveltejs/kit/package.json')
);
const client = readFileSync(join(kit, 'src/runtime/client/client.js'), 'utf8');

function sourceOf(name: string): string {
  const from = client.indexOf(`async function ${name}(`);
  expect(from, `Kit has no ${name}`).toBeGreaterThan(-1);
  return client
    .slice(from, client.indexOf('\n}\n', from))
    .replace(/\/\/.*$/gm, '');
}

describe('the Kit that is installed', () => {
  it('asks whether there is a line before it gives a page up', () => {
    const source = sourceOf('load_route');
    const asks = source.indexOf('await no_line(error)');
    expect(asks).toBeGreaterThan(-1);
    expect(source.indexOf('return load_root_error_page(')).toBeGreaterThan(
      asks
    );
    expect(source).toContain('await no_line(err)');
  });

  it('takes any answer for a line: a server’s error is its error page, as before', () => {
    expect(sourceOf('no_line')).toContain('error instanceof HttpError');
  });

  it('keeps the page and tells the app which address did not open', () => {
    const source = sourceOf('navigate');
    const stays = source.slice(source.indexOf("type === 'no_line'"));
    expect(stays).toContain('block();');
    expect(stays).toContain("new CustomEvent('codex:no-line'");
    expect(stays.indexOf('return false;')).toBeLessThan(
      stays.indexOf('history.pushState')
    );
  });

  // A browser never asks again for a script it failed to get, so "Try again"
  // went to the error page although the line was back.
  it('asks for no script it cannot get', () => {
    const source = sourceOf('load_route');
    const guard = source.indexOf('if (out_of_reach(loaders))');
    expect(guard).toBeGreaterThan(-1);
    expect(source.indexOf('loader?.[1]().catch')).toBeGreaterThan(guard);
    expect(sourceOf('_preload_code')).toContain('!out_of_reach(');
  });

  it('loads the page anew for a script that did not come, and never on the way in', () => {
    const source = sourceOf('load_route');
    const again = source.indexOf('else if (did_not_come(err))');
    expect(again).toBeGreaterThan(source.indexOf('await no_line(err)'));
    // Behind the hover's own answer: a link only pointed at never opens.
    expect(again).toBeGreaterThan(
      source.lastIndexOf('if (preload_tokens.has(preload))')
    );
    expect(client).toMatch(/const did_not_come = \(error\) =>\s+started &&/);
  });

  it('leaves a page that is only read again as it is', () => {
    const source = sourceOf('_invalidate');
    const stays = source.indexOf("type === 'no_line') return;");
    expect(stays).toBeGreaterThan(-1);
    expect(source.indexOf('root.$set(')).toBeGreaterThan(stays);
  });
});
