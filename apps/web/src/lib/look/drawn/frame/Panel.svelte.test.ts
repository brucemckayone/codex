/**
 * The drawn panel, in the states a live site rarely shows: a history that
 * could not be read, a payment that did not go through, somebody with no
 * Studio. Which address belongs to which place is tested in `places.test.ts`;
 * how it looks, and folding by width, in a browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LayoutUser } from '$lib/types';
import * as m from '$paraglide/messages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const at = vi.hoisted(() => ({
  page: {
    url: new URL('http://of-blood-and-bones.lvh.me:3000/library'),
    state: {},
  },
  navigating: { to: null as { url: URL } | null },
}));
const held = vi.hoisted(() => ({
  library: [] as unknown[],
  size: 0,
  read: Promise.resolve(true) as Promise<boolean>,
  due: [] as unknown[],
}));
vi.mock('$app/state', () => at);
vi.mock('$lib/collections', () => ({
  libraryCollection: {
    state: {
      get size() {
        return held.size;
      },
    },
  },
  loadLibraryFromServer: () => held.read,
  useLiveQuery: () => ({
    get data() {
      return held.library;
    },
  }),
}));
vi.mock('$lib/membership/payments-due.svelte', () => ({
  usePaymentsDue: () => ({
    get due() {
      return held.due;
    },
  }),
}));

import Panel from './Panel.svelte';

const ORG = { id: 'org', name: 'MARROW' };
const SAM = {
  id: 'u',
  name: 'Sam Viewer',
  image: null,
  role: 'customer',
} as unknown as LayoutUser;

let component: ReturnType<typeof mount> | null = null;
/** Which `min-width` the screen is at, in rem. */
let width = 90;

beforeEach(() => {
  at.page.url = new URL('http://of-blood-and-bones.lvh.me:3000/library');
  at.navigating.to = null;
  Object.assign(held, {
    library: [],
    size: 0,
    read: Promise.resolve(true),
    due: [],
  });
  width = 90;
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: width >= Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? 999),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList
  );
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

async function draw(props: Record<string, unknown> = {}) {
  const spies = { onFoldChange: vi.fn(), onSearch: vi.fn() };
  component = mount(Panel, {
    target: document.body,
    props: {
      org: ORG,
      user: SAM,
      fold: { wide: false, narrow: true },
      ...spies,
      ...props,
    } as never,
  });
  await settled();
  return spies;
}
async function settled() {
  for (let i = 0; i < 4; i++) {
    await Promise.resolve();
    flushSync();
  }
}
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const marked = () =>
  [...document.querySelectorAll('[aria-current="page"]')].map((el) =>
    el.getAttribute('href')
  );
const link = (href: string) =>
  document.querySelector<HTMLAnchorElement>(`.dr-panel a[href="${href}"]`);

describe('where they are', () => {
  it('marks the place they are at, and no other', async () => {
    await draw();
    expect(marked()).toEqual(['/library']);
  });

  it('marks the one they pressed before it has loaded', async () => {
    at.navigating.to = {
      url: new URL('http://of-blood-and-bones.lvh.me:3000/portals'),
    };
    await draw();
    expect(marked()).toEqual(['/portals']);
  });

  it('marks You and Membership at the foot, which are no place', async () => {
    at.page.url = new URL('http://of-blood-and-bones.lvh.me:3000/you');
    await draw();
    expect(marked()).toEqual(['/you']);
  });
});

describe('History', () => {
  it('says nothing while it is being read', async () => {
    held.read = new Promise(() => {});
    await draw();
    expect(text()).not.toContain(m.frame_history_empty());
    expect(text()).not.toContain(m.frame_history_failed());
  });

  it('that is empty and one that could not be read are told apart', async () => {
    await draw();
    expect(text()).toContain(m.frame_history_empty());
    if (component) unmount(component);
    held.read = Promise.resolve(false);
    await draw();
    expect(text()).toContain(m.frame_history_failed());
    expect(text()).not.toContain(m.frame_history_empty());
  });
});

describe('the foot', () => {
  it('has the Studio only for somebody who may open it', async () => {
    await draw();
    expect(link('/studio')).toBeNull();
    if (component) unmount(component);
    await draw({ user: { ...SAM, role: 'creator' } });
    expect(link('/studio')?.textContent).toContain(m.nav_studio());
  });

  it('has Membership only where the space sells one', async () => {
    await draw();
    expect(link('/membership')).not.toBeNull();
    if (component) unmount(component);
    await draw({ membership: false });
    expect(link('/membership')).toBeNull();
  });

  it('says a payment did not go through, in words, and leads to it', async () => {
    await draw();
    expect(document.querySelector('.dr-panel__due')).toBeNull();
    if (component) unmount(component);
    held.due = [{ kind: 'membership', id: 'org', name: 'Inner Circle' }];
    await draw();
    const due = document.querySelector('.dr-panel__due');
    expect(due?.getAttribute('href')).toBe('/membership');
    expect(due?.getAttribute('aria-label')).toBe(m.drawn_due());
    // Read out with their name too, for somebody going by Tab.
    const told = link('/you')?.getAttribute('aria-describedby');
    expect(document.getElementById(told ?? 'none')).not.toBeNull();
  });
});

describe('folding', () => {
  const press = (key: string, target: EventTarget = document.body) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    flushSync();
  };
  const button = () =>
    document.querySelector<HTMLButtonElement>('.dr-panel__fold');

  it('changes the width they are at and leaves the other as it was', async () => {
    const { onFoldChange } = await draw();
    expect(button()?.getAttribute('aria-expanded')).toBe('true');
    button()?.click();
    expect(onFoldChange).toHaveBeenLastCalledWith({ wide: true, narrow: true });
  });

  it('opens the narrow one from between 1024 and 1280', async () => {
    width = 70;
    const { onFoldChange } = await draw();
    expect(button()?.getAttribute('aria-expanded')).toBe('false');
    button()?.click();
    expect(onFoldChange).toHaveBeenLastCalledWith({
      wide: false,
      narrow: false,
    });
  });

  it('answers to [ , but not while they are writing, nor on a phone', async () => {
    const { onFoldChange } = await draw();
    const field = document.body.appendChild(document.createElement('input'));
    press('[', field);
    expect(onFoldChange).not.toHaveBeenCalled();
    press('[');
    expect(onFoldChange).toHaveBeenCalledTimes(1);
    if (component) unmount(component);
    width = 24;
    const phone = await draw();
    press('[');
    expect(phone.onFoldChange).not.toHaveBeenCalled();
  });
});

it('Search is asked for by its button, which its circle opens from', async () => {
  const { onSearch } = await draw();
  document.querySelector<HTMLButtonElement>('[data-seek="panel"]')?.click();
  expect(onSearch).toHaveBeenCalledTimes(1);
});
