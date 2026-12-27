/**
 * Nobody sets a monthly or a yearly price from the portal maker yet. The one
 * that tests publish with is in the tests: nothing that is shipped has another,
 * so no setting can turn one on.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const ROOT = new URL('../../../../../../', import.meta.url).pathname;

/** Every source file that is shipped. */
function* sources(folder: string): Generator<string> {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (/^(__tests__|node_modules|dist|\.svelte-kit)$/.test(entry.name))
      continue;
    const path = join(folder, entry.name);
    if (entry.isDirectory()) yield* sources(path);
    else if (/\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name))
      yield path;
  }
}

it('nothing that is shipped can set one', () => {
  const naming: string[] = [];
  const giving: string[] = [];
  for (const kind of ['packages', 'workers'])
    for (const { name } of readdirSync(join(ROOT, kind), {
      withFileTypes: true,
    }).filter((entry) => entry.isDirectory()))
      for (const path of sources(join(ROOT, kind, name, 'src'))) {
        const text = readFileSync(path, 'utf8');
        const where = path.slice(ROOT.length);
        if (/\bPlanPrices\b/.test(text)) naming.push(where);
        if (/new PortalMakerService\(/.test(text)) giving.push(where);
      }
  // What it would have to do, and who would ask it.
  expect(naming.sort()).toEqual([
    'packages/access/src/services/portal-maker/plans.ts',
    'packages/access/src/services/portal-maker/portal-maker-service.ts',
  ]);
  expect(giving).toEqual([
    'packages/worker-utils/src/procedure/service-registry.ts',
  ]);
  const registry = readFileSync(join(ROOT, giving[0] ?? ''), 'utf8');
  expect(registry.match(/\bplans: [^\n]*/g)).toEqual(['plans: null,']);
});
