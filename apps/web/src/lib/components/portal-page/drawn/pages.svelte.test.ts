/**
 * Every drawn sales page while it is open: when its drawing starts, and when
 * it is only told that something is new. The drawings are stand-ins here.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PORTALS } from '$lib/portals/sales/__fixtures__/portals';
import { portalDocumentOf } from '$lib/portals/sales/document';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import Around from './around/Around.svelte';
import Between from './between/Between.svelte';
import { MARROW } from './brand';
import Gathering from './gathering/Gathering.svelte';
import Light from './light/Light.svelte';
import type { DrawnPageProps } from './props';
import Through from './through/Through.svelte';
import Touch from './touch/Touch.svelte';

const picture = vi.hoisted(() => ({
  start: vi.fn(),
  refresh: vi.fn(),
  destroy: vi.fn(),
}));
const drawing = vi.hoisted(() => (...given: unknown[]) => {
  picture.start(...given);
  return { refresh: picture.refresh, destroy: picture.destroy };
});
vi.mock('./touch/touch', () => ({ startTouch: drawing }));
vi.mock('./gathering/gathering', () => ({ startGathering: drawing }));
vi.mock('./around/around', () => ({ startAround: drawing }));
vi.mock('./light/light', () => ({ startLight: drawing }));
vi.mock('./between/between', () => ({ startBetween: drawing }));
vi.mock('./through/through', () => ({ startThrough: drawing }));

const PAGES: [string, Component<DrawnPageProps>][] = [
  ['touch', Touch],
  ['gathering', Gathering],
  ['around', Around],
  ['light', Light],
  ['between', Between],
  ['through', Through],
];

let page: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  for (const spy of Object.values(picture)) spy.mockReset();
});
afterEach(() => {
  if (page) unmount(page);
  page = null;
});

/** What they draw before any stage is written: the first doorway, and the line that is you. */
const OPENS_EMPTY = ['through', 'gathering'];

describe.each(PAGES)('%s', (name, Page) => {
  function open(state: keyof typeof PORTALS) {
    const props: DrawnPageProps = $state({
      doc: portalDocumentOf(PORTALS[state]),
      brand: MARROW,
      signedIn: false,
      links: { home: '/', signIn: '/', you: '/', portals: '/', checkout: '/c' },
      guideImage: null,
      film: null,
    });
    page = mount(Page, { target: document.body, props });
    flushSync();
    return props;
  }

  it('starts once, however often the same portal is read again', () => {
    const props = open('full');
    expect(picture.start).toHaveBeenCalledOnce();
    expect(picture.refresh).not.toHaveBeenCalled();
    for (let i = 1; i <= 3; i++) {
      props.doc = portalDocumentOf(structuredClone(PORTALS.full));
      flushSync();
      expect(picture.refresh).toHaveBeenCalledTimes(i);
    }
    expect(picture.start).toHaveBeenCalledOnce();
    expect(picture.destroy).not.toHaveBeenCalled();
  });

  it('is told when the guide’s photograph has come', () => {
    const props = open('full');
    props.guideImage = '/guide.webp';
    flushSync();
    expect(picture.refresh).toHaveBeenCalledOnce();
  });

  it('draws a portal with no stages only if it can, and starts once whenever it does', () => {
    const props = open('empty');
    expect(picture.start).toHaveBeenCalledTimes(
      OPENS_EMPTY.includes(name) ? 1 : 0
    );
    props.doc = portalDocumentOf(PORTALS.full);
    flushSync();
    expect(picture.start).toHaveBeenCalledOnce();
  });

  it('lets go when the last stage is gone, and is not asked to read what is left', () => {
    const props = open('full');
    props.doc = portalDocumentOf(PORTALS.empty);
    flushSync();
    const stays = OPENS_EMPTY.includes(name) ? 1 : 0;
    expect(picture.destroy).toHaveBeenCalledTimes(1 - stays);
    expect(picture.refresh).toHaveBeenCalledTimes(stays);
  });

  it('keeps the way to pay somebody picked: marked, on the button and sent', () => {
    const props = open('full');
    const chosen = () => {
      const form = document.querySelector('form');
      return {
        button: form?.querySelector('[type=submit]')?.textContent?.trim(),
        sends: new FormData(form ?? undefined).getAll('offer'),
      };
    };
    expect(chosen()).toEqual({
      button: 'Join for £4.99 a month',
      sends: ['tier:t1'],
    });
    document.querySelector<HTMLInputElement>('[value=purchase]')?.click();
    flushSync();
    const theirs = { button: 'Begin for £898', sends: ['purchase'] };
    expect(chosen()).toEqual(theirs);
    props.doc = portalDocumentOf(structuredClone(PORTALS.full));
    flushSync();
    expect(chosen()).toEqual(theirs);
  });

  it('says which part the reader is in, for the maker beside it', () => {
    open('full');
    // However a page hands it over, there is one thing its drawing tells it.
    const tell = picture.start.mock.calls[0]
      .flatMap((given) =>
        typeof given === 'object' && given && 'at' in given
          ? [given.at]
          : [given]
      )
      .find((given) => typeof given === 'function');
    tell('guide');
    flushSync();
    expect(document.querySelector('[data-here]')).toHaveProperty(
      'dataset.here',
      'guide'
    );
  });

  it('lets go when the page is left', () => {
    open('full');
    if (page) unmount(page);
    page = null;
    flushSync();
    expect(picture.destroy).toHaveBeenCalledOnce();
  });
});
