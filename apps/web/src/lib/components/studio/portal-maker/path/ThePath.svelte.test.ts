/**
 * The path as its creator works on it, with a real draft and a server that is
 * only stood in for: what is on each stage, how the next one is named, moving
 * by keys, choosing beside it, and a file on its way up.
 */
import type {
  OpenPortal,
  PortalDoc,
  PortalPiece,
  PortalPieceNamed,
} from '@codex/shared-types';
import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$lib/portals/engraving/draw-cover', () => ({ drawCover: vi.fn() }));

import { toaster } from '$lib/components/ui/Toast/toast-store';
import { blankPortal } from '$lib/portal-maker/blank';
import { createMaker, type Maker } from '$lib/portal-maker/maker.svelte';
import { freshStage } from '$lib/portal-maker/path';
import type { UploadHearing } from '$lib/portal-maker/pieces.svelte';
import ThePath from './ThePath.svelte';

type Path = ReturnType<typeof mount> & { show(n: number): Promise<void> };
let component: Path | null = null;
let maker: Maker | null = null;
let portal = 0;
let wide = true;

beforeEach(() => {
  localStorage.clear();
  wide = true;
  vi.stubGlobal('matchMedia', (query: string) => ({
    // As a computer: wide, and with motion turned down, so nothing is drawn.
    matches: query.includes('reduce') || wide,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('scrollBy', vi.fn());
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  maker?.dispose();
  for (const { id } of get(toaster.toasts)) toaster.remove(id);
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const named = (over: Partial<PortalPieceNamed> = {}): PortalPieceNamed => ({
  title: 'The long exhale',
  kind: 'audio',
  minutes: 12,
  picture: null,
  published: true,
  leavesLibrary: false,
  portalsOnly: false,
  gone: false,
  left: false,
  ...over,
});
const piece = (id: string, over: Partial<PortalPiece> = {}): PortalPiece => ({
  id,
  title: `Piece ${id}`,
  kind: 'video',
  minutes: 5,
  picture: null,
  published: true,
  free: false,
  portalsOnly: false,
  inPortals: [],
  ...over,
});
const stage = (id: string, name: string, pieces = '') => ({
  ...freshStage(name),
  id,
  practices: [...pieces].map((content) => ({ content, tryIt: false })),
});
const PIECES = {
  a: named(),
  b: named({ title: 'Salt', kind: 'video', minutes: 24 }),
  c: named({ title: 'Keeping watch', kind: 'written', minutes: 6 }),
};

function show(
  stages: PortalDoc['stages'],
  over: Partial<OpenPortal> = {},
  found: PortalPiece[] = []
) {
  portal += 1;
  let hear!: UploadHearing;
  const server = {
    save: vi.fn(async ({ rev }: { rev: number }) => ({
      ok: true as const,
      rev: rev + 1,
      savedAt: '',
    })),
    read: vi.fn(),
    changeAddress: vi.fn(),
    keepPicture: vi.fn(),
    keepDrawings: vi.fn(),
    findPieces: vi.fn(async () => ({
      ok: true as const,
      pieces: found,
      total: found.length,
    })),
    publishPiece: vi.fn(async () => ({ ok: true as const })),
    uploadPiece: vi.fn((_file: File, _title: string, h: UploadHearing) => {
      hear = h;
    }),
  };
  maker = createMaker(
    {
      id: `p${portal}`,
      state: 'draft',
      pageUp: false,
      slug: 'ash',
      onFront: false,
      rev: 1,
      draft: { ...blankPortal('Ash'), stages },
      live: null,
      pictures: {},
      pieces: PIECES,
      inside: { bought: 0, given: 0, monthly: 0, members: 0 },
      memberships: [],
      payoutsReady: true,
      payoutsOf: { you: true },
      makerIsHere: true,
      spacePayoutsReady: true,
      spacePayoutsOf: { you: true },
      lastPlan: null,
      liveRev: 'l1',
      payers: { monthly: 0, yearly: 0 },
      plansReady: true,
      fee: null,
      from: 'maker',
      films: {},
      oldParts: null,
      oldLine: null,
      ...over,
    },
    { id: 'o1', name: 'MARROW', slug: 'marrow' } as never,
    server as never
  );
  const onsee = vi.fn();
  component = mount(ThePath, {
    target: document.body,
    props: { maker, onsee },
  }) as never;
  flushSync();
  const at = maker;
  const path = () =>
    at.desk.doc.stages
      .map((s) => `${s.name}:${s.practices.map((p) => p.content).join('')}`)
      .join(' ');
  return { maker, server, onsee, path, hear: () => hear };
}

const settle = async () => {
  await new Promise((r) => setTimeout(r));
  flushSync();
};
const el = <T extends HTMLElement = HTMLElement>(pick: string) =>
  document.querySelector<T>(pick) as T;
const button = (label: string) =>
  [...document.querySelectorAll('button')].find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === label
  ) as HTMLButtonElement;
const press = async (what: HTMLElement) => {
  what.click();
  await settle();
};
const key = async (what: HTMLElement, name: string) => {
  what.dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  );
  await settle();
};
const pieceIn = (title: string) =>
  [...document.querySelectorAll<HTMLElement>('.choose__piece')].find((b) =>
    b.textContent?.includes(title)
  ) as HTMLElement;
const said = () => el('[aria-live=polite]').textContent;

describe('what the page has no room for', () => {
  it('is said above the stages, from as many as it takes', () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        ...stage(`s${i}`, `S${i}`),
        about: 'More',
      }));
    show(many(6));
    expect(el('.path__top').textContent).not.toContain('doesn’t show');
    maker?.desk.edit((doc) => {
      doc.stages = many(7);
    });
    flushSync();
    expect(el('.path__top').textContent).toContain(
      'With this many stages, your page doesn’t show the longer words about each stage.'
    );
  });
});

