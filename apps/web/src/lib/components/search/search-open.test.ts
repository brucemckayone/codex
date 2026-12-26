/** Which Search button a key grows the screen out of. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shownSearchButton } from './search-open';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

/** The buttons a page has; one with no box is not shown. */
function page(...buttons: { is: string; shown?: boolean }[]) {
  for (const { is, shown = true } of buttons) {
    const button = document.createElement('button');
    if (is.startsWith('.')) button.className = is.slice(1);
    else button.dataset.seek = is;
    vi.spyOn(button, 'getClientRects').mockReturnValue(
      (shown ? [{}] : []) as unknown as DOMRectList
    );
    document.body.appendChild(button);
  }
}
const which = (wide: boolean) => {
  const button = shownSearchButton(wide) as HTMLElement | null;
  return button && (button.dataset.seek ?? button.className);
};

describe('the Search button a key opens it from', () => {
  it('is the dock’s on a phone, and the bar’s on a desktop', () => {
    page({ is: 'dock' }, { is: 'bar', shown: false });
    expect(which(false)).toBe('dock');
    document.body.replaceChildren();
    page({ is: 'dock', shown: false }, { is: 'bar' });
    expect(which(true)).toBe('bar');
  });

  it('is the bar’s on a phone too, where there is no dock: a visitor’s', () => {
    page({ is: 'bar' });
    expect(which(false)).toBe('bar');
  });

  it('is none that is not shown', () => {
    page({ is: '.dock__search', shown: false });
    expect(which(false)).toBeNull();
  });
});
