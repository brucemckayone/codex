/**
 * The builder's frame tells a creator what a Drawn space does otherwise: over
 * the canvas, in the list and in the panel. The canvas is a stub here; its own
 * test draws the notices.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type KitSection, sampleContext } from '$lib/page-builder/kit';
import { starterSection } from '$lib/page-builder/kit/model/template';
import { pageBuilder } from '$lib/page-builder/page-builder-store.svelte';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const layout = vi.hoisted(() => ({ org: null as unknown }));
vi.mock('$app/state', () => ({
  page: {
    url: new URL('http://space.lvh.me/studio/journeys/p/page'),
    params: {},
    get data() {
      return { org: layout.org };
    },
  },
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), beforeNavigate: vi.fn() }));
vi.mock('./Canvas.svelte', () => import('./__fixtures__/CanvasStub.svelte'));
vi.mock(
  './SectionInspector.svelte',
  () => import('./__fixtures__/InspectorStub.svelte')
);
vi.mock(
  './SectionGallery.svelte',
  () => import('./__fixtures__/CanvasStub.svelte')
);
vi.mock(
  './StylePanel.svelte',
  () => import('./__fixtures__/CanvasStub.svelte')
);
vi.mock(
  '$lib/components/page-builder/PageMediaPanel.svelte',
  () => import('./__fixtures__/CanvasStub.svelte')
);
vi.mock(
  '$lib/components/page-builder/PagePricingPanel.svelte',
  () => import('./__fixtures__/CanvasStub.svelte')
);
vi.mock(
  '$lib/components/page-builder/PageSeoPanel.svelte',
  () => import('./__fixtures__/CanvasStub.svelte')
);

import BuilderShell from './BuilderShell.svelte';
import { NARROW_QUERY } from './editor-state';

const space = (slug: string, look: string | null) => ({
  slug,
  brandFineTune: {
    tokenOverrides: look ? JSON.stringify({ 'org-look': look }) : null,
  },
});

let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  pageBuilder.close();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

function onAPhone() {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: media === NARROW_QUERY,
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function show(
  org: unknown,
  sections?: KitSection[],
  opened: Record<string, unknown> = {},
  state: Record<string, unknown> = {}
) {
  layout.org = org;
  const context = sampleContext();
  const all = sections ?? [
    starterSection('problem', { courseTitle: context.course.title }, () => 'p'),
  ];
  pageBuilder.open('page-1', {
    pageType: 'course',
    slug: 'p',
    title: context.course.title,
    status: 'draft',
    subjectType: 'course',
    subjectId: 'c',
    brandOverrides: null,
    design: { style: 'bold' },
    sections: all,
  } as never);
  pageBuilder.selectSection(all[0]?.id ?? null);
  app = mount(BuilderShell, {
    target: document.body,
    props: {
      orgDomain: 'space',
      ...opened,
      session: {
        page: { design: { style: 'bold' }, sections: all },
        context,
        status: 'draft',
        busy: null,
        saveStatus: 'idle',
        stale: false,
        contextError: false,
        contextSettled: true,
        offerRead: 'read',
        ...state,
      },
    } as never,
  });
  flushSync();
}

const canvas = () =>
  document.querySelector('[data-notice="drawn"]')?.textContent;
const mark = () => document.querySelector('.outline__state')?.textContent;
const panel = () =>
  document.querySelector('[data-stub="inspector"]')?.textContent;

describe('BuilderShell, in a space that is Drawn', () => {
  it('says the picture is today’s page, marks starter words and hands the panel its note', () => {
    show(space('of-blood-and-bones', 'drawn'));
    expect(canvas()).toBe(
      'This is today’s page. Preview shows the one your visitors see.'
    );
    expect(mark()).toBe('Not written yet');
    expect(panel()).toContain('These are our starter words');
  });

  it('says nothing over a page with nothing on it', () => {
    show(space('of-blood-and-bones', 'drawn'), []);
    expect(canvas()).toBeUndefined();
  });
});

describe('BuilderShell, anywhere else', () => {
  it('a space that may be Drawn and is not: the picture is right, so nothing over it', () => {
    show(space('of-blood-and-bones', null));
    expect(canvas()).toBeUndefined();
    expect(mark()).toBe('Not written yet');
  });

  it('a space that may not choose: nothing at all, even with the look stored', () => {
    show(space('hollow-oak', 'drawn'));
    expect(canvas()).toBeUndefined();
    expect(mark()).toBeUndefined();
    expect(panel()).toBe('');
  });
});

describe('BuilderShell, the side panel', () => {
  const space1 = space('hollow-oak', null);
  const side = () => document.querySelector<HTMLElement>('.shell__side');
  const drawer = () => document.querySelector<HTMLElement>('.shell__inspector');
  const press = (selector: string, words?: string) => {
    const all = [...document.querySelectorAll<HTMLElement>(selector)];
    const one = words
      ? all.find((el) => el.textContent?.trim() === words)
      : all[0];
    if (!one) throw new Error(`nothing to press: ${selector} ${words ?? ''}`);
    one.click();
    flushSync();
  };

  it('is open beside the page on a wide screen, and stays when a section is picked', () => {
    show(space1);
    expect(side()?.hidden).toBe(false);
    press('.outline__main');
    expect(side()?.hidden).toBe(false);
    expect(drawer()?.hidden).toBe(false);
  });

  it('waits to be asked for on a phone, so the page and its notices are what shows', () => {
    onAPhone();
    show(space1);
    expect(side()?.hidden).toBe(true);
    press('.shell__bar-button', 'Show panel');
    expect(side()?.hidden).toBe(false);
  });

  it('is there at once on a phone when the link was to one of its tabs', () => {
    onAPhone();
    show(space1, undefined, { initialTab: 'offer' });
    expect(side()?.hidden).toBe(false);
  });

  it('makes way on a phone for the section that is picked, or the inspector asked for', () => {
    onAPhone();
    show(space1);
    press('.shell__bar-button', 'Show panel');
    press('.outline__main');
    expect(side()?.hidden).toBe(true);
    expect(drawer()?.hidden).toBe(false);

    press('.shell__bar-button', 'Hide inspector');
    press('.shell__bar-button', 'Show panel');
    press('.shell__bar-button', 'Show inspector');
    expect(side()?.hidden).toBe(true);
    expect(drawer()?.hidden).toBe(false);
  });

  it('comes back for the Style tab the inspector sends a creator to', () => {
    show(space1);
    pageBuilder.selectSection(null);
    press('.shell__bar-button', 'Hide panel');
    expect(side()?.hidden).toBe(true);
    press('.page-inspector__button');
    expect(side()?.hidden).toBe(false);
    expect(
      document.querySelector('.shell__tab[data-state="active"]')?.textContent
    ).toBe('Style');
  });
});

describe('BuilderShell, after a publish that was turned down', () => {
  const said = () =>
    document.querySelector('.topbar__save')?.textContent?.trim() ?? '';

  it('does not say the page could not be saved when nothing is unsaved', () => {
    show(
      space('hollow-oak', null),
      undefined,
      {},
      {
        saveStatus: 'error',
        isDirty: false,
      }
    );
    expect(said()).toBe('');
  });

  it('says so, with Retry, while something is', () => {
    show(
      space('hollow-oak', null),
      undefined,
      {},
      {
        saveStatus: 'error',
        isDirty: true,
      }
    );
    expect(said()).toContain('Retry');
  });
});
