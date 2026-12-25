/**
 * What is open on a page stays open when its loads run again behind it
 * (Codex-1w6d0). A space's search, the phone's You sheet, a piece's peek and
 * the full-screen recording are open while `page.state` says so, and Kit 2's
 * `invalidate` empties it: coming back to the tab shut them.
 *
 * The mend is in our Kit patch, so this reads the Kit that is installed. If it
 * fails after an upgrade: Kit 3 keeps the state only when asked, so every
 * `invalidate(resource)` in the app has to become `invalidate(resource, true)`
 * before this test goes.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const kit = dirname(
  createRequire(import.meta.url).resolve('@sveltejs/kit/package.json')
);
const client = readFileSync(join(kit, 'src/runtime/client/client.js'), 'utf8');

/** One function's source, with its comments out: they say what it used to do. */
function sourceOf(name: string): string {
  const from = client.indexOf(`function ${name}(`);
  expect(from, `Kit has no ${name}`).toBeGreaterThan(-1);
  return client
    .slice(from, client.indexOf('\n}\n', from))
    .replace(/\/\/.*$/gm, '');
}

describe('the Kit that is installed', () => {
  it('keeps the page’s state through an invalidate', () => {
    expect(sourceOf('invalidate')).toContain('return _invalidate(true, false)');
  });

  it('keeps it as it is once the loads are in, not as it was when they began', () => {
    const source = sourceOf('_invalidate');
    const waits = source.indexOf('await load_route(');
    const keeps = source.indexOf('.page.state = page.state;');
    expect(waits).toBeGreaterThan(-1);
    expect(keeps).toBeGreaterThan(waits);
    expect(source).not.toContain('prev_state');
  });
});
