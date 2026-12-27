/**
 * The way to pay somebody picked stays picked: before the page's scripts are
 * there, after them, and when the portal is read again.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { hydrate } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { PORTALS } from '$lib/portals/sales/__fixtures__/portals';
import { type DocWay, portalDocumentOf } from '$lib/portals/sales/document';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import Ways from './__fixtures__/Ways.svelte';

const { offer } = portalDocumentOf(PORTALS.full);
const WAYS: DocWay[] = offer.state === 'open' ? offer.ways : [];

/** As Svelte's server writes `Ways.svelte`: the first way is the one marked. */
const served = `<!--[--><form><!--[-->${WAYS.map(
  (one, i) =>
    `<label><input type="radio" name="offer" value="${one.pathId}"${i ? '' : ' checked=""'}/>${one.name}</label>`
).join('')}<!--]--> <button>${WAYS[0]?.button}</button></form><!--]-->`;

let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});

const radios = () => [
  ...document.querySelectorAll<HTMLInputElement>('input[type=radio]'),
];
/** What the page says is chosen, in each of the places it says so. */
async function chosen() {
  await Promise.resolve();
  flushSync();
  const form = document.querySelector('form') ?? undefined;
  return {
    marked: radios().find((one) => one.checked)?.value,
    button: document.querySelector('button')?.textContent,
    sends: new FormData(form).getAll('offer'),
  };
}
const all = (way: DocWay | undefined) => ({
  marked: way?.pathId,
  button: way?.button,
  sends: [way?.pathId],
});

describe('the way to pay', () => {
  it('has some to choose between here', () => {
    expect(WAYS.length).toBeGreaterThan(2);
  });

  it.each(
    WAYS.map((way, i) => [way.name, i] as const)
  )('is the one pressed before the scripts came: %s', async (_, i) => {
    document.body.innerHTML = served;
    const before = radios();
    before[i]?.click();
    app = hydrate(Ways, { target: document.body, props: { ways: WAYS } });
    // The page is taken over, not drawn again: these are the radios they pressed.
    expect(radios()).toEqual(before);
    expect(await chosen()).toEqual(all(WAYS[i]));
    before[1]?.click();
    expect(await chosen()).toEqual(all(WAYS[1]));
  });

  it('is the first until one is picked, and stays theirs when the portal is read again', async () => {
    const props = $state({ ways: WAYS });
    app = mount(Ways, { target: document.body, props });
    expect(await chosen()).toEqual(all(WAYS[0]));
    radios()[2]?.click();
    expect(await chosen()).toEqual(all(WAYS[2]));
    props.ways = structuredClone(WAYS);
    expect(await chosen()).toEqual(all(WAYS[2]));
  });

  it('is the first again when theirs is no longer offered', async () => {
    const props = $state({ ways: WAYS });
    app = mount(Ways, { target: document.body, props });
    radios()[2]?.click();
    expect(await chosen()).toEqual(all(WAYS[2]));
    props.ways = WAYS.filter((_, i) => i !== 2);
    expect(await chosen()).toEqual(all(WAYS[0]));
  });
});

/** Every component of the drawn pages, read from the disk: a page that is added is read too. */
const parts = readdirSync(import.meta.dirname, {
  recursive: true,
  encoding: 'utf8',
})
  .filter((path) => path.endsWith('.svelte'))
  .map((path) => ({
    path,
    radios:
      readFileSync(`${import.meta.dirname}/${path}`, 'utf8').match(
        /<input\b(?:[^>]|=>)*?type="radio"(?:[^>]|=>)*>/g
      ) ?? [],
  }))
  .filter((one) => one.radios.length);

describe('every radio of a drawn page', () => {
  it('is found', () => {
    expect(parts.length).toBeGreaterThan(6);
  });

  it.each(parts)('is bound, so that an early press is kept: $path', ({
    radios,
  }) => {
    for (const radio of radios) {
      expect(radio).toMatch(/\bbind:group=\{/);
      expect(radio).not.toMatch(/\bchecked\b/);
    }
  });
});
