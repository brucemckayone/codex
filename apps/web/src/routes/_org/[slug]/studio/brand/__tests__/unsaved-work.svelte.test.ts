/**
 * Studio → Branding: the page's part in keeping unsaved work (Codex-0keaj).
 *
 * The store keeps the tab's unsaved brand for a reload, restoring it only over
 * the brand it was edited from. The page owns two moments the store cannot
 * see: what a Save actually sent (an edit made while it was in flight must
 * stay unsaved), and a confirmed "Discard?" on leaving, which is the only
 * leave that throws the draft away.
 *
 * Mounts the real `+page.svelte` with the real store. `$app/*` and the remote
 * modules are mocked; the rail and Guided view are a stub whose one button
 * runs the page's Save, and the canvas is inert.
 */

import {
  TOKEN_OVERRIDE_MAX_ENTRIES,
  updateBrandingSchema,
} from '@codex/validation';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  invalidate: vi.fn(async () => {}),
}));
vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);
vi.mock(
  '$lib/remote/branding.remote',
  () =>
    import(
      '$lib/components/brand-studio/__fixtures__/branding-remote.mock.svelte'
    )
);
vi.mock('$lib/remote/content.remote', () => ({
  getPublicContent: () => ({
    current: { items: [] },
    error: undefined,
    loading: false,
  }),
}));
vi.mock(
  '$lib/components/brand-studio/BrandStudioRail.svelte',
  () => import('./SaveRailStub.test.svelte')
);
vi.mock(
  '$lib/components/brand-studio/guided/BrandStudioGuided.svelte',
  () => import('./SaveRailStub.test.svelte')
);
vi.mock(
  '$lib/components/brand-studio/BrandStudioCanvas.svelte',
  () => import('$lib/components/brand-studio/rail/StubField.test.svelte')
);

import { beforeNavigate } from '$app/navigation';
import { brandEditor } from '$lib/brand-editor';
import {
  BRANDING,
  brandingRemote,
  reset,
  updateBrandingCommand,
} from '$lib/components/brand-studio/__fixtures__/branding-remote.mock.svelte';
import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import { toast } from '$lib/components/ui/Toast/toast-store';
import { logger } from '$lib/observability';
import BrandPage from '../+page.svelte';

const KEY = 'codex:brand-editor';
const ORG = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Studio Alpha',
  slug: 'studio-alpha',
  description: null,
};

let component: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  reset();
  sessionStorage.clear();
  setPage('http://studio-alpha.lvh.me:3000/studio/brand');
});

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

/** The page with its brand loaded and one unsaved edit. */
function mountEdited() {
  component = mount(BrandPage, {
    target: document.body,
    // The page reads only `org` from its data.
    props: { data: { org: ORG } } as never,
  });
  flushSync();
  brandingRemote().land(BRANDING);
  flushSync();
  brandEditor.updateField('primaryColor', '#111111');
  flushSync();
  expect(sessionStorage.getItem(KEY)).not.toBeNull();
}

const settle = async () => {
  for (let turn = 0; turn < 3; turn++) {
    await new Promise((r) => setTimeout(r, 0));
  }
  flushSync();
};

/** The page's leave guard, as it registered it with beforeNavigate. */
type Navigation = { type?: string; cancel: () => void };

function leaveGuard(): (navigation: Navigation) => void {
  const guard = vi.mocked(beforeNavigate).mock.calls.at(-1)?.[0];
  expect(guard).toBeDefined();
  return guard as unknown as (navigation: Navigation) => void;
}

describe('Save', () => {
  test('sends what is on screen; an edit made while it is in flight stays unsaved', async () => {
    let land: (value: unknown) => void = () => {};
    updateBrandingCommand.mockImplementation(
      () =>
        new Promise((resolve) => {
          land = resolve;
        })
    );
    mountEdited();

    document
      .querySelector<HTMLButtonElement>('[data-testid="stub-save"]')
      ?.click();
    // A slider moves while the save is on its way.
    brandEditor.updateField('radius', 1.5);
    land({});
    await settle();

    expect(updateBrandingCommand).toHaveBeenCalledWith(
      expect.objectContaining({ primaryColorHex: '#111111', radiusValue: 0.5 })
    );
    expect(brandEditor.saved?.primaryColor).toBe('#111111');
    expect(brandEditor.saved?.radius).toBe(0.5);
    expect(brandEditor.isDirty).toBe(true);
    expect(sessionStorage.getItem(KEY)).not.toBeNull();
  });
});

