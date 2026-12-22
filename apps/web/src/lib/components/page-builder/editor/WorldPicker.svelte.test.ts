/**
 * WorldPicker (Codex-4mxee.10.1): the Style tab's "Its world". A pick names
 * the world; nothing picked shows Mist and says so; the stages step within
 * the portal's own count. jsdom has no WebGL2, so each tile keeps its ground
 * (the world itself is world-gl.test.ts's).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import WorldPicker from './WorldPicker.svelte';

let app: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});

function render(value: 'mist' | 'depths' | 'water' | 'night' | null) {
  const onchoose = vi.fn();
  app = mount(WorldPicker, {
    target: document.body,
    props: { value, cover: null, stageCount: 4, onchoose },
  });
  flushSync();
  return onchoose;
}

const tiles = () => [
  ...document.querySelectorAll<HTMLButtonElement>('.wpk__tile'),
];

describe('WorldPicker', () => {
  it('offers the four worlds; a press names its world', () => {
    const onchoose = render('water');
    expect(tiles().map((t) => t.dataset.world)).toEqual([
      'mist',
      'depths',
      'water',
      'night',
    ]);
    tiles()[3]?.click();
    expect(onchoose).toHaveBeenCalledWith('night');
  });

  it('presses the chosen world only, and says nothing of the default', () => {
    render('depths');
    expect(tiles().map((t) => t.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
    expect(document.querySelector('.wpk__default')).toBeNull();
  });

  it('with nothing picked, Mist is pressed and marked as the default', () => {
    render(null);
    const mist = tiles()[0];
    expect(mist?.getAttribute('aria-pressed')).toBe('true');
    expect(mist?.querySelector('.wpk__default')).not.toBeNull();
    expect(document.querySelectorAll('.wpk__note').length).toBe(3);
  });

  it('steps through its own stages, no further', () => {
    render('night');
    const [earlier, later] = [
      ...document.querySelectorAll<HTMLButtonElement>('.wpk__step'),
    ];
    const at = () => document.querySelector('.wpk__at')?.textContent?.trim();
    expect(earlier?.disabled).toBe(true);
    expect(at()).toBe('Stage I of 4');
    for (let i = 0; i < 5; i++) {
      later?.click();
      flushSync();
    }
    expect(at()).toBe('Stage IV of 4');
    expect(later?.disabled).toBe(true);
  });
});
