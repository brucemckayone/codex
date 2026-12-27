/**
 * A portal being opened, and left: what is said while it is read, when it
 * isn't here and when it can't be read, and that what was typed goes with
 * whoever leaves. The maker's own screens have tests of their own.
 */
import type { OpenPortal } from '@codex/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blankPortal } from '$lib/portal-maker/blank';
import type { Maker as Opened } from '$lib/portal-maker/maker.svelte';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const remote = vi.hoisted(() => ({
  openPortal: vi.fn(),
  copyPortal: vi.fn(),
  savePortalDraft: vi.fn(),
}));
vi.mock('$lib/remote/portal-maker.remote', () => remote);
vi.mock('$lib/remote/query-result', async (original) => ({
  ...(await original<typeof import('$lib/remote/query-result')>()),
  readFreshQuery: (query: unknown) => query,
}));
vi.mock('$lib/portal-maker/piece-server', () => ({
  createPieceServer: () => ({}),
}));
const goto = vi.hoisted(() => vi.fn());
vi.mock('$app/navigation', () => ({ goto }));
const shown = vi.hoisted(() => ({
  props: null as null | { maker: unknown; oncopy: () => void },
  which: '',
}));
const screen = vi.hoisted(
  () => (which: string) => (_: unknown, props: never) => {
    shown.props = props;
    shown.which = which;
  }
);
vi.mock('./Maker.svelte', () => ({ default: screen('maker') }));
vi.mock('./SeeIt.svelte', () => ({ default: screen('see') }));

import OpenedPortal from './OpenedPortal.svelte';

const PORTAL: OpenPortal = {
  id: 'p1',
  state: 'draft',
  slug: 'salt',
  pageUp: false,
  onFront: false,
  rev: 2,
  draft: blankPortal('Salt'),
  live: null,
  pictures: {},
  pieces: {},
  films: {},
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
  oldParts: null,
  oldLine: null,
};
let component: ReturnType<typeof mount> | null = null;
const settle = async () => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
  flushSync();
};
const open = async (step = 'path') => {
  component = mount(OpenedPortal, {
    target: document.body,
    props: { id: 'p1', org: { id: 'o', name: 'MARROW' }, step } as never,
  });
  flushSync();
};
const close = () => {
  if (component) unmount(component);
  component = null;
};
const maker = () => shown.props?.maker as Opened;
const said = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';

beforeEach(() => {
  localStorage.clear();
  shown.props = null;
  shown.which = '';
  vi.resetAllMocks();
  remote.openPortal.mockResolvedValue(structuredClone(PORTAL));
  remote.savePortalDraft.mockResolvedValue({ ok: true, rev: 3, savedAt: '' });
});
afterEach(() => {
  close();
  document.body.innerHTML = '';
});

describe('opening a portal', () => {
  it('says so, and then shows the step it was opened at', async () => {
    await open();
    expect(said()).toContain('Opening your portal');
    await settle();
    expect(shown.which).toBe('maker');
    expect(maker().desk.doc.title).toBe('Salt');
    expect(said()).not.toContain('Opening your portal');
    close();
    await open('see');
    await settle();
    expect(shown.which).toBe('see');
  });

  it('that isn’t here is not one that could not be read', async () => {
    remote.openPortal.mockResolvedValue(null);
    await open();
    await settle();
    expect(said()).toContain('This portal isn’t here');
    expect(document.querySelector('button')).toBeNull();
    expect(document.querySelector('a')?.getAttribute('href')).toBe(
      '/studio/portals'
    );
  });

  it('can be tried again when the server could not be reached', async () => {
    remote.openPortal.mockRejectedValueOnce({
      status: 503,
      body: { message: 'Back in a minute' },
    });
    await open();
    await settle();
    expect(document.querySelector('[role=alert]')?.textContent).toContain(
      'Back in a minute'
    );
    document.querySelector('button')?.click();
    await settle();
    expect(shown.which).toBe('maker');
    expect(remote.openPortal).toHaveBeenCalledTimes(2);
  });
});

describe('without a network', () => {
  const online = async () => {
    window.dispatchEvent(new Event('online'));
    await settle();
  };

  it('what was typed waits, and goes by itself once there is one', async () => {
    await open();
    await settle();
    remote.savePortalDraft.mockRejectedValueOnce(new TypeError('Failed'));
    maker().desk.edit((doc) => {
      doc.line = 'Four evenings';
    });
    expect((await maker().desk.flush()).ok).toBe(false);
    expect(maker().desk.unsent).toBe(true);
    await online();
    expect(remote.savePortalDraft).toHaveBeenCalledTimes(2);
    expect(remote.savePortalDraft.mock.lastCall?.[0].doc.line).toBe(
      'Four evenings'
    );
    expect(maker().desk.unsent).toBe(false);
    // Nothing waits, so nothing is sent.
    await online();
    expect(remote.savePortalDraft).toHaveBeenCalledTimes(2);
  });

  it('is not sent over what somebody else wrote meanwhile', async () => {
    await open();
    await settle();
    remote.savePortalDraft.mockResolvedValueOnce({
      ok: false,
      stale: { rev: 9, did: 'saved', by: 'Ana', at: '2026-12-27T03:00:00Z' },
    });
    maker().desk.edit((doc) => {
      doc.line = 'Four evenings';
    });
    await maker().desk.flush();
    expect(maker().desk.stale).not.toBeNull();
    await online();
    expect(remote.savePortalDraft).toHaveBeenCalledTimes(1);
  });
});

describe('leaving it', () => {
  it('sends what was typed a moment ago', async () => {
    await open();
    await settle();
    maker().desk.edit((doc) => {
      doc.title = 'Salt and ash';
    });
    close();
    await settle();
    expect(remote.savePortalDraft).toHaveBeenCalledTimes(1);
    expect(remote.savePortalDraft.mock.calls[0][0]).toMatchObject({
      id: 'p1',
      rev: 2,
      doc: { title: 'Salt and ash' },
    });
  });

  it('untouched, writes nothing at all', async () => {
    await open();
    await settle();
    close();
    await settle();
    expect(remote.savePortalDraft).not.toHaveBeenCalled();
  });
});

describe('a copy of it', () => {
  it('is made of what was just typed, and opened', async () => {
    remote.copyPortal.mockResolvedValue({
      ok: true,
      id: 'p2',
      slug: '',
      rev: 1,
    });
    await open();
    await settle();
    maker().desk.edit((doc) => {
      doc.title = 'Salt and ash';
    });
    shown.props?.oncopy();
    await settle();
    expect(remote.savePortalDraft.mock.invocationCallOrder[0]).toBeLessThan(
      remote.copyPortal.mock.invocationCallOrder[0]
    );
    expect(goto).toHaveBeenCalledWith('/studio/portals/p2/path');
  });

  it('isn’t made of a draft that could not be saved', async () => {
    remote.savePortalDraft.mockResolvedValue({ ok: false });
    await open();
    await settle();
    maker().desk.edit((doc) => {
      doc.title = 'Salt and ash';
    });
    shown.props?.oncopy();
    await settle();
    expect(remote.copyPortal).not.toHaveBeenCalled();
    expect(goto).not.toHaveBeenCalled();
  });
});
