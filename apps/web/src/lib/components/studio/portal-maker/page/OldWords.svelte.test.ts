import type { PortalDoc } from '@codex/shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import OldWords from './OldWords.svelte';

let component: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (component) unmount(component);
  component = null;
});
function show(oldWords: PortalDoc['oldWords']) {
  component = mount(OldWords, {
    target: document.body,
    props: { doc: { oldWords } } as never,
  });
  flushSync();
  return component as unknown as { show: () => void };
}

describe('the words of the old page', () => {
  it('are folded until they are wanted, by the part they stood in, all of them', () => {
    Element.prototype.scrollIntoView = vi.fn();
    const it = show([
      { part: 'faq', title: true, text: 'You may ask' },
      { part: 'button', title: false, text: 'Walk in' },
      { part: 'faq', title: false, text: 'Two lines\nof it' },
    ]);
    const fold = document.querySelector('details');
    expect(fold?.open).toBe(false);
    it.show();
    expect(fold?.open).toBe(true);
    expect(document.activeElement?.tagName).toBe('SUMMARY');
    const parts = [...document.querySelectorAll('section')].map((s) =>
      s.textContent?.replace(/ +/g, ' ').trim()
    );
    expect(parts).toHaveLength(2);
    expect(parts[0]).toContain('Questions');
    expect(parts[0]).toContain('You may ask');
    expect(parts[0]).toContain('Two lines\nof it');
    expect(parts[1]).toContain('Walk in');
  });

  it('are not spoken of when there are none', () => {
    const it = show([]);
    expect(document.querySelector('details')).toBeNull();
    expect(() => it.show()).not.toThrow();
  });
});
