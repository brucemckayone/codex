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
});

function show(org: unknown, sections?: KitSection[]) {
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