describe('what is on it', () => {
  it('says what a path is while there is none, and asks for the first stage', () => {
    show([]);
    expect(document.body.textContent).toContain(
      'A path is made of stages. People walk them in order.'
    );
    expect(el<HTMLInputElement>('.next input').placeholder).toBe(
      'Name the first stage'
    );
  });

  it('adds it all up, opens the first of a few stages, and folds the rest', () => {
    show([stage('1', 'A', 'ab'), stage('2', 'B', 'c'), stage('3', '')]);
    expect(el('.path__top p').textContent).toBe(
      '3 stages, 3 practices, 42 min in all.'
    );
    expect(document.querySelectorAll('[data-row]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-piece]')).toHaveLength(1);
    expect(document.body.textContent).toContain('Nothing here yet');
  });

  it('is folded first when it is long', () => {
    show(
      ['1', '2', '3', '4', '5'].map((id) =>
        stage(id, id, id === '1' ? 'a' : '')
      )
    );
    expect(document.querySelectorAll('[data-row]')).toHaveLength(0);
  });

  it('opens and folds one, or all, and tells the page which is looked at', async () => {
    const { onsee } = show([stage('1', 'A', 'a'), stage('2', 'B', 'b')]);
    await press(button('Open B'));
    expect(onsee).toHaveBeenLastCalledWith(2);
    expect(document.querySelectorAll('[data-row]')).toHaveLength(2);
    await press(button('Fold them all'));
    expect(document.querySelectorAll('[data-row]')).toHaveLength(0);
    await press(button('Open them all'));
    expect(document.querySelectorAll('[data-row]')).toHaveLength(2);
  });

  it('says of each practice what stands in its way', async () => {
    const { server, maker: m } = show([stage('1', 'A', 'abcdz')], {
      pieces: {
        a: named({ published: false }),
        b: named({ title: 'Salt', leavesLibrary: true }),
        c: named({ title: 'Gone', gone: true }),
        d: named({ title: 'Hers', left: true, published: false }),
      },
    });
    const row = (id: string) => el(`[data-row=${id}]`).textContent;
    expect(row('a')).toContain('Not published, so nobody can open it');
    expect(row('b')).toContain('Leaves your library when you publish');
    expect(row('c')).toContain('It was deleted, so nobody can open it');
    expect(row('d')).toContain('Whoever made it isn’t on the team any more');
    expect(row('d')).not.toContain('Not published');
    expect(button('Publish Hers')).toBeFalsy();
    // One the server said nothing of is not made up.
    expect(row('z')).toContain('A practice that was deleted');
    await press(button('Publish The long exhale'));
    expect(server.publishPiece).toHaveBeenCalledWith('a');
    expect(row('a')).not.toContain('Not published');
    expect(said()).toBe('The long exhale is published');
    // Publishing a piece is no change of the portal's.
    expect(m.desk.canUndo).toBe(false);
  });
});

