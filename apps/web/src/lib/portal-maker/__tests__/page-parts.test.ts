/** The parts of a page by one set of names: a drawn page's own, and today's chapters. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GO_EVENT } from '$lib/components/portal-page/drawn/props';
import {
  findPart,
  goToPart,
  partInView,
  partOf,
  watchParts,
} from '../page-parts';

const DRAWN = `
  <section id="start" data-part="start"><h1>A</h1></section>
  <section id="stage-1" data-part="stage-1"><p id="gloss">x</p></section>
  <section id="after" data-part="after"></section>
  <section id="price" data-part="price"></section>`;
const one = (n: number) =>
  `<div class="pp-stage__one" id="s${n}"><p>x</p></div>`;
const TODAY = `<div class="pp-scroll">
  <section class="pp-ch" data-kind="hero" id="hero"></section>
  <section class="pp-ch" data-kind="problem" id="problem"></section>
  <section class="pp-ch" data-kind="curriculum" id="fold1"><h2 id="over">y</h2>${one(1)}${one(2)}${one(3)}</section>
  <section class="pp-ch" data-kind="curriculum" id="fold2">${one(4)}</section>
  <section class="pp-ch" data-kind="pricing" id="pricing"><b id="cost">£</b></section>
</div>`;
const on = (html: string) => {
  document.body.innerHTML = html;
};
const at = (part: string) => findPart(document, part)?.id ?? null;
const by = (id: string) => partOf(document.getElementById(id) ?? document.body);

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('a part of the page', () => {
  it('is found where a drawn page names it, and not where it doesn’t', () => {
    on(DRAWN);
    expect(at('start')).toBe('start');
    expect(at('stage-1')).toBe('stage-1');
    expect(at('stage-2')).toBeNull();
    expect(at('guide')).toBeNull();
    expect(by('gloss')).toBe('stage-1');
    expect(partOf(document.body)).toBeNull();
  });

  it('is found among today’s chapters, where three stages may share a screen', () => {
    on(TODAY);
    expect(at('start')).toBe('hero');
    expect(at('why')).toBe('problem');
    expect(at('stage-3')).toBe('fold1');
    expect(at('stage-4')).toBe('fold2');
    expect(at('stage-5')).toBeNull();
    expect(at('price')).toBe('pricing');
    expect(at('voices')).toBeNull();
    expect(by('cost')).toBe('price');
    expect(by('s2')).toBe('stage-2');
    expect(by('s4')).toBe('stage-4');
    // Between them, it is the first on that screen.
    expect(by('over')).toBe('stage-1');
  });
});

describe('a part that is said inside another', () => {
  const AROUND = `<div class="dp"><section id="start" data-part="start"></section>
    <section id="whole" data-part="whole"><p data-word="forYou" id="say">x</p></section>
    <section id="after" data-part="after"></section></div>`;

  it('is where its words are, by its own name', () => {
    on(AROUND);
    expect(findPart(document, 'why')?.id).toBe('whole');
    expect(partOf(document.getElementById('say') as Element)).toBe('why');
    const here = document.querySelector<HTMLElement>('.dp');
    if (here) here.dataset.here = 'whole';
    expect(partInView(document)).toBe('why');
  });

  it('is not every list of the stages: without those words it is nobody’s', () => {
    on(AROUND.replace('data-word="forYou"', ''));
    expect(findPart(document, 'why')).toBeNull();
    expect(partOf(document.getElementById('say') as Element)).toBe('whole');
  });

  it('is its own part where the page has one', () => {
    on(`${AROUND}<section id="why" data-part="why"></section>`);
    expect(findPart(document, 'why')?.id).toBe('why');
  });
});

describe('going to one', () => {
  it('moves the page itself, and says when it has no such part', () => {
    on(DRAWN);
    const moved = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    expect(goToPart(document, 'price')).toBe(true);
    expect(moved).toHaveBeenCalledTimes(1);
    // Said together here: the one stands where the other is asked for.
    expect(goToPart(document, 'why')).toBe(true);
    expect(goToPart(document, 'voices')).toBe(false);
    expect(moved).toHaveBeenCalledTimes(2);
  });

  it('is to the ways to pay, where the price begins with the title again', () => {
    on(
      `<section id="price" data-part="price"><h2>A</h2><div id="ways"></div></section>`
    );
    const from = (id: string, top: number) =>
      vi
        .spyOn(
          document.getElementById(id) as HTMLElement,
          'getBoundingClientRect'
        )
        .mockReturnValue({ top } as DOMRect);
    from('price', 100);
    from('ways', 900);
    const moved = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    goToPart(document, 'price');
    expect(moved).toHaveBeenCalledWith(expect.objectContaining({ top: 900 }));
  });

  it('is left to a page that moves itself', () => {
    on(`<div class="dp"><i data-part="stage-1"></i>${DRAWN}</div>`);
    // Named twice: the part itself, not a piece of it.
    expect(at('stage-1')).toBe('stage-1');
    const moved = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const asked: unknown[] = [];
    document.querySelector('.dp')?.addEventListener(GO_EVENT, (event) => {
      asked.push((event as CustomEvent).detail);
      event.preventDefault();
    });
    expect(goToPart(document, 'why')).toBe(true);
    expect(asked).toEqual([{ part: 'after' }]);
    expect(moved).not.toHaveBeenCalled();
  });

  it('moves today’s page inside its own window', () => {
    on(TODAY);
    const scroller = document.querySelector('.pp-scroll') as HTMLElement;
    const inside = vi.fn();
    scroller.scrollTo = inside as never;
    const outside = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    expect(goToPart(document, 'price')).toBe(true);
    expect(inside).toHaveBeenCalledTimes(1);
    expect(outside).not.toHaveBeenCalled();
  });
});

describe('the part in view', () => {
  /** Each lies so far down the window, one screen high. */
  const lie = (tops: Record<string, number>) => {
    for (const [id, top] of Object.entries(tops)) {
      const el = document.getElementById(id) as HTMLElement;
      el.getBoundingClientRect = () =>
        ({ top, bottom: top + innerHeight }) as DOMRect;
    }
  };

  it('is the one a quarter down, on either kind of page', () => {
    on(DRAWN);
    lie({ start: -700, 'stage-1': 68, after: 836, price: 1604 });
    expect(partInView(document)).toBe('stage-1');
    lie({ start: -200, 'stage-1': 568 });
    expect(partInView(document)).toBe('start');
    on(TODAY);
    lie({ hero: -900, problem: -100, fold1: 668 });
    expect(partInView(document)).toBe('why');
  });

  it('is what the page itself says, where it says so', async () => {
    on(`<div class="dp"><div data-here="start"></div>${DRAWN}</div>`);
    lie({ start: -700, 'stage-1': 0, after: 768, price: 1536 });
    const heard: string[] = [];
    const stop = watchParts(document, (part) => heard.push(part));
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    await frame();
    // Nothing scrolls on such a page: it says so as somebody walks on.
    const here = document.querySelector<HTMLElement>('[data-here]');
    if (here) here.dataset.here = 'stage-2';
    await frame();
    await frame();
    expect(heard).toEqual(['start', 'stage-2']);
    stop();
    if (here) here.dataset.here = 'price';
    await frame();
    await frame();
    expect(heard).toHaveLength(2);
  });

  it('is told once for each, also when the page scrolls in a box of its own', async () => {
    on(TODAY);
    lie({ hero: 0, problem: 768 });
    const heard: string[] = [];
    const stop = watchParts(document, (part) => heard.push(part));
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const scroll = async () => {
      document.querySelector('.pp-scroll')?.dispatchEvent(new Event('scroll'));
      await frame();
    };
    await frame();
    await scroll();
    lie({ hero: -768, problem: 0 });
    await scroll();
    await scroll();
    expect(heard).toEqual(['start', 'why']);
    stop();
    lie({ hero: 0, problem: 768 });
    await scroll();
    expect(heard).toHaveLength(2);
  });
});
