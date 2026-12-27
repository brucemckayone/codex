/**
 * The cursor's place in a name the page has drawn. The page's letters are given
 * boxes here, ten wide and twenty tall, a row for each `data-row`: what is
 * tested is which letter the cursor is at, not how a browser sets type.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hushAround } from '../hush';
import { caretAt, chosenIn, indexNear, inkAt } from '../title-ink';

const TALL = 20;
const WIDE = 10;

function boxes(this: Range): DOMRect[] {
  const node = this.startContainer as Text;
  const row = node.parentElement?.closest<HTMLElement>('[data-row]');
  const name = node.parentElement?.closest('h1');
  if (!name) return [];
  const y = Number(row?.dataset.row ?? 0) * TALL;
  // Every letter before it on the same row, spaces too.
  const texts = document.createTreeWalker(row ?? name, 4);
  let x = 0;
  for (let t = texts.nextNode(); t && t !== node; t = texts.nextNode())
    x += (t as Text).data.length * WIDE;
  x += this.startOffset * WIDE;
  const width = (this.endOffset - this.startOffset) * WIDE;
  return [new DOMRect(x, y, width, TALL)];
}
const was = Range.prototype.getClientRects;
beforeEach(() => {
  Range.prototype.getClientRects = boxes as never;
});
afterEach(() => {
  Range.prototype.getClientRects = was;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const name = (html: string): HTMLElement => {
  document.body.innerHTML = `<h1>${html}</h1>`;
  return document.querySelector('h1') as HTMLElement;
};
/** Two rows, as a page breaks it: the space between them is not on either. */
const ROWS =
  '<span data-row="0">The long</span> <span data-row="1">exhale</span>';
const spot = (el: Element, typed: string, index: number) => {
  const at = caretAt(el, typed, index);
  return at && [at.x, at.y];
};

describe('the cursor', () => {
  it('stands after the last letter, wherever the page has put it', () => {
    expect(spot(name('Ash'), 'Ash', 3)).toEqual([30, 0]);
    expect(spot(name(ROWS), 'The long exhale', 15)).toEqual([60, 20]);
  });

  it('stands before a word on that word’s own row, and after one on its', () => {
    const el = name(ROWS);
    expect(spot(el, 'The long exhale', 9)).toEqual([0, 20]);
    expect(spot(el, 'The long exhale', 8)).toEqual([80, 0]);
    expect(spot(el, 'The long exhale', 0)).toEqual([0, 0]);
  });

  it('is felt to move for a space at the very end, which no page draws', () => {
    const el = name('Ash');
    const [x] = spot(el, 'Ash ', 4) ?? [];
    expect(x).toBeGreaterThan(30);
  });

  it('does not mind how the page spaces the letters, nor what it puts between them', () => {
    expect(spot(name('\n   Ash\n  '), 'Ash', 3)).toEqual([70, 0]);
    expect(spot(name('un\u00adfold'), 'unfold', 2)).toEqual([20, 0]);
    expect(spot(name('a b'), 'a    b', 6)).toEqual([30, 0]);
  });

  it('never stands inside one letter made of two halves', () => {
    const el = name('a🜂b');
    expect(spot(el, 'a🜂b', 3)).toEqual([30, 0]);
    expect(indexNear(el, 'a🜂b', 12, 5)).toBe(1);
    expect(indexNear(el, 'a🜂b', 28, 5)).toBe(3);
  });

  it('is nowhere while nothing is drawn', () => {
    expect(caretAt(name(''), '', 0)).toBeNull();
  });
});

describe('its colour', () => {
  afterEach(() => {
    document.elementFromPoint = (() => null) as never;
  });
  const inks = (html: string) => {
    document.body.innerHTML = html;
    const ink = document.querySelector('b');
    return { x: 10, y: 0, height: 20, ink };
  };
  const under = (on: string) => {
    document.elementFromPoint = vi.fn(() => document.querySelector(on));
  };

  it('is the ink that is seen there, of a text that stands in two', () => {
    const spot = inks(
      `<p class="two"><span id="first"><b>A line</b></span><i>A line</i></p><p id="over">x</p>`
    );
    under('#first');
    expect(inkAt(spot)?.tagName).toBe('B');
    // Cut away here, the first is not what a press would find.
    under('.two');
    expect(inkAt(spot)?.tagName).toBe('I');
    expect(document.elementFromPoint).toHaveBeenCalledWith(10, 10);
    under('#over');
    expect(inkAt(spot)?.tagName).toBe('B');
  });

  it('is the letters’ own everywhere else', () => {
    const spot = inks('<p><b>A line</b><i>x</i></p>');
    under('p');
    expect(inkAt(spot)?.tagName).toBe('B');
    expect(inkAt({ ...spot, ink: null })).toBeNull();
  });
});

describe('a text in pieces', () => {
  it('is one text, read from the first to the last', () => {
    const el = name('<span>The long</span><span>exhale</span>');
    const pieces = [...el.children];
    for (const at of [0, 5, 9, 15])
      expect(caretAt(pieces, 'The long exhale', at)).toMatchObject({
        x: caretAt(el, 'The long exhale', at)?.x,
        y: caretAt(el, 'The long exhale', at)?.y,
      });
    expect(chosenIn(pieces, 'The long exhale', 4, 11)).toEqual(
      chosenIn(el, 'The long exhale', 4, 11)
    );
  });
});

describe('a press', () => {
  it('is at the nearest letter, on the row that was pressed', () => {
    const el = name(ROWS);
    const at = (x: number, y: number) => indexNear(el, 'The long exhale', x, y);
    expect(at(-50, 5)).toBe(0);
    expect(at(12, 5)).toBe(1);
    expect(at(500, 5)).toBe(8);
    // The start of the second word is after the space, not before it.
    expect(at(1, 25)).toBe(9);
    expect(at(500, 90)).toBe(15);
  });
});

describe('what is chosen', () => {
  it('has a box on each row it is on, and none when it is nothing', () => {
    const el = name(ROWS);
    expect(chosenIn(el, 'The long exhale', 4, 11)).toEqual([
      { x: 40, y: 0, width: 40, height: 20 },
      { x: 0, y: 20, width: 20, height: 20 },
    ]);
    expect(chosenIn(el, 'The long exhale', 4, 4)).toEqual([]);
  });
});

describe('every other word', () => {
  it('waits, and the name does not: nor its second copy in another ink', () => {
    document.body.innerHTML = `
      <div class="two"><h1><span>Quiet</span> water</h1><div aria-hidden="true"><span>Quiet</span> water</div></div>
      <p>A line</p><img alt="" /><script>let a = 1;</script>
      <div aria-hidden="true"><b>Another</b></div>`;
    const el = document.querySelector('h1') as HTMLElement;
    hushAround(document.body, el);
    const hushed = [...document.querySelectorAll('[data-hush]')].map(
      (e) => e.textContent
    );
    expect(hushed).toEqual(['A line', 'Another']);
    // A word that becomes the name's is heard again.
    const line = document.querySelector('p') as HTMLElement;
    el.replaceChildren(line);
    hushAround(document.body, el);
    expect(line.hasAttribute('data-hush')).toBe(false);
  });
});