describe('naming stages', () => {
  const box = () => el<HTMLInputElement>('.next input');
  const type = (words: string) => {
    box().value = words;
    box().dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
  };
  const enter = async () => {
    el<HTMLFormElement>('.next').requestSubmit();
    await settle();
  };

  it('goes on in the one box, which is never made again', async () => {
    const { path, maker: m } = show([]);
    const first = box();
    first.focus();
    for (const name of ['The gate', 'Down', 'Salt']) {
      type(name);
      await enter();
      expect(box()).toBe(first);
      expect(document.activeElement).toBe(first);
      expect(first.value).toBe('');
    }
    expect(path()).toBe('The gate: Down: Salt:');
    expect(first.placeholder).toBe('Name the next stage');
    await enter();
    expect(m.desk.doc.stages).toHaveLength(3);
  });

  it('keeps a name half written here, and sends nothing of it', () => {
    const { maker: m } = show([]);
    type('The ga');
    expect(localStorage.getItem(`portal-stage:${m.id}`)).toBe('The ga');
    expect(m.desk.canUndo).toBe(false);
    if (component) unmount(component);
    component = mount(ThePath, {
      target: document.body,
      props: { maker: m, onsee: vi.fn() },
    }) as never;
    flushSync();
    expect(box().value).toBe('The ga');
  });

  it('stays above a keyboard, measured where it stands and not where it is drawn', async () => {
    const { maker: m } = show([stage('1', 'A')]);
    vi.stubGlobal('visualViewport', { offsetTop: 0, height: 440 });
    const row = el('.next');
    // It is drawn on its way from its old place until that move is called off.
    let drawn = true;
    const move = {
      cancel: () => {
        drawn = false;
      },
      play: () => {
        drawn = true;
      },
    };
    Object.assign(row, { getAnimations: () => [move] });
    let stands = 400;
    row.getBoundingClientRect = () =>
      new DOMRect(0, drawn ? stands - 100 : stands, 300, 40);
    type('Down');
    await enter();
    // Too low by a stage: the path moves up, and it is where it was before.
    await vi.waitFor(() =>
      expect(scrollBy).toHaveBeenCalledWith({ top: 100, behavior: 'instant' })
    );
    // With room to spare it is left to glide.
    vi.mocked(scrollBy).mockClear();
    stands = 300;
    type('Salt');
    await enter();
    await vi.waitFor(() => expect(drawn).toBe(true));
    expect(scrollBy).not.toHaveBeenCalled();
    expect(m.desk.doc.stages).toHaveLength(3);
  });

  it('takes a list that is pasted, and leaves one line to be typed on', async () => {
    const { path } = show([]);
    const paste = (text: string) => {
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.assign(event, { clipboardData: { getData: () => text } });
      box().dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(paste('The gate')).toBe(false);
    expect(paste('1. The gate\n2. Down')).toBe(true);
    await settle();
    expect(path()).toBe('The gate: Down:');
  });

  it('writes a stage where it stands', () => {
    const { maker: m } = show([stage('1', 'A')]);
    const [name, gloss, about] = document.querySelectorAll('textarea');
    for (const [area, words] of [
      [name, 'The gate'],
      [gloss, 'Say what you bring.'],
      [about, 'One line.\nAnd another.'],
    ] as const) {
      if (!area) throw new Error('a box is missing');
      area.value = words;
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(m.desk.doc.stages[0]).toMatchObject({
      name: 'The gate',
      gloss: 'Say what you bring.',
      about: 'One line.\nAnd another.',
    });
  });
});

describe('moving by keys', () => {
  it('takes a stage along, with the cursor', async () => {
    const { path } = show([stage('1', 'A', 'a'), stage('2', 'B')]);
    const grip = () => el('[data-grip="1"]');
    grip().focus();
    await key(grip(), 'ArrowDown');
    expect(path()).toBe('B: A:a');
    expect(document.activeElement).toBe(grip());
    expect(said()).toBe('A is now stage 2 of 2');
    await key(grip(), 'ArrowDown');
    expect(path()).toBe('B: A:a');
  });

  it('gives the cursor to the grip where it stands now, before the next key', () => {
    show([stage('1', 'A'), stage('2', 'B')]);
    const grip = el('[data-grip="1"]');
    // A browser takes the cursor from what is moved in the page, so one that
    // was given before the move is lost with it.
    const order: string[] = [];
    grip.focus = () =>
      order.push(
        [...document.querySelectorAll<HTMLElement>('[data-stage]')]
          .map((s) => s.dataset.stage)
          .join('')
      );
    grip.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
    );
    expect(order).toEqual(['21']);
  });

  it('loses no key of two that come at once', () => {
    const { path } = show([stage('1', 'A'), stage('2', 'B'), stage('3', 'C')]);
    el('[data-grip="1"]').focus();
    for (let n = 0; n < 2; n += 1)
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
      );
    expect(path()).toBe('B: C: A:');
  });

  it('takes a practice on into the next stage, which opens for it', async () => {
    const { path } = show([stage('1', 'A', 'a'), stage('2', 'B', 'b')]);
    await key(el('[data-grip="1 a"]'), 'ArrowDown');
    expect(path()).toBe('A: B:ab');
    expect(document.activeElement).toBe(el('[data-grip="2 a"]'));
    expect(said()).toBe('The long exhale is now in B');
  });
});

