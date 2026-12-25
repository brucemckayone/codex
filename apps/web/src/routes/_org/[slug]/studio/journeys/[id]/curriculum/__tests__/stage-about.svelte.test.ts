/**
 * Studio → Journeys → Curriculum: a stage's "A little more", the two or three
 * sentences its sales page shows under its one line.
 *
 * The save replaces every stage at once, and leaves alone a field that is left
 * out, so what matters is what is sent: the words, `null` for words taken
 * away, and nothing at all when the server never said what they were.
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
    current: [],
    error: undefined,
    loading: false,
  })),
  saveCourseCurriculum: fixtures.save,
}));

import { setPage } from '$lib/components/support/__fixtures__/app-state.mock.svelte';
import CurriculumPage from '../+page.svelte';

const stage = (n: number, over: Record<string, unknown> = {}) => ({
  id: `00000000-0000-4000-8000-00000000040${n}`,
  name: `Stage ${n}`,
  gloss: null,
  about: null,
  practices: [],
  ...over,
});

let component: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  setPage('/studio/journeys/page-1/curriculum', { id: 'page-1' });
  fixtures.save.mockReset();
  fixtures.save.mockImplementation(async ({ stages }) => ({
    courseId: 'course-1',
    stages: stages.map((s: Record<string, unknown>) => ({ ...s })),
  }));
});

afterEach(() => {
  if (component) unmount(component);
  component = null;
  document.body.innerHTML = '';
});

function open(...stages: ReturnType<typeof stage>[]) {
  fixtures.curriculum = { courseId: 'course-1', stages };
  component = mount(CurriculumPage, {
    target: document.body,
    props: { data: { org: { name: 'Hollow Oak Films' } } } as never,
  });
  flushSync();
  [...document.querySelectorAll('button')]
    .find((b) => b.textContent?.includes('Stage 1'))
    ?.click();
  flushSync();
}

const field = <T extends HTMLElement>(label: string) => {
  const id = [...document.querySelectorAll('label')].find(
    (l) => l.textContent === label
  )?.htmlFor;
  return document.getElementById(id ?? '') as T;
};
const box = () => field<HTMLTextAreaElement>('A little more');

function write(el: HTMLInputElement | HTMLTextAreaElement, words: string) {
  el.value = words;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

async function save() {
  [...document.querySelectorAll('button')]
    .find((b) => b.textContent?.trim() === 'Save')
    ?.click();
  await vi.waitFor(() => expect(fixtures.save).toHaveBeenCalledTimes(1));
  return fixtures.save.mock.calls[0]?.[0].stages;
}

describe('a stage’s "A little more"', () => {
  test('shows what is there, and counts it against the limit beside the box', () => {
    open(stage(1, { about: 'You arrive.' }));
    expect(box().value).toBe('You arrive.');
    expect(box().maxLength).toBe(320);
    const hint = document.getElementById(
      box().getAttribute('aria-describedby') ?? ''
    );
    expect(hint?.textContent?.replace(/\s+/g, ' ')).toContain('11 of 320');
    write(box(), 'You arrive. You rest.');
    expect(hint?.textContent?.replace(/\s+/g, ' ')).toContain('21 of 320');
  });

  test('is saved trimmed, and every other stage keeps its own', async () => {
    open(stage(1), stage(2, { about: 'The dark.' }));
    write(box(), '  You arrive.  ');
    const sent = await save();
    expect(sent.map((s: { about: unknown }) => s.about)).toEqual([
      'You arrive.',
      'The dark.',
    ]);
  });

  test('emptied, it is cleared', async () => {
    open(stage(1, { about: 'You arrive.' }));
    write(box(), '   ');
    expect((await save())[0].about).toBeNull();
  });

  test('never sent by the server: a save of something else says nothing of it', async () => {
    open(stage(1, { about: undefined }));
    write(field<HTMLInputElement>('Stage name'), 'Arriving');
    const [sent] = await save();
    expect(sent.name).toBe('Arriving');
    expect(sent.about).toBeUndefined();
  });
});

describe('the order of the stages', () => {
  test('is said as it is: the portal leads, and nothing is locked', () => {
    open(stage(1), stage(2, { name: 'Listening' }));
    const page = document.body.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(page).toContain('then Listening');
    expect(page).toContain('can open any practice, in any stage');
    expect(page).not.toMatch(/opens once|the gate/i);
  });
});
