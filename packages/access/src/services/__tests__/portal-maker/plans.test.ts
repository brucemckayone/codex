/**
 * Who can set a monthly or a yearly price from the portal maker: one class, made
 * in one place, and only where the Stripe key is. The one that tests publish with
 * is in the tests, so no setting can turn that one on.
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

it('is made in one place, where the key is asked for', () => {
  const making: string[] = [];
  const giving: string[] = [];
  for (const kind of ['packages', 'workers'])
    for (const { name } of readdirSync(join(ROOT, kind), {
      withFileTypes: true,
    }).filter((entry) => entry.isDirectory()))
      for (const path of sources(join(ROOT, kind, name, 'src'))) {
        const text = readFileSync(path, 'utf8');
        const where = path.slice(ROOT.length);
        if (/new PortalPlanPrices\(/.test(text)) making.push(where);
        if (/new PortalMakerService\(/.test(text)) giving.push(where);
      }
  const registry = 'packages/worker-utils/src/procedure/service-registry.ts';
  expect(making).toEqual([registry]);
  expect(giving).toEqual([registry]);
  const text = readFileSync(join(ROOT, registry), 'utf8');
  expect(text.match(/\bplans: [^\n]*\n[^\n]*/g)).toEqual([
    'plans: env.STRIPE_SECRET_KEY\n            ? new PortalPlanPrices({',
  ]);
});