describe('carrying by hand', () => {
  const point = (
    type: string,
    what: EventTarget,
    x: number,
    y: number,
    pointerType = 'mouse'
  ) => {
    const event = new MouseEvent(type, {
      clientX: x,
      clientY: y,
      bubbles: true,
    });
    Object.assign(event, { pointerId: 1, pointerType });
    what.dispatchEvent(event);
    flushSync();
  };
  /** Stages lie 100 under each other, and what is in them 40 under their top. */
  const lay = () => {
    Element.prototype.getBoundingClientRect = function (this: HTMLElement) {
      const at = [...document.querySelectorAll('[data-stage]')].findIndex((s) =>
        s.contains(this)
      );
      const whole = 'stage' in this.dataset;
      // The pieces of a strip are 50 wide, beside each other.
      if ('piece' in this.dataset) {
        const k = [...(this.parentElement?.children ?? [])].indexOf(this);
        return new DOMRect(k * 50, at * 100 + 40, 50, 40);
      }
      return new DOMRect(0, at * 100 + (whole ? 0 : 40), 300, whole ? 100 : 40);
    };
  };
  const real = Element.prototype.getBoundingClientRect;
  afterEach(() => {
    Element.prototype.getBoundingClientRect = real;
  });
  const rows = () => document.querySelectorAll('[data-row]').length;
  const two = () => show([stage('1', 'A', 'a'), stage('2', 'B', 'b')]);

  it('folds every stage while one is in the hand, and opens them after', async () => {
    const { path } = two();
    lay();
    expect(rows()).toBe(1);
    point('pointerdown', el('[data-grip="1"]'), 10, 10);
    point('pointermove', window, 10, 60);
    await settle();
    expect(rows()).toBe(0);
    expect(el('.hand').textContent).toContain('A');
    point('pointermove', window, 10, 190);
    await new Promise((r) => setTimeout(r, 40));
    point('pointerup', window, 10, 190);
    expect(path()).toBe('B:b A:a');
    expect(rows()).toBe(1);
    expect(el('.hand')).toBeNull();
  });

  it('from a strip is no press on it: the stage stays folded', async () => {
    const { path } = show([stage('1', 'A', 'a'), stage('2', 'B', 'bc')]);
    lay();
    const strip = el('[data-piece=c]');
    point('pointerdown', strip, 75, 150);
    point('pointermove', window, 10, 150);
    await new Promise((r) => setTimeout(r, 40));
    point('pointerup', window, 10, 150);
    strip.click();
    await settle();
    expect(path()).toBe('A:a B:cb');
    expect(el('[data-stage="2"]').dataset.open).toBeUndefined();
    // The next press is a press again.
    await press(strip);
    expect(el('[data-stage="2"]').dataset.open).toBe('');
  });

  it('is not begun by a finger on a strip, which moves the page', async () => {
    const { path } = two();
    lay();
    point('pointerdown', el('[data-piece=b]'), 10, 150, 'touch');
    point('pointermove', window, 10, 60, 'touch');
    await settle();
    expect(el('.hand')).toBeNull();
    point('pointerup', window, 10, 60, 'touch');
    expect(path()).toBe('A:a B:b');
    // By its grip it is.
    point('pointerdown', el('[data-grip="1 a"]'), 10, 50, 'touch');
    point('pointermove', window, 10, 150, 'touch');
    await settle();
    expect(el('.hand').textContent).toContain('The long exhale');
  });
});

