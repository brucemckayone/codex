/**
 * The page beside the maker: what it is drawn from, that nothing pressed on it
 * leaves it, and the name written on it. The sales pages themselves are given
 * as markers: they have tests of their own.
 */
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blankPortal } from '$lib/portal-maker/blank';
import type { ShownPortal, ToPage } from '$lib/portal-maker/page-talk';
import { salesInputOf, TODAY } from '$lib/portal-maker/visitor';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const maker = vi.hoisted(() => ({
  hear: (_: object) => {},
  tell: vi.fn(),
  stop: vi.fn(),
  alone: false,
}));
vi.mock('$lib/portal-maker/page-talk', () => ({
  talkToMaker: (hear: (message: object) => void) => {
    maker.hear = hear;
    return maker.alone ? null : maker;
  },
}));
const goto = vi.hoisted(() => vi.fn());
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/state', () => ({
  page: { url: new URL('https://marrow.example/brand-preview/portal') },
}));
/** A page that says its name in an h1, with something of each sort to press. */
const pages = vi.hoisted(() => {
  const given: Record<string, Record<string, unknown>> = {};
  const page =
    (id: string, titleOf: (props: Record<string, never>) => string) =>
    (anchor: Comment, props: Record<string, never>) => {
      given[id] = props;
      const el = document.createElement('div');
      el.dataset.page = id;
      el.innerHTML = `<section data-part="start"><h1></h1></section>
        <section data-part="price"><p>words</p><a href="/checkout">Begin</a><a href="#price">Down</a><button>Play</button></section>`;
      const h1 = el.querySelector('h1') as HTMLElement;
      h1.textContent = titleOf(props);
      anchor.parentNode?.insertBefore(el, anchor);
    };
  return { given, page };
});
vi.mock('$lib/components/portal-page/PortalSalesPage.svelte', () => ({
  default: pages.page('today', (props) => props.title),
}));

import Page from '../+page.svelte';

const Shell = pages.page(
  'drawn',
  (props) => (props.input as { course: { title: string } }).course.title
);
Range.prototype.getClientRects = (() => []) as never;

