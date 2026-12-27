/**
 * Studio → Journeys → Curriculum: a save closes a portal's free practices to
 * anyone outside it, so the page names them before it happens. Which ones is
 * the server's word (`leavesLibrary`); the page never works it out.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const fixtures = vi.hoisted(() => ({
  curriculum: null as unknown,
  options: [] as unknown[],
  save: vi.fn(),
  portal: vi.fn(),
}));

vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn() }));
vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);
vi.mock('$lib/remote/journeys.remote', () => ({
  getCourseCurriculum: vi.fn(() => ({
    current: fixtures.curriculum,
    error: undefined,
    loading: false,
  })),
  listCurriculumContentOptions: vi.fn(() => ({
    current: fixtures.options,
    error: undefined,
    loading: false,
  })),
  saveCourseCurriculum: fixtures.save,
  getJourneyForBuilder: fixtures.portal,
}));

import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import CurriculumPage from '../+page.svelte';

const practice = (n: number, title: string, leavesLibrary?: boolean) => ({
  contentId: `00000000-0000-4000-8000-00000000030${n}`,
  title,
  contentType: 'video',
  status: 'published',
  thumbnailUrl: null,
  leavesLibrary,
});
const stage = (...practices: ReturnType<typeof practice>[]) => ({
  id: '00000000-0000-4000-8000-000000000401',
  name: 'Arriving',
  gloss: null,
  about: null,
  practices,
});

let component: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  setPage('/studio/journeys/page-1/curriculum', { id: 'page-1' });
  fixtures.options = [];
  fixtures.save.mockReset();
  fixtures.portal.mockReset();
  fixtures.portal.mockReturnValue({ current: { status: 'published' } });
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

function open(...practices: ReturnType<typeof practice>[]) {
  fixtures.curriculum = {
    courseId: 'c',
    joinable: true,
    stages: [stage(...practices)],
  };
  component = mount(CurriculumPage, {
    target: document.body,
    props: { data: { org: { name: 'Hollow Oak Films' } } } as never,
  });
  flushSync();
}

const buttons = () => [...document.querySelectorAll('button')];
const press = (words: string) => {
  buttons()
    .find((b) => b.textContent?.trim() === words)
    ?.click();
  flushSync();
};
const saveButton = () =>
  buttons().find((b) => b.textContent?.trim() === 'Save');
const atTheSave = () => document.getElementById('ce-leaving')?.textContent;
const marked = () =>
  [...document.querySelectorAll('.prow__leaves')].map(
    (el) => el.parentElement?.querySelector('.prow__title')?.textContent
  );

/** Something to save, that is not about the practices. */
function changeTheStage() {
  buttons()
    .find((b) => b.textContent?.includes('Arriving'))
    ?.click();
  flushSync();
  const name = document.querySelector<HTMLInputElement>('#stage-name');
  if (!name) throw new Error('no name box');
  name.value = 'Arriving home';
  name.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

describe('what a curriculum save takes out of the library', () => {
  test('is marked beside each piece and named at the Save, before anything is changed', () => {
    open(
      practice(1, 'Body Scan', true),
      practice(2, 'Breathwork', false),
      practice(3, 'Walking', true)
    );
    expect(marked()).toEqual(['Body Scan', 'Walking']);
    expect(atTheSave()).toBe(
      'Saving takes 2 pieces out of your library and topics: Body Scan and Walking. They stay open in this portal.'
    );
    expect(saveButton()?.getAttribute('aria-describedby')).toBe('ce-leaving');
  });

  test('a piece just added from the library counts, before the first save', () => {
    fixtures.options = [practice(4, 'Night Sit', true)];
    open(practice(2, 'Breathwork', false));
    press('Add a practice');
    buttons()
      .find((b) => b.textContent?.includes('Night Sit'))
      ?.click();
    flushSync();
    expect(marked()).toEqual(['Night Sit']);
    expect(atTheSave()).toContain('Saving takes 1 piece out');
    expect(atTheSave()).toContain('Night Sit. It stays open in this portal.');
  });

  test('a portal nobody can join: it does not say they stay open', () => {
    open(practice(1, 'Body Scan', true));
    (fixtures.curriculum as { joinable: boolean }).joinable = false;
    if (component) unmount(component);
    component = mount(CurriculumPage, {
      target: document.body,
      props: { data: { org: { name: 'Hollow Oak Films' } } } as never,
    });
    flushSync();
    expect(atTheSave()).toContain('Nobody new can join this portal yet');
    expect(atTheSave()).not.toContain('stays open');
  });

  test('a draft portal: says who can open them until it is published', () => {
    fixtures.portal.mockReturnValue({ current: { status: 'draft' } });
    open(practice(1, 'Breath', true));
    const said = document.getElementById('ce-leaving')?.textContent ?? '';
    expect(said).toContain('Until you publish this portal');
    expect(said).not.toContain('stays open');
  });

  test('nothing would leave: it is not asked, and nothing is said', () => {
    fixtures.portal.mockReturnValue({ current: { status: 'draft' } });
    open(practice(1, 'Breath', false));
    expect(fixtures.portal).not.toHaveBeenCalled();
    expect(document.getElementById('ce-leaving')?.textContent).toBe('');
  });

  test('taken out of the portal again, it is no longer named', () => {
    open(practice(1, 'Body Scan', true));
    document
      .querySelector<HTMLButtonElement>('[aria-label="Remove practice"]')
      ?.click();
    flushSync();
    expect(atTheSave()).toBe('');
  });

  test('a server that does not say: the page names nothing', () => {
    open(practice(1, 'Body Scan'), practice(2, 'Breathwork'));
    expect(marked()).toEqual([]);
    expect(atTheSave()).toBe('');
    expect(saveButton()?.getAttribute('aria-describedby')).toBeNull();
  });

  test('saved: they have left, so nothing is said of them any more', async () => {
    open(practice(1, 'Body Scan', true));
    changeTheStage();
    fixtures.save.mockResolvedValue({
      courseId: 'c',
      stages: [stage(practice(1, 'Body Scan', false))],
    });
    saveButton()?.click();
    await vi.waitFor(() => expect(marked()).toEqual([]));
    expect(atTheSave()).toBe('');
  });
});