describe('Save and the look', () => {
  // Only MARROW may choose one for now.
  const MARROW = { ...ORG, slug: 'of-blood-and-bones' };
  const colour = JSON.stringify({ 'heading-color': '#a80d14' });
  const drawn = JSON.stringify({
    'heading-color': '#a80d14',
    'org-look': 'drawn',
  });

  async function save(
    org: typeof ORG,
    edit: () => void,
    answer: { tokenOverrides: string | null }
  ) {
    updateBrandingCommand.mockImplementation(async () => answer);
    component = mount(BrandPage, {
      target: document.body,
      props: { data: { org } } as never,
    });
    flushSync();
    brandingRemote().land({ ...BRANDING, tokenOverrides: colour });
    flushSync();
    edit();
    flushSync();
    document
      .querySelector<HTMLButtonElement>('[data-testid="stub-save"]')
      ?.click();
    await settle();
    return updateBrandingCommand.mock.calls.at(-1)?.[0] as {
      look?: string;
      tokenOverrides: string;
    };
  }
  const setLook = (overrides: string) =>
    brandEditor.updateField('tokenOverrides', JSON.parse(overrides));

  test('a tab open since before Drawn was chosen says nothing of it, then shows it', async () => {
    const sent = await save(
      MARROW,
      () => brandEditor.updateField('primaryColor', '#111111'),
      { tokenOverrides: drawn }
    );
    expect(sent.look).toBeUndefined();
    expect(brandEditor.pending?.tokenOverrides['org-look']).toBe('drawn');
    expect(brandEditor.isDirty).toBe(false);
  });

  test('a look chosen here is asked for by name', async () => {
    const sent = await save(MARROW, () => setLook(drawn), {
      tokenOverrides: drawn,
    });
    expect(sent.look).toBe('drawn');
    expect(brandEditor.isDirty).toBe(false);
  });

  test('a space that may not have one never sends it', async () => {
    const sent = await save(ORG, () => setLook(drawn), {
      tokenOverrides: drawn,
    });
    expect(sent.look).toBeUndefined();
  });
});

