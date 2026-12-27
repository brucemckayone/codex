/**
 * How dark the wall is, from the page as it stands. There is no layout here, so
 * a plain one stands in for it: every element is a line under the one before
 * it, and as tall as all that is in it.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PORTALS } from '$lib/portals/sales/__fixtures__/portals';
import { portalDocumentOf } from '$lib/portals/sales/document';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import { MARROW } from '../brand';
import { depthAt, measure } from './measure';
import Touch from './Touch.svelte';

vi.mock('./inside', () => ({ makeInside: () => null }));
vi.mock('./plain', () => ({ makePlain: () => null }));

const LINE = 70;
let page: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {} }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { status: 'loaded', ready: Promise.resolve() },
  });
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  const at = new Map<Element, readonly [number, number]>();
  const read = (el: Element): readonly [number, number] => {
    if (!at.has(el)) {
      let y = 0;
      const walk = (one: Element): void => {
        const from = y;
        y += LINE;
        for (const child of one.children) walk(child);
        at.set(one, [from, y - from]);
      };
      walk(document.body);
    }
    return at.get(el) ?? [0, 0];
  };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const [y, h] = read(this);
      return new DOMRect(0, y, 1440, h);
    }
  );
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return read(this)[1];
    }
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1440);
});
afterEach(async () => {
  if (page) await unmount(page);
  page = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// It went nearly black within 18 px once: over the opening in the stage's wall, and not over the stage.
it.each([
  4, 6,
])('darkens over the whole of every stage on the way down, %i stages', (n) => {
  const { stages } = PORTALS.many;
  page = mount(Touch, {
    target: document.body,
    props: {
      doc: portalDocumentOf({ ...PORTALS.many, stages: stages.slice(0, n) }),
      brand: MARROW,
      signedIn: false,
      links: { home: '/', signIn: '/', you: '/', portals: '/', checkout: '/c' },
      guideImage: null,
      film: null,
    },
  });
  flushSync();
  const root = document.querySelector<HTMLElement>('.dp-touch');
  const layout = root && measure(root, null, () => 1);
  if (!layout) throw new Error('Nothing was measured');
  const overs = layout.parts.filter(({ el }) => el.matches('.over'));
  expect(overs).toHaveLength(n - 3);
  overs.forEach(({ t, b }, j) => {
    const dark = (k: number) => 0.24 + 0.64 * ((j + k) / overs.length) ** 1.15;
    expect(b - t).toBeGreaterThan(layout.H);
    expect(depthAt(layout.depths, t + 0.62 * (b - t))).toBeCloseTo(
      dark(0.6),
      5
    );
    expect(depthAt(layout.depths, b - 0.06 * layout.H)).toBeCloseTo(dark(1), 5);
  });
});