let component: ReturnType<typeof mount> | null = null;
beforeEach(() => {
  maker.alone = false;
  for (const id of Object.keys(pages.given)) delete pages.given[id];
  vi.clearAllMocks();
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

const open = (page: string) => {
  component = mount(Page, {
    target: document.body,
    props: {
      data: { page, drawn: page === TODAY ? null : { id: page, Shell } },
    } as never,
  });
  flushSync();
};
const portal = (
  page: string,
  over: Partial<ShownPortal> = {}
): ShownPortal => ({
  input: salesInputOf(
    blankPortal('Quiet water'),
    {
      id: 'p',
      orgId: 'o',
      orgName: 'MARROW',
      pictures: {},
      pieces: {},
      memberships: [],
    },
    { page }
  ),
  page,
  world: '',
  guidePicture: null,
  asks: null,
  ...over,
});
const hear = async (message: ToPage) => {
  maker.hear(message);
  for (let i = 0; i < 4; i += 1) await tick();
  flushSync();
};
const drawn = () =>
  document.querySelector<HTMLElement>('[data-page]')?.dataset.page;
const press = (on: string) => {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  document.querySelector(on)?.dispatchEvent(event);
  return event;
};

describe('the page beside', () => {
  it('says that it listens, and draws nothing until it is given a portal', () => {
    open('through');
    expect(maker.tell).toHaveBeenCalledWith({ say: 'ready' });
    expect(drawn()).toBeUndefined();
    expect(
      document.querySelector('meta[name="robots"]')?.getAttribute('content')
    ).toContain('noindex');
  });

  it('is the page the portal uses, as a visitor has it', async () => {
    open('through');
    await hear({
      say: 'show',
      portal: portal('through', { guidePicture: '/g.webp' }),
    });
    expect(drawn()).toBe('drawn');
    expect(document.querySelector('h1')?.textContent).toBe('Quiet water');
    const { signedIn, builder, sellPreview } = pages.given.drawn ?? {};
    expect([signedIn, builder]).toEqual([false, null]);
    expect(await sellPreview).toMatchObject({ guidePictureUrl: '/g.webp' });
    if (component) unmount(component);
    open(TODAY);
    await hear({ say: 'show', portal: portal(TODAY) });
    expect(drawn()).toBe('today');
    expect(goto).not.toHaveBeenCalled();
  });

  it('goes to another page when the portal uses another', async () => {
    open('through');
    await hear({ say: 'show', portal: portal('touch') });
    expect(goto).toHaveBeenCalledWith(
      '?page=touch',
      expect.objectContaining({ replaceState: true })
    );
  });

  it('starts afresh in another light, and never for a word', async () => {
    const shownNow = () => document.querySelector('[data-page]');
    open('through');
    await hear({ say: 'show', portal: portal('through', { world: 'water' }) });
    const first = shownNow();
    await hear({
      say: 'show',
      portal: portal('through', { world: 'water', guidePicture: '/g.webp' }),
    });
    expect(shownNow()).toBe(first);
    await hear({ say: 'show', portal: portal('through', { world: 'night' }) });
    expect(shownNow()).not.toBe(first);
    expect(pages.given.drawn?.world).toBe('night');
  });
});

describe('what is pressed', () => {
  it('stays on it and is told, but what plays plays and what is on it is gone to', async () => {
    open('through');
    await hear({ say: 'show', portal: portal('through') });
    maker.tell.mockClear();
    expect(press('a[href="/checkout"]').defaultPrevented).toBe(true);
    expect(maker.tell).toHaveBeenLastCalledWith({
      say: 'pressed',
      part: 'price',
    });
    press('h1');
    expect(maker.tell).toHaveBeenLastCalledWith({
      say: 'pressed',
      part: 'title',
    });
    press('p');
    expect(maker.tell).toHaveBeenLastCalledWith({
      say: 'pressed',
      part: 'price',
    });
    expect(maker.tell).toHaveBeenCalledTimes(3);
    expect(press('button').defaultPrevented).toBe(false);
    expect(press('a[href="#price"]').defaultPrevented).toBe(false);
    expect(maker.tell).toHaveBeenCalledTimes(3);
  });

  it('asks for no other page as a hand passes over its links, and leaves that as it was', () => {
    document.body.dataset.sveltekitPreloadData = 'hover';
    open('through');
    expect(document.body.dataset.sveltekitPreloadData).toBe('off');
    if (component) unmount(component);
    component = null;
    expect(document.body.dataset.sveltekitPreloadData).toBe('hover');
    delete document.body.dataset.sveltekitPreloadData;
  });

  it('is a plain page to somebody who opened it on its own', () => {
    maker.alone = true;
    open('through');
    expect(drawn()).toBeUndefined();
    document.body.appendChild(document.createElement('p'));
    expect(press('p').defaultPrevented).toBe(false);
    expect(maker.tell).not.toHaveBeenCalled();
  });
});

describe('the name, written on it', () => {
  const box = () => document.querySelector('textarea') as HTMLTextAreaElement;
  const naming = (title: string) => {
    const shown = portal('through', { asks: 'What is it called?' });
    return {
      ...shown,
      input: { ...shown.input, course: { ...shown.input.course, title } },
    };
  };

  it('is asked in its own place, and each letter is there before the maker answers', async () => {
    open('through');
    await hear({ say: 'show', portal: naming('') });
    const { input } = pages.given.drawn as { input: ShownPortal['input'] };
    expect(input.course.title).toBe('What is it called?');
    box().value = 'Ash';
    box().dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(maker.tell).toHaveBeenLastCalledWith({ say: 'typed', title: 'Ash' });
    expect(
      (
        pages.given.drawn as typeof pages.given.drawn & {
          input: ShownPortal['input'];
        }
      ).input.course.title
    ).toBe('Ash');
    // The maker's answer to an earlier letter comes late. It takes nothing back.
    await hear({ say: 'show', portal: naming('A') });
    expect(box().value).toBe('Ash');
    box().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    expect(maker.tell).toHaveBeenLastCalledWith({ say: 'done' });
  });

  it('is not there when nothing is asked', async () => {
    open('through');
    await hear({ say: 'show', portal: portal('through') });
    expect(box()).toBeNull();
  });
});

describe('its words, written on it', () => {
  const box = () => document.querySelector('textarea') as HTMLTextAreaElement;
  const words = {
    title: {
      text: 'Quiet water',
      label: 'Its name',
      ask: 'What is it called?',
      limit: 80,
      lines: false,
    },
  };
  const down = (on: string) =>
    document
      .querySelector(on)
      ?.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      );

  it('a press on one writes, and is no press on its part', async () => {
    open('through');
    await hear({ say: 'show', portal: portal('through', { words }) });
    maker.tell.mockClear();
    down('h1');
    expect(document.activeElement).toBe(box());
    expect(maker.tell).toHaveBeenLastCalledWith({
      say: 'writing',
      key: 'title',
      part: 'start',
    });
    expect(press('h1').defaultPrevented).toBe(true);
    expect(maker.tell).toHaveBeenCalledTimes(1);
    box().value = 'Quiet waters';
    box().dispatchEvent(new Event('input', { bubbles: true }));
    expect(maker.tell).toHaveBeenLastCalledWith({
      say: 'wrote',
      key: 'title',
      text: 'Quiet waters',
    });
    press('p');
    expect(maker.tell).toHaveBeenLastCalledWith({
      say: 'pressed',
      part: 'price',
    });
  });

  it('starts again with a page that starts again, which had put it out of reach', async () => {
    open('through');
    await hear({ say: 'show', portal: portal('through', { words }) });
    const first = box();
    await hear({ say: 'show', portal: portal('through', { words }) });
    expect(box()).toBe(first);
    await hear({
      say: 'show',
      portal: portal('through', { words, world: 'night' }),
    });
    expect(box()).not.toBe(first);
    expect(box()).not.toBeNull();
  });
});