describe('choosing', () => {
  const FOUND = [
    piece('n', { inPortals: [{ id: 'other', title: 'Bone deep' }] }),
    piece('b', { title: 'Salt' }),
    piece('u', { published: false }),
  ];

  it('happens beside the path, says where each piece is, and lands at once', async () => {
    const { path } = show(
      [stage('1', 'A', 'a'), stage('2', 'B', 'b')],
      {},
      FOUND
    );
    await press(button('Add practices'));
    expect(el('[role=dialog]')).toBeNull();
    expect(pieceIn('Piece n').textContent).toContain('Also in Bone deep');
    expect(pieceIn('Salt').textContent).toContain(
      'In B. Press to move it here'
    );
    expect(pieceIn('Piece u').textContent).toContain('not published');
    await press(pieceIn('Piece n'));
    await press(pieceIn('Salt'));
    expect(path()).toBe('A:anb B:');
    expect(el('[data-row=n]').textContent).toContain('Piece n');
    expect(pieceIn('Salt').getAttribute('aria-pressed')).toBe('true');
    await press(pieceIn('Salt'));
    expect(path()).toBe('A:an B:');
  });

  it('does not say of this portal that a piece is also in it', async () => {
    const here = { id: `p${portal + 1}`, title: 'This very one' };
    const [one, two] = [
      { id: 'o1', title: 'Bone deep' },
      { id: 'o2', title: 'Salt' },
    ];
    show([stage('1', 'A')], {}, [
      piece('n', { inPortals: [here] }),
      piece('m', { inPortals: [here, one, two] }),
    ]);
    await press(button('Add practices'));
    expect(pieceIn('Piece n').textContent).not.toContain('Also in');
    expect(pieceIn('Piece m').textContent).toContain(
      'Also in Bone deep and 1 more'
    );
  });

  it('goes into the stage that is picked there', async () => {
    const { path, onsee } = show([stage('1', 'A'), stage('2', 'B')], {}, FOUND);
    await press(button('Add practices'));
    const into = el('.choose select') as unknown as EventTarget & {
      value: string;
    };
    into.value = '2';
    into.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(onsee).toHaveBeenLastCalledWith(2);
    await press(pieceIn('Piece n'));
    expect(path()).toBe('A: B:n');
  });

  it('goes on in the first stage when the one it went into is taken out', async () => {
    const { maker: m, path } = show(
      [stage('1', 'A'), stage('2', 'B')],
      {},
      FOUND
    );
    await press(button('Choose a practice'));
    m.desk.edit((doc) => {
      doc.stages.pop();
    });
    await settle();
    await press(pieceIn('Piece n'));
    expect(path()).toBe('A:n');
  });

  it('closes by Escape, and the cursor goes back to what opened it', async () => {
    show([stage('1', 'A')], {}, FOUND);
    button('Add practices').focus();
    await press(button('Add practices'));
    // Out on the path the key is not this panel's.
    el('[data-grip="1"]').focus();
    await key(el('[data-grip="1"]'), 'Escape');
    expect(el('.beside')).not.toBeNull();
    el('.beside input[type=search]').focus();
    await key(el('.beside input[type=search]'), 'Escape');
    expect(el('.beside')).toBeNull();
    expect(document.activeElement).toBe(button('Add practices'));
  });

  it('says that it could not be read, and never that there is nothing', async () => {
    const { server } = show([stage('1', 'A')]);
    server.findPieces.mockResolvedValueOnce({ ok: false } as never);
    await press(button('Add practices'));
    expect(el('.choose').textContent).toContain('could not be read');
    expect(el('.choose').textContent).not.toContain('nothing here');
    await press(button('Try again'));
    expect(el('.choose').textContent).toContain('You have nothing here yet');
  });

  it('comes up over the path on a phone', async () => {
    wide = false;
    show([stage('1', 'A')], {}, FOUND);
    await press(button('Add practices'));
    expect(el('.beside')).toBeNull();
    expect(el('[role=dialog]').textContent).toContain('Your content');
  });
});

