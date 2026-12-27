/**
 * "What it is": each thing on it reaches the draft, by the one door that can be
 * undone, and the address, which is no part of the draft, by its own.
 */
import type { PortalDoc } from '@codex/shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const film = vi.hoisted(() => ({ props: {} as Record<string, never> }));
vi.mock(
  '$lib/components/studio/media-library/MediaPickerDialog.svelte',
  () => ({
    default: (_: Comment, props: Record<string, never>) => {
      film.props = props;
    },
  })
);

import { blankPortal } from '$lib/portal-maker/blank';
import { createDesk } from '$lib/portal-maker/desk.svelte';
import WhatItIs from './WhatItIs.svelte';

let component: (ReturnType<typeof mount> & { focus(on: string): void }) | null =
  null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

type Answer = { ok: true } | { ok: false; message?: string };
const COVER = 'http://cdn/courses/c1/cover/1600x1000-547c8414/md.webp';
function show(
  doc: Partial<PortalDoc> = {},
  over: Record<string, unknown> = {},
  work: Record<string, unknown> = {}
) {
  const desk = createDesk<PortalDoc>({
    doc: { ...blankPortal('Ash'), ...doc },
    rev: 1,
    send: async (rev) => ({ ok: true, rev: rev + 1 }),
  });
  const cover = {
    step: null,
    trouble: null,
    picked: null,
    fresh: false,
    choose: vi.fn(),
    draw: vi.fn(),
    takeOff: vi.fn(),
    dispose: vi.fn(),
    ...work,
  };
  const props = $state({
    desk,
    cover,
    portal: { slug: 'ash', pageUp: false },
    address: null as string | null,
    before: 'marrow.example/journeys/',
    draws: true,
    changeAddress: vi.fn(async (slug: string): Promise<Answer> => {
      props.portal.slug = slug;
      return { ok: true };
    }),
    copyAddress: vi.fn(async () => true),
    ...over,
  });
  component = mount(WhatItIs, {
    target: document.body,
    props: props as never,
  }) as never;
  flushSync();
  return { desk, cover, props };
}
const boxes = () => [...document.querySelectorAll('textarea')];
const labelled = (label: string) => {
  const own = [...document.querySelectorAll('label')].find(
    (l) => l.textContent === label
  );
  return document.getElementById(own?.htmlFor ?? '') as HTMLTextAreaElement;
};
const type = (box: HTMLTextAreaElement | HTMLInputElement, words: string) => {
  box.value = words;
  box.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
};
const button = (words: string) =>
  [...document.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(words)
  );
const text = () => document.body.textContent ?? '';
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  flushSync();
};

describe('its words', () => {
  it('are written into the draft, and one undo takes back a sentence', () => {
    const { desk } = show();
    type(labelled('What it is, in a line'), 'T');
    type(labelled('What it is, in a line'), 'Ten nights.');
    expect(desk.doc.line).toBe('Ten nights.');
    desk.undo();
    flushSync();
    expect(labelled('What it is, in a line').value).toBe('');
    expect(desk.doc.title).toBe('Ash');
  });

  it('say how much room is left only near its end, and keep a longer one whole', () => {
    show({ line: 'x'.repeat(100) });
    expect(text()).not.toContain('left');
    type(labelled('What it is, in a line'), 'x'.repeat(130));
    expect(text()).toContain('10 left');
    if (component) unmount(component);
    document.body.innerHTML = '';
    show({ line: 'x'.repeat(150) });
    const box = labelled('What it is, in a line');
    expect(box.value).toHaveLength(150);
    expect(box.maxLength).toBe(150);
    expect(text()).toContain('10 too long');
    type(box, 'x'.repeat(145));
    expect(box.maxLength).toBe(145);
  });

  it('that are ours say so until one letter is the creator’s, and can be taken off', () => {
    const { desk } = show({ line: 'A guided path.', ours: ['A guided path.'] });
    expect(text()).toContain('Our words, until you write yours.');
    type(labelled('What it is, in a line'), 'A guided path');
    expect(text()).not.toContain('Our words');
    desk.undo();
    flushSync();
    button('Take them off')?.click();
    flushSync();
    expect(desk.doc.line).toBe('');
    expect(text()).not.toContain('Our words');
  });

  it('take the cursor when the page beside is pressed there', () => {
    show();
    component?.focus('line');
    expect(document.activeElement).toBe(labelled('What it is, in a line'));
    component?.focus('title');
    expect(document.activeElement).toBe(boxes()[0]);
  });
});

