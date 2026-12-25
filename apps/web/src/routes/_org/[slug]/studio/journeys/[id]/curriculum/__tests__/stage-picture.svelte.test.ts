/**
 * Studio → Journeys → Curriculum: a stage's own picture. It is saved the
 * moment it is chosen, apart from the curriculum, so what matters is that the
 * two never undo each other, and that a stage with no id yet is not offered
 * one.
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const fixtures = vi.hoisted(() => ({
  curriculum: null as unknown,
  save: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn() }));
vi.mock(
  '$app/state',
  () => import('$lib/components/support/__fixtures__/app-state.mock.svelte')
);
vi.mock('$lib/remote/journeys.remote', async () => {
  const { createFakeRemoteForm } = await import(
    '$tests/utils/fake-remote-form.svelte'
  );
  return {
    getCourseCurriculum: vi.fn(() => ({
      current: fixtures.curriculum,
      error: undefined,
      loading: false,
    })),
    listCurriculumContentOptions: vi.fn(() => ({
      current: [],
      error: undefined,
      loading: false,
    })),
    saveCourseCurriculum: fixtures.save,
    uploadPortalPictureForm: { for: () => createFakeRemoteForm() },
    removePortalPicture: fixtures.remove,
  };
});

import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import CurriculumPage from '../+page.svelte';

const PICTURE = 'https://cdn.test/stages/one/md.webp';
const PRACTICE = 'https://cdn.test/media/first/md.webp';
const stage = (n: number, over: Record<string, unknown> = {}) => ({
  id: `00000000-0000-4000-8000-00000000040${n}`,
  name: `Stage ${n}`,
  gloss: null,
  about: null,
  pictureUrl: null,
  practices: [],
  ...over,
});
const practice = {
  contentId: '00000000-0000-4000-8000-000000000501',
  title: 'Breath',
  contentType: 'video',
  status: 'published',
  thumbnailUrl: PRACTICE,
};

let component: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  setPage('/studio/journeys/page-1/curriculum', { id: 'page-1' });
  fixtures.remove.mockReset();
  fixtures.save.mockReset();
});
afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

function press(words: string): void {
  [...document.querySelectorAll('button')]
    .find((b) => b.textContent?.includes(words))
    ?.click();
  flushSync();
}

function open(
  stages: ReturnType<typeof stage>[],
  slug = 'of-blood-and-bones'
): void {
  fixtures.curriculum = { courseId: 'course-1', stages };
  component = mount(CurriculumPage, {
    target: document.body,
    props: { data: { org: { name: 'MARROW', slug } } } as never,
  });
  flushSync();
  press('Stage 1');
}

const box = () => document.querySelector('.picture');
const says = () => box()?.textContent?.replace(/\s+/g, ' ') ?? '';

describe('a stage’s own picture', () => {
  test('is offered only where the pages that show it may be chosen', () => {
    open([stage(1)], 'hollow-oak');
    expect(document.getElementById('stage-about')).not.toBeNull();
    expect(box()).toBeNull();
  });

  test('with none: says which stands there, the practice’s or nothing', () => {
    // As the page picks it: published, and with a picture to show.
    open([
      stage(1, {
        practices: [
          { ...practice, contentId: 'a', status: 'draft', thumbnailUrl: 'no' },
          { ...practice, contentId: 'b', thumbnailUrl: null },
          practice,
        ],
      }),
    ]);
    expect(says()).toContain('a picture from its practices stands here');
    expect(box()?.querySelector('img')?.getAttribute('src')).toBe(PRACTICE);
    if (component) unmount(component);
    open([stage(1)]);
    expect(says()).toContain('shows its words alone');
  });

  test('a stage not saved yet is told to save first', () => {
    open([stage(1)]);
    press('Add a stage');
    expect(says()).toContain('Save first');
    expect(box()?.querySelector('button')).toBeNull();
  });

  test('never sent by the server: claims nothing', () => {
    open([stage(1, { pictureUrl: undefined })]);
    expect(says()).not.toContain('No picture yet');
    expect(box()?.querySelector('button')?.disabled).toBe(true);
  });

  test('is no part of the save, and a save meanwhile does not lose the answer', async () => {
    let answer: (result: unknown) => void = () => {};
    fixtures.remove.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    // The save's own answer was read before the picture went.
    fixtures.save.mockImplementation(async () => ({
      courseId: 'course-1',
      stages: [stage(1, { pictureUrl: PICTURE })],
    }));
    open([stage(1, { pictureUrl: PICTURE })]);
    const name = document.getElementById('stage-name') as HTMLInputElement;
    name.value = 'Arriving';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    press('Remove');
    expect(fixtures.remove).toHaveBeenCalledTimes(1);
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Save')
      ?.click();
    await vi.waitFor(() => expect(box()).toBeNull());
    expect(fixtures.save.mock.calls[0]?.[0].stages[0]).not.toHaveProperty(
      'pictureUrl'
    );
    answer({ outcome: 'removed' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    press('Stage 1');
    expect(says()).toContain('No picture yet');
  });
});
