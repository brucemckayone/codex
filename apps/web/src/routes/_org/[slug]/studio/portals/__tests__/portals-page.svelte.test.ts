/** The list of portals, from its requests: reading, read, not read, and long. */
import type { PortalRow } from '@codex/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

interface Answer {
  current?: unknown;
  error?: unknown;
  refresh: () => void;
}
const server = vi.hoisted(() => ({
  pages: {} as Record<number, unknown>,
  money: {} as unknown,
}));
vi.mock('$lib/remote/portal-maker.remote', () => ({
  listPortals: (page: number) => server.pages[page],
  readPortalEarnings: () => server.money,
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/state', () => ({
  page: { url: new URL('https://marrow.example/studio/portals') },
}));

import Page from '../+page.svelte';

const row = (n: number): PortalRow => ({
  id: `p${n}`,
  slug: `p${n}`,
  title: `Portal ${n}`,
  line: '',
  cover: null,
  state: 'live',
  pageUp: true,
  onFront: false,
  minutes: [20],
  practices: 1,
  inside: 0,
  changes: 0,
  needs: [],
  changedAt: '2026-12-26T12:00:00Z',
});
const rows = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => row(from + i));
const answer = (over: Partial<Answer>): Answer => ({
  refresh: vi.fn(),
  ...over,
});

let component: ReturnType<typeof mount> | null = null;
const show = () => {
  component = mount(Page, {
    target: document.body,
    props: { data: { org: { id: 'o', name: 'MARROW' } } } as never,
  });
  flushSync();
};
const said = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
beforeEach(() => {
  server.pages = {};
  server.money = answer({ current: [] });
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

describe('the list', () => {
  it('never says there are none while it is read, or when it could not be', () => {
    server.pages[1] = answer({});
    show();
    expect(said()).not.toContain('Make your first portal');
    if (component) unmount(component);
    const lost = answer({ error: { status: 503, body: { message: 'Down' } } });
    server.pages[1] = lost;
    show();
    expect(said()).toContain('Your portals could not be read');
    expect(said()).toContain('Down');
    expect(said()).not.toContain('Make your first portal');
    document.querySelector<HTMLElement>('[role=alert] button')?.click();
    expect(lost.refresh).toHaveBeenCalledTimes(1);
  });

  it('says it of a space that has none', () => {
    server.pages[1] = answer({ current: { portals: [], total: 0 } });
    show();
    expect(said()).toContain('Make your first portal');
  });

  it('is whole when it takes more than one answer, and waits for all of it', () => {
    server.pages[1] = answer({ current: { portals: rows(1, 50), total: 70 } });
    server.pages[2] = answer({});
    show();
    expect(document.querySelectorAll('.portals__rows > li')).toHaveLength(0);
    if (component) unmount(component);
    server.pages[2] = answer({
      current: { portals: rows(51, 70), total: 70 },
    });
    show();
    expect(document.querySelectorAll('.portals__rows > li')).toHaveLength(70);
  });

  it('stays when only the money could not be read', () => {
    server.pages[1] = answer({ current: { portals: rows(1, 2), total: 2 } });
    server.money = answer({ error: { status: 503 } });
    show();
    expect(said()).toContain('Portal 2');
    expect(document.querySelector('[role=alert]')).toBeNull();
    expect(document.querySelector('header [role=status]')).not.toBeNull();
  });
});