describe('its picture', () => {
  it('is asked for, and what was picked is handed on, also the same file twice', () => {
    const { cover } = show();
    expect(button('Choose a picture')).toBeDefined();
    const input = document.querySelector(
      'input[type=file]'
    ) as HTMLInputElement;
    const file = new File(['x'], 'a.jpg');
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(cover.choose).toHaveBeenCalledWith(file);
    expect(input.value).toBe('');
  });

  it('stands beside its two drawings, and offers to make them where there are none', () => {
    show(
      { cover: { key: 'k', w: 1600, h: 1000, drawn: 'ink1-547c8414' } },
      { address: COVER }
    );
    expect(document.querySelectorAll('figure')).toHaveLength(3);
    expect(
      document.querySelector('img[alt="The cover, drawn in red on paper"]')
    ).not.toBeNull();
    expect(button('Draw it')).toBeUndefined();
    if (component) unmount(component);
    document.body.innerHTML = '';
    const { cover } = show(
      { cover: { key: 'k', w: 1600, h: 1000, drawn: null } },
      { address: COVER }
    );
    button('Draw it')?.click();
    expect(cover.draw).toHaveBeenCalled();
  });

  it('is alone where the space’s pages show no drawings, and no word is said of any', () => {
    show(
      { cover: { key: 'k', w: 1, h: 1, drawn: null } },
      { address: COVER, draws: false }
    );
    expect(document.querySelectorAll('figure')).toHaveLength(1);
    expect(text()).not.toContain('rawn');
    expect(button('Draw it')).toBeUndefined();
  });

  it('says what is happening to it, and why it could not', () => {
    show({}, { address: null }, { step: 'drawing', picked: 'blob:1' });
    expect(document.querySelector('.cover__status')?.textContent).toContain(
      'carry on meanwhile'
    );
    expect(document.querySelector('img')?.getAttribute('src')).toBe('blob:1');
    if (component) unmount(component);
    document.body.innerHTML = '';
    show({}, {}, { trouble: { why: 'unsent' } });
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'could not be kept'
    );
  });

  it('is taken off, and the cursor stays where it can be chosen again', () => {
    const { cover } = show(
      { cover: { key: 'k', w: 1, h: 1, drawn: null } },
      { address: COVER }
    );
    button('Take it off')?.click();
    expect(cover.takeOff).toHaveBeenCalled();
    expect(document.activeElement).toBe(document.querySelector('.cover__own'));
  });
});

describe('its film', () => {
  it('is chosen and taken off through the draft', () => {
    const { desk } = show();
    const props = film.props as unknown as {
      onchange(id: string | null): void;
      mediaTypes: string[];
    };
    expect(props.mediaTypes).toEqual(['video']);
    props.onchange('f1');
    expect(desk.doc.film).toBe('f1');
    desk.undo();
    expect(desk.doc.film).toBeNull();
  });
});

describe('its address', () => {
  const box = () =>
    document.querySelector(
      '[aria-label="The end of its address"]'
    ) as HTMLInputElement;

  it('changes only when it is asked to, and never the draft', async () => {
    const { desk, props } = show();
    type(box(), 'Quiet Water');
    expect(box().value).toBe('quiet-water');
    expect(props.changeAddress).not.toHaveBeenCalled();
    button('Use this address')?.click();
    await settle();
    expect(props.changeAddress).toHaveBeenCalledWith('quiet-water');
    expect(text()).toContain('This is its address now.');
    expect(button('Use this address')).toBeUndefined();
    expect(desk.canUndo).toBe(false);
  });

  it('that is taken says so, and the old one can be kept', async () => {
    show(
      {},
      {
        changeAddress: async () => ({
          ok: false,
          message: 'Another portal has it.',
        }),
      }
    );
    type(box(), 'taken');
    button('Use this address')?.click();
    await settle();
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(
      'Another portal has it.'
    );
    expect(box().value).toBe('taken');
    button('Keep the old one')?.click();
    flushSync();
    expect(box().value).toBe('ash');
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it('is never nothing', async () => {
    const { props } = show();
    type(box(), '🜂');
    button('Use this address')?.click();
    await settle();
    expect(props.changeAddress).not.toHaveBeenCalled();
    expect(text()).toContain('at least one letter');
  });

  it('says what a change means for visitors, only once there may be some', () => {
    show();
    expect(text()).not.toContain('for visitors too');
    if (component) unmount(component);
    document.body.innerHTML = '';
    show({}, { portal: { slug: 'ash', pageUp: true } });
    expect(text()).toContain('The old address leads on to the new one.');
  });
});

describe('in a search', () => {
  it('shows its own name and line until others are written, and stays open when they go', () => {
    const { desk } = show({
      line: 'Ten nights.',
      searchWords: { title: 'Sleep', line: '' },
    });
    const details = document.querySelector('details') as HTMLDetailsElement;
    expect(details.open).toBe(true);
    expect(labelled('The words under it').placeholder).toBe('Ten nights.');
    type(labelled('Its name in a search'), '');
    expect(desk.doc.searchWords.title).toBe('');
    expect(details.open).toBe(true);
  });
});

describe('an old page’s first picture', () => {
  const FIRST = { key: 'old', w: 1200, h: 800 };
  const COVER = { key: 'k', w: 10, h: 10, drawn: null };
  const ask = () => document.querySelector('.first');
  const say = () => ask()?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const pick = (words: string) => {
    [...(ask()?.querySelectorAll('button') ?? [])]
      .find((b) => b.textContent?.trim() === words)
      ?.click();
    flushSync();
  };
  const over = { page: 'today', first: '/cdn/old/md.webp' };

  it('is asked about only while there is one', () => {
    show({}, over);
    expect(ask()).toBeNull();
  });

  it('or the one above: a press chooses, and one undo asks again', () => {
    const { desk } = show({ firstPicture: FIRST, cover: COVER }, over);
    expect(say()).toContain('and not with the one above');
    pick('Use the one above');
    expect([desk.doc.firstPicture, desk.doc.cover]).toEqual([null, COVER]);
    expect(ask()).toBeNull();
    desk.undo();
    flushSync();
    expect(ask()).not.toBeNull();
  });

  it('is said to be from before where the page doesn’t show it', () => {
    const takeFirst = vi.fn();
    show({ firstPicture: FIRST }, { ...over, page: 'through' }, { takeFirst });
    expect(say()).toContain('The page it has now doesn’t show it');
    pick('Use this one');
    expect(takeFirst).toHaveBeenCalledTimes(1);
  });
});