describe('the menus', () => {
  async function menuOf(title: string) {
    button(`More for ${title}`).click();
    await vi.waitFor(() => expect(el('.row-actions-menu')).not.toBeNull());
    const items = [
      ...document.querySelectorAll<HTMLElement>(
        '.row-actions-menu .dropdown-item'
      ),
    ];
    const words = items.map((i) => i.textContent?.replace(/\s+/g, ' ').trim());
    return {
      words,
      press: async (start: string) => {
        const item = items[words.findIndex((w) => w?.startsWith(start))];
        if (!item) throw new Error(`no "${start}" in ${words.join(' | ')}`);
        await press(item);
      },
    };
  }
  const offer = () => get(toaster.toasts)[0]?.data;
  const two = () => [stage('1', 'A', 'ac'), stage('2', '', 'b')];

  it('of a practice hold what can be done to that one', async () => {
    show(two());
    expect((await menuOf('The long exhale')).words).toEqual([
      'Move down',
      'Let people try 30 seconds On the page, before they buy',
      'Change it for another',
      'Move to Stage II',
      'Take it out of A It stays in your content',
    ]);
  });

  it('do not offer 30 seconds of an article', async () => {
    show(two());
    const { words } = await menuOf('Keeping watch');
    expect(words.join()).not.toContain('30 seconds');
    expect(words[0]).toBe('Move up');
  });

  it('let people try it, and say so on the row', async () => {
    const { maker: m } = show(two());
    await (await menuOf('The long exhale')).press('Let people try');
    expect(m.desk.doc.stages[0]?.practices[0]?.tryIt).toBe(true);
    expect(el('[data-row=a]').textContent).toContain(
      'People can try 30 seconds'
    );
  });

  it('move it to another stage', async () => {
    const { path } = show(two());
    await (await menuOf('The long exhale')).press('Move to Stage II');
    expect(path()).toBe('A:c :ba');
  });

  it('take one out that only portals open, and say that nobody else can', async () => {
    show(two(), {
      pieces: {
        a: named({ title: 'The long exhale', portalsOnly: true }),
        c: named({ title: 'Salt', portalsOnly: true, published: false }),
      },
    });
    await (await menuOf('The long exhale')).press('Take it out of A');
    expect(offer()?.title).toBe(
      '“The long exhale” is out of A. Only portals open it, until you choose who else can.'
    );
    // One that isn't published is closed to everybody already.
    await (await menuOf('Salt')).press('Take it out of A');
    expect(offer()?.title).toBe('“Salt” is out of A.');
  });

  it('take it out, with the way back, and people inside keep it', async () => {
    const { path } = show(two(), {
      inside: { bought: 2, given: 0, monthly: 0, members: 0 },
    });
    await (await menuOf('The long exhale')).press('Take it out of A People');
    expect(path()).toBe('A:c :b');
    expect(offer()?.title).toBe('“The long exhale” is out of A.');
    (offer()?.action as { onPress(): void }).onPress();
    expect(path()).toBe('A:ac :b');
  });

  it('change it for another, in its place, and then choosing is over', async () => {
    const { path } = show(two(), {}, [piece('n'), piece('a'), piece('b')]);
    await (await menuOf('The long exhale')).press('Change it');
    await settle();
    expect(el('.beside').textContent).toContain('Instead of “The long exhale”');
    // Not itself, and no stage to choose: its place is known.
    expect(pieceIn('Piece a')).toBeUndefined();
    expect(el('.choose select')).toBeNull();
    expect(pieceIn('Piece b').textContent).toContain('put it here instead');
    await press(pieceIn('Piece n'));
    expect(path()).toBe('A:nc :b');
    expect(el('.beside')).toBeNull();
  });

  it('take a stage out, with the way back', async () => {
    const { path } = show(two());
    const menu = await menuOf('A');
    expect(menu.words).toEqual([
      'Move down',
      'Add a stage after this',
      'Take this stage out',
    ]);
    await menu.press('Take this stage out');
    expect(path()).toBe(':b');
    (offer()?.action as { onPress(): void }).onPress();
    expect(path()).toBe('A:ac :b');
  });

  it('add a stage in between, with the cursor in its name', async () => {
    const { maker: m, path } = show(two());
    await (await menuOf('A')).press('Add a stage after');
    expect(path()).toBe('A:ac : :b');
    const added = m.desk.doc.stages[1]?.id;
    const name = el(`[data-stage="${added}"] textarea`);
    // A menu never ends its fade here, and it keeps the cursor until it has.
    expect(document.activeElement === name).toBe(false);
    el('.row-actions-menu').remove();
    await vi.waitFor(() => expect(document.activeElement === name).toBe(true));
    expect(said()).toBe('Stage 2, without a name yet, added');
  });
});

