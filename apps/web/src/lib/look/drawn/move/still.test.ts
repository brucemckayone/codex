/**
 * The page that is leaving, kept: what is on the screen, where it stood, and
 * nothing in it that plays, loads, takes the focus, is read out or is found
 * by name. Where things stand is written on them here (`data-box`), since
 * nothing is laid out in jsdom.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawsAgain } from './redraw';
import { copyDrawing, takeStill } from './still';

function stand(html: string) {
  document.body.innerHTML = `
    <div class="org-layout" style="background-color: rgb(250, 243, 230)">
      <main id="main-content" data-box="0 -300 1024 2000">${html}</main>
    </div>`;
  const main = document.querySelector('main') as HTMLElement;
  const layout = document.querySelector('.org-layout') as HTMLElement;
  return { main, still: takeStill(main, layout) };
}

beforeEach(() => {
  vi.stubGlobal('scrollY', 300);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      // Where the copy of something came to lie, if that is not where it was.
      const lies = this.closest('.dr-was') && this.getAttribute('data-lies');
      const [x, y, w, h] = (
        lies ||
        this.getAttribute('data-box') ||
        '0 0 10 10'
      )
        .split(' ')
        .map(Number);
      return new DOMRect(x, y, w, h);
    }
  );
  const real = getComputedStyle;
  vi.stubGlobal('getComputedStyle', (el: Element, part?: string) =>
    part ? ({ height: 'auto' } as CSSStyleDeclaration) : real(el)
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('the copy of the page that leaves', () => {
  it('cannot be reached or read out, and lies over the page at its scroll', () => {
    const { main, still } = stand('<p>Words</p>');
    expect(still.el.inert).toBe(true);
    expect(still.el.getAttribute('aria-hidden')).toBe('true');
    expect(main.lastElementChild).toBe(still.el);
    expect(still.el.scrollTop).toBe(300);
    expect(still.el.textContent).toContain('Words');
  });

  it('covers what comes until it is opened', () => {
    const { still } = stand('<p>Words</p>');
    expect(still.el.style.backgroundColor).toBe('rgb(250, 243, 230)');
    still.open();
    expect(still.el.style.backgroundColor).not.toBe('rgb(250, 243, 230)');
  });

  it('is as dim as the page had become while the next one loaded', () => {
    expect(stand('<p>Words</p>').still.dim).toBe(1);
    // The rule is for what lies in the page's box itself, so not for its copy.
    document.head.innerHTML = '<style>main > * { opacity: 0.8 }</style>';
    const { still } = stand('<p>Words</p>');
    document.head.innerHTML = '';
    expect(still.dim).toBe(0.8);
    expect(
      still.el.querySelector<HTMLElement>('.dr-was__page')?.style.opacity
    ).toBe('0.8');
  });

  it('leaves the page itself as it was', () => {
    const page = '<h1 id="top">Breath</h1><input name="q" value="a">';
    const { main, still } = stand(page);
    still.el.remove();
    expect(main.innerHTML).toBe(page);
  });

  it('is not found by name: Kit asks for these right after the change', () => {
    const { still } = stand(`
      <h1 id="top">Breath</h1>
      <input id="q" name="q" autofocus data-testid="q" form="f">
      <label for="q">Find</label>
      <button id="b" autofocus>Go</button>`);
    for (const name of [
      'id',
      'name',
      'autofocus',
      'data-testid',
      'form',
      'for',
    ]) {
      expect(still.el.querySelectorAll(`[${name}]`), name).toHaveLength(0);
    }
  });

  it('does not unset the choice somebody made', () => {
    const { main, still } = stand(`
      <input type="radio" name="size" value="1">
      <input type="radio" name="size" value="2" checked>`);
    const [, real] = main.querySelectorAll<HTMLInputElement>(':scope > input');
    expect(real?.checked).toBe(true);
    const [, copy] = still.el.querySelectorAll<HTMLInputElement>('input');
    expect(copy?.checked).toBe(true);
  });

  it('shows what was typed and chosen, which is not in the markup', () => {
    document.body.innerHTML = `
      <div class="org-layout"><main>
        <input value=""><textarea></textarea>
        <select><option>One<option>Two</select>
      </main></div>`;
    const main = document.querySelector('main') as HTMLElement;
    (main.querySelector('input') as HTMLInputElement).value = 'breath';
    (main.querySelector('textarea') as HTMLTextAreaElement).value = 'a note';
    (main.querySelector('select') as HTMLSelectElement).selectedIndex = 1;
    const { el } = takeStill(main, main.parentElement as HTMLElement);
    expect(el.querySelector('input')?.value).toBe('breath');
    expect(el.querySelector('textarea')?.value).toBe('a note');
    expect(el.querySelector('select')?.selectedIndex).toBe(1);
  });

  it('plays, loads and runs nothing', () => {
    const { still } = stand(`
      <video poster="/cover.webp" autoplay><source src="/a.mp4"></video>
      <audio src="/a.mp3" autoplay></audio>
      <iframe src="/elsewhere"></iframe>
      <script>window.ran = true</script>
      <link rel="stylesheet" href="/x.css">`);
    expect(
      still.el.querySelectorAll('video, audio, source, iframe, script, link')
    ).toHaveLength(0);
    // A film that has not begun shows its cover.
    expect(still.el.querySelector('img')?.getAttribute('src')).toContain(
      'cover.webp'
    );
  });

  it('keeps a picture in the size and the file it was shown in', () => {
    document.body.innerHTML =
      '<div class="org-layout"><main><img class="c" style="width: 320.4px" src="/s.webp" loading="lazy" srcset="/l.webp 2x"></main></div>';
    const main = document.querySelector('main') as HTMLElement;
    const image = main.querySelector('img') as HTMLImageElement;
    Object.defineProperty(image, 'currentSrc', { value: '/l.webp' });
    const { el } = takeStill(main, main.parentElement as HTMLElement);
    const copy = el.querySelector('img');
    expect(copy?.getAttribute('src')).toBe('/l.webp');
    expect(copy?.hasAttribute('srcset')).toBe(false);
    expect(copy?.hasAttribute('loading')).toBe(false);
    expect(copy?.decoding).toBe('sync');
    expect(copy?.style.width).toBe('320.4px');
  });

  it('keeps only the room of what was off the screen', () => {
    const { main, still } = stand(`
      <section class="seen" data-box="0 0 1024 300"><p>Here</p></section>
      <section class="below" data-box="0 3000 1024 300"><p>Far down</p></section>`);
    const below = still.el.querySelector<HTMLElement>('.below');
    expect(below?.childNodes).toHaveLength(0);
    expect(below?.style.visibility).toBe('hidden');
    expect(still.el.querySelector('.seen')?.textContent).toBe('Here');
    expect(main.querySelector('.below')?.textContent).toBe('Far down');
  });

  it('gives back the margin that is lost with what was emptied', () => {
    const { still } = stand(`
      <div data-box="0 0 1000 10"></div>
      <section class="above" style="height: 300px" data-box="0 -900 1000 300"><p>Up there</p></section>
      <section data-box="0 -570 1000 700" data-lies="0 -573 1000 700"><p>Here</p></section>`);
    expect(still.el.querySelector<HTMLElement>('.above')?.style.height).toBe(
      '303px'
    );
  });

  it('does not load or play what was off the screen either', () => {
    const { still } = stand(`
      <video data-box="0 3000 640 360" src="/a.mp4" autoplay></video>
      <iframe data-box="0 3000 640 360" src="/elsewhere"></iframe>
      <img data-box="0 3000 640 360" src="/a.webp">`);
    expect(still.el.querySelectorAll('video, iframe, img')).toHaveLength(0);
    expect(still.el.querySelectorAll('div:empty')).toHaveLength(3);
  });

  it('keeps the words of what stands on a line of them: emptied, it would stand lower', () => {
    const { still } = stand(`
      <p><a style="display: inline-flex" data-box="0 900 90 44">All of it</a></p>
      <div style="display: flex; align-items: baseline"><h2 data-box="0 900 90 44">Head</h2></div>`);
    expect(still.el.querySelector('a')?.textContent).toBe('All of it');
    expect(still.el.querySelector('h2')?.textContent).toBe('Head');
  });

  it('puts a row as far along as it was', () => {
    document.body.innerHTML =
      '<div class="org-layout"><main><ul class="row"><li>1</li></ul></main></div>';
    const main = document.querySelector('main') as HTMLElement;
    (main.querySelector('ul') as HTMLElement).scrollLeft = 240;
    const { el } = takeStill(main, main.parentElement as HTMLElement);
    expect(el.querySelector('ul')?.scrollLeft).toBe(240);
  });

  it('asks a drawn canvas to draw again before it is copied', () => {
    document.body.innerHTML =
      '<div class="org-layout"><main><canvas width="20" height="10"></canvas></main></div>';
    const main = document.querySelector('main') as HTMLElement;
    const canvas = main.querySelector('canvas') as HTMLCanvasElement;
    const order: string[] = [];
    drawsAgain(canvas, () => order.push('drawn'));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: (from: unknown) =>
        order.push(from === canvas ? 'copied' : '?'),
    } as never);
    takeStill(main, main.parentElement as HTMLElement);
    expect(order).toEqual(['drawn', 'copied']);
  });

  it('leaves the place of a canvas empty when nobody can draw it again: it would be black', () => {
    document.body.innerHTML =
      '<div class="org-layout"><main><canvas width="20" height="10"></canvas></main></div>';
    const main = document.querySelector('main') as HTMLElement;
    const real = main.querySelector('canvas');
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      function (this: HTMLCanvasElement) {
        return (this === real ? null : { drawImage }) as never;
      }
    );
    const { el } = takeStill(main, main.parentElement as HTMLElement);
    expect(el.querySelector('canvas')).not.toBeNull();
    expect(drawImage).not.toHaveBeenCalled();
  });

  it('leaves out a dialog, which is over the page', () => {
    const { still } = stand(
      '<p>Words</p><dialog open data-box="0 0 300 700">The path</dialog>'
    );
    expect(still.el.querySelector('dialog')).toBeNull();
    expect(still.el.textContent).toContain('Words');
    expect(still.el.textContent).not.toContain('The path');
  });

  it('is only the paper under a dialog that hides the whole page', () => {
    const all = `0 0 ${innerWidth} ${innerHeight}`;
    const { still } = stand(
      `<p>Words</p><dialog open data-box="${all}">Finished</dialog>`
    );
    expect(still.el.textContent).toBe('');
    expect(still.parts()).toHaveLength(0);
    expect(still.el.style.backgroundColor).toBe('rgb(250, 243, 230)');
    // The app's own stands under the body, beside the page.
    const over = (box: string) => {
      const { main } = stand('<p>Words</p>');
      const one = document.createElement('div');
      one.setAttribute('role', 'dialog');
      one.setAttribute('data-box', box);
      document.body.appendChild(one);
      return takeStill(main, main.parentElement as HTMLElement).el.textContent;
    };
    expect(over(all)).toBe('');
    // A drawer beside which the page is still seen hides nothing.
    expect(over(`0 0 ${innerWidth - 300} ${innerHeight}`)).toContain('Words');
    // Nor does one that is shut.
    const shut = stand(
      `<p>Words</p><dialog data-box="${all}">Finished</dialog>`
    );
    expect(shut.still.el.textContent).toContain('Words');
  });

  it('says which copy is whose', () => {
    const { main, still } = stand('<h2 class="t">Breath</h2>');
    const real = main.querySelector('h2') as Element;
    expect(still.twin(real)).toBe(still.el.querySelector('h2'));
    expect(still.twin(document.body)).toBeNull();
  });
});

describe('the copy of a drawing', () => {
  const svg = `
    <svg><defs><clipPath id="edge"><path/></clipPath></defs>
      <path clip-path="url(#edge)"/><use href="#edge"/><path fill="url(#other)"/>
    </svg>`;

  it('refers to its own parts, under names of its own', () => {
    document.body.innerHTML = svg;
    const real = document.querySelector('svg') as Element;
    const copy = copyDrawing(real);
    const id = copy.querySelector('clipPath')?.id ?? '';
    expect(id).not.toBe('');
    expect(id).not.toBe('edge');
    expect(copy.querySelector('[clip-path]')?.getAttribute('clip-path')).toBe(
      `url(#${id})`
    );
    expect(copy.querySelector('use')?.getAttribute('href')).toBe(`#${id}`);
    // Something drawn once for the whole page keeps its name.
    expect(copy.querySelector('[fill]')?.getAttribute('fill')).toBe(
      'url(#other)'
    );
    expect(real.querySelector('clipPath')?.id).toBe('edge');
  });

  it('gives two copies different names', () => {
    document.body.innerHTML = svg;
    const real = document.querySelector('svg') as Element;
    const names = [copyDrawing(real), copyDrawing(real)].map(
      (one) => one.querySelector('clipPath')?.id
    );
    expect(new Set(names).size).toBe(2);
  });
});
