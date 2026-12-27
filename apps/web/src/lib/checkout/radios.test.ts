// @vitest-environment node

/**
 * A choice made before a page's scripts are there is kept. A visitor's page is
 * read and pressed as the server sent it, and a page loaded again comes with
 * what was pressed put back by the browser. A radio that says `checked={…}` is
 * written over as the page is taken over, and the choice is lost: which way to
 * pay, which plan. `bind:group` sees that what stands there is not what the
 * server sent, and keeps it.
 *
 * Read from the disk, so a page that is added is asked too. The studio and the
 * dialogs are not: the server never draws them.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const SRC = `${import.meta.dirname}/../../`;
/** What the server draws for a visitor. */
const DRAWN = [
  'lib/checkout',
  'lib/components/portal-page',
  'lib/look',
  'routes/(auth)',
  'routes/(platform)',
  'routes/_creators',
  'routes/_org/[slug]/(space)',
];
/** Still to be mended. A line goes out with its mend: the test fails if it is left here. */
const WAITING = [
  'lib/look/drawn/pages/PortalCheckout.svelte',
  'lib/look/drawn/plans/Heart.svelte',
  'lib/look/drawn/plans/Prices.svelte',
  'routes/_org/[slug]/(space)/journeys/[journeySlug]/checkout/+page.svelte',
];

/** Each `<input type="radio">` as it is written. An arrow in it (`() => …`) does not end it. */
const radiosIn = (text: string): string[] =>
  (text.match(/<input\b(?:=>|[^>])*>/g) ?? []).filter((one) =>
    /\btype="radio"/.test(one)
  );
const kept = (radio: string): boolean =>
  /\bbind:group=\{/.test(radio) && !/\s(?:checked\b|\{checked\})/.test(radio);

const files = DRAWN.flatMap((folder) =>
  readdirSync(SRC + folder, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.svelte'))
    .map((path) => `${folder}/${path}`)
)
  .map((path) => ({
    path,
    radios: radiosIn(readFileSync(SRC + path, 'utf8')),
  }))
  .filter(({ radios }) => radios.length);

it('knows a radio that is kept from one that is not', () => {
  const [bound, written, both] = radiosIn(
    `<input type="radio" value="a" bind:group={ways.id} />
     <input
       type="radio"
       checked={one === way}
       onchange={() => (picked = one.id)}
     />
     <input type="text" checked />
     <input type="radio" bind:group={() => id, (to) => choose(to)} {checked}>`
  );
  expect([bound, written, both].map((one) => kept(one ?? ''))).toEqual([
    true,
    false,
    false,
  ]);
});

it('finds the pages that have a choice', () => {
  expect(files.length).toBeGreaterThan(8);
});

it.each(files)('keeps a choice made early: $path', ({ path, radios }) => {
  expect(radios.every(kept)).toBe(!WAITING.includes(path));
});

it('waits for nothing that is not there', () => {
  expect(files.map(({ path }) => path)).toEqual(
    expect.arrayContaining(WAITING)
  );
});