describe('a file on its way up', () => {
  it('is in its stage from the first moment to the last', async () => {
    const { path, server, hear } = show([stage('1', 'A')]);
    await press(button('Add practices'));
    const input = el<HTMLInputElement>('.choose__file');
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'walking_back.mp3', { type: 'audio/mpeg' })],
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    expect(server.uploadPiece).toHaveBeenCalledTimes(1);
    const rows = () => el('.stage__rows').textContent;
    expect(rows()).toContain('walking back');
    expect(rows()).toContain('Uploading, 0%');
    hear().made(piece('u', { title: 'walking back', published: false }));
    hear().sent(40);
    await settle();
    expect(path()).toBe('A:u');
    expect(rows()).toContain('Uploading, 40%');
    // It is on its way: that is all there is to say about it.
    expect(rows()).not.toContain('Not published');
    hear().settling();
    await settle();
    expect(rows()).toContain('Getting it ready');
    hear().ready({ minutes: 11, picture: null, published: true });
    await settle();
    expect(rows()).toContain('11 min');
    expect(said()).toBe('walking back is ready');
  });
});

describe('what the page beside asks for', () => {
  it('opens that stage, with the cursor in its name', async () => {
    show([stage('1', 'A'), stage('2', 'B')]);
    await component?.show(2);
    await settle();
    expect(document.activeElement).toBe(el('[data-stage="2"] textarea'));
    expect(el('[data-stage="2"]').dataset.open).toBe('');
    await component?.show(9);
  });
});