describe('leaving with unsaved changes', () => {
  test('a confirmed Discard throws the draft away', () => {
    mountEdited();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const cancel = vi.fn();

    leaveGuard()({ cancel });
    flushSync();

    expect(cancel).not.toHaveBeenCalled();
    expect(brandEditor.isDirty).toBe(false);
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  test('a reload leaves the asking to the browser and keeps the draft', () => {
    mountEdited();
    // Were the browser to show it, OK would throw the draft away.
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const cancel = vi.fn();

    leaveGuard()({ type: 'leave', cancel });
    flushSync();

    expect(ask).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
    expect(sessionStorage.getItem(KEY)).not.toBeNull();
  });

  test('declining stays on the page with the draft kept', () => {
    mountEdited();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const cancel = vi.fn();

    leaveGuard()({ cancel });
    flushSync();

    expect(cancel).toHaveBeenCalled();
    expect(brandEditor.pending?.primaryColor).toBe('#111111');
    expect(sessionStorage.getItem(KEY)).not.toBeNull();
  });
});

describe('a stored override the save would refuse (Codex-403d3)', () => {
  /** The page, with a brand whose stored overrides are as given. */
  function mountStored(
    tokenOverrides: Record<string, unknown>,
    darkTokenOverrides: Record<string, unknown>
  ) {
    component = mount(BrandPage, {
      target: document.body,
      props: { data: { org: ORG } } as never,
    });
    flushSync();
    brandingRemote().land({
      ...BRANDING,
      tokenOverrides: JSON.stringify(tokenOverrides),
      darkTokenOverrides: JSON.stringify(darkTokenOverrides),
    });
    flushSync();
  }

  const clickSave = async () => {
    document
      .querySelector<HTMLButtonElement>('[data-testid="stub-save"]')
      ?.click();
    await settle();
  };

  test('is dropped on load, so Save sends a map the schema accepts', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    updateBrandingCommand.mockResolvedValue({});
    mountStored(
      {
        'heading-color': '#112233',
        'x; position: fixed': 'red',
        'shadow-color': 'red; scale: 3',
        // Older JSON may hold a number, which has always rendered.
        'text-scale': 1.2,
      },
      { 'heading-color': 'url(https://evil.example/x.png)' }
    );

    expect(brandEditor.saved?.tokenOverrides).toEqual({
      'heading-color': '#112233',
      'text-scale': '1.2',
    });
    expect(brandEditor.saved?.darkTokenOverrides).toBeNull();
    expect(brandEditor.isDirty).toBe(false);
    const drops = warn.mock.calls.filter(([message]) =>
      String(message).includes('the save would refuse')
    );
    // The org and the well-formed keys, so a support read can find them;
    // never a value, and never a key that is itself crafted.
    expect(drops.map(([, context]) => context)).toEqual([
      {
        organizationId: ORG.id,
        field: 'tokenOverrides',
        dropped: 2,
        keys: ['shadow-color'],
      },
      {
        organizationId: ORG.id,
        field: 'darkTokenOverrides',
        dropped: 1,
        keys: ['heading-color'],
      },
    ]);

    brandEditor.updateField('primaryColor', '#111111');
    flushSync();
    await clickSave();

    expect(updateBrandingCommand).toHaveBeenCalledTimes(1);
    const sent = updateBrandingCommand.mock.calls[0]?.[0];
    expect(sent?.tokenOverrides).toBe(
      JSON.stringify({ 'heading-color': '#112233', 'text-scale': '1.2' })
    );
    expect(sent?.darkTokenOverrides).toBe('');
    // The brand stays saveable: what the page sends, the worker accepts.
    expect(
      updateBrandingSchema.safeParse({
        tokenOverrides: sent?.tokenOverrides,
        darkTokenOverrides: sent?.darkTokenOverrides,
      }).success
    ).toBe(true);
  });

  test('keeps the first entries up to the limit on load, so the brand still saves', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    updateBrandingCommand.mockResolvedValue({});
    const stored = Object.fromEntries(
      Array.from({ length: TOKEN_OVERRIDE_MAX_ENTRIES + 1 }, (_, i) => [
        `key-${i}`,
        'red',
      ])
    );
    mountStored(stored, {});

    const kept = brandEditor.saved?.tokenOverrides ?? {};
    expect(Object.keys(kept)).toHaveLength(TOKEN_OVERRIDE_MAX_ENTRIES);
    expect(kept).not.toHaveProperty(`key-${TOKEN_OVERRIDE_MAX_ENTRIES}`);
    const drops = warn.mock.calls.filter(([message]) =>
      String(message).includes('the save would refuse')
    );
    expect(drops.map(([, context]) => context)).toEqual([
      {
        organizationId: ORG.id,
        field: 'tokenOverrides',
        dropped: 1,
        keys: [`key-${TOKEN_OVERRIDE_MAX_ENTRIES}`],
      },
    ]);

    brandEditor.updateField('primaryColor', '#111111');
    flushSync();
    await clickSave();
    const sent = updateBrandingCommand.mock.calls[0]?.[0];
    expect(
      updateBrandingSchema.safeParse({ tokenOverrides: sent?.tokenOverrides })
        .success
    ).toBe(true);
  });

  test('a refused save shows the forwarded message, not a generic failure', async () => {
    const error = vi.spyOn(toast, 'error');
    // What the command throws for a forwarded 4xx: kit's HttpError, which is
    // not an Error, so `err.message` never reached the toast before. The
    // worker's message is generic; its `details` name the key for an API
    // client, and the studio never sends a refused entry (its load drops
    // them), so the toast shows the message alone.
    updateBrandingCommand.mockRejectedValue({
      status: 400,
      body: { message: 'Invalid request data' },
    });
    mountStored({ 'heading-color': '#112233' }, {});
    brandEditor.updateField('primaryColor', '#111111');
    flushSync();
    await clickSave();

    expect(error).toHaveBeenCalledWith('Invalid request data');
  });
});
