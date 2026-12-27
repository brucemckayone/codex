import type { PageBuilderState, PageSection } from '@codex/shared-types';
import { PORTAL_PAGE_IDS } from '@codex/validation/pure';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getBodyFonts, getHeadingFonts } from '$lib/brand-editor/font-catalog';
import { STYLES, sampleContext } from '$lib/page-builder/kit';
import {
  PAGE_STYLE_IDS,
  type PageStyleId,
  SECTION_TYPE_IDS,
} from '$lib/page-builder/kit/model/ids';
import { upgradePage } from '$lib/page-builder/kit/model/upgrade';
import { pageBuilder } from '$lib/page-builder/page-builder-store.svelte';
import { DRAWN_PAGES } from '$lib/portals/sales/drawn-pages';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';
import SectionGallery from './SectionGallery.svelte';
import StylePanel from './StylePanel.svelte';

/** The space whose page this is: any other space unless a test says so. */
const space = vi.hoisted(() => ({ org: null as unknown }));
vi.mock('$app/state', () => ({
  page: {
    get data() {
      return { org: space.org };
    },
  },
}));

const PAGE_ID = '00000000-0000-4000-8000-0000000000b8';
const HERO: PageSection = {
  id: 'h',
  type: 'hero',
  enabled: true,
  props: { heading: 'Quiet hours, every morning' },
};

let app: ReturnType<typeof mount> | null = null;

class OnScreen {
  constructor(private readonly callback: IntersectionObserverCallback) {}
  observe(target: Element): void {
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
  unobserve(): void {}
  disconnect(): void {}
}

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', OnScreen);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (app) unmount(app);
  app = null;
  pageBuilder.close();
  sessionStorage.clear();
  localStorage.clear();
  space.org = null;
  document.body.innerHTML = '';
});

function open(
  brandOverrides: PageBuilderState['brandOverrides'] = null,
  style: PageStyleId = 'bold',
  pageId = PAGE_ID
): void {
  pageBuilder.open(pageId, {
    pageType: 'course',
    slug: 'quiet-hours',
    title: 'Quiet Hours',
    status: 'draft',
    subjectType: 'course',
    subjectId: 'course-1',
    brandOverrides,
    design: { style },
    sections: [HERO],
  } as PageBuilderState);
}

function renderStyle(): void {
  app = mount(StylePanel, {
    target: document.body,
    props: {
      get page() {
        const pending = pageBuilder.pending;
        return upgradePage({
          design: pending?.design,
          sections: pending?.sections,
        });
      },
      get brandOverrides() {
        return pageBuilder.pending?.brandOverrides ?? null;
      },
      context: sampleContext(),
    },
  });
  flushSync();
}

// `Element | Document`, not `ParentNode`: this project's ambient Workers types
// declare their own `ParentNode` (HTMLRewriter's), which a DOM node is not.
// `Element`, not `HTMLElement`, so one `el()` can scope another.
function el<T extends Element = HTMLElement>(
  selector: string,
  root: Element | Document = document
): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
}

describe('StylePanel', () => {
  it('shows each Style as this page’s own hero and writes the one chosen', () => {
    open();
    renderStyle();
    const cards = [
      ...document.querySelectorAll<HTMLButtonElement>('.style-card'),
    ];
    expect(cards.map((c) => c.dataset.style)).toEqual([...PAGE_STYLE_IDS]);
    const soft = el('.style-card[data-style="soft"]');
    expect(el('.lp', soft).dataset.lpStyle).toBe('soft');
    expect(soft.textContent).toContain('Quiet hours, every morning');
    expect(
      el('.style-card[data-style="bold"]').getAttribute('aria-pressed')
    ).toBe('true');

    soft.click();
    flushSync();
    expect(pageBuilder.pending?.design?.style).toBe('soft');
    expect(
      el('.style-card[data-style="soft"]').getAttribute('aria-pressed')
    ).toBe('true');
  });

  it('sets a page colour through the brand picker and clears it back to the organisation', () => {
    open();
    renderStyle();
    const [primary] = document.querySelectorAll<HTMLElement>('.brand-colour');
    expect(primary.textContent).toContain('From your organisation’s brand');

    el<HTMLButtonElement>('.brand-colour__button', primary).click();
    flushSync();
    const hex = el<HTMLInputElement>(
      '.brand-colour__picker input.color-input__field',
      primary
    );
    hex.value = '#123456';
    hex.dispatchEvent(new Event('input', { bubbles: true }));
    hex.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    flushSync();
    expect(pageBuilder.pending?.brandOverrides).toEqual({
      primaryColor: '#123456',
    });
    expect(primary.textContent).toContain('This page only');

    el<HTMLButtonElement>('.brand-colour__reset', primary).click();
    flushSync();
    expect(pageBuilder.pending?.brandOverrides).toBeNull();
  });

  it('shows a font set for this page and clears it', () => {
    open({ fontHeading: 'Fraunces' });
    renderStyle();
    const [heading] = document.querySelectorAll<HTMLElement>('.brand-font');
    expect(heading.textContent).toContain('This page only');
    expect(heading.textContent).toContain('Fraunces');
    el<HTMLButtonElement>('.brand-font__reset', heading).click();
    flushSync();
    expect(pageBuilder.pending?.brandOverrides).toBeNull();
  });
});

describe('StylePanel — Its world (Codex-4mxee.10.1)', () => {
  it('shows Mist as the default, and a pick goes in the page design, undoable', () => {
    open();
    renderStyle();
    expect(
      el('.wpk__tile[data-world="mist"]').getAttribute('aria-pressed')
    ).toBe('true');
    el('.wpk__tile[data-world="night"]').click();
    flushSync();
    expect(pageBuilder.pending?.design).toEqual({
      style: 'bold',
      world: 'night',
    });
    expect(
      el('.wpk__tile[data-world="night"]').getAttribute('aria-pressed')
    ).toBe('true');
    expect(pageBuilder.isDirty).toBe(true);
    pageBuilder.undo();
    flushSync();
    expect(pageBuilder.pending?.design).toEqual({ style: 'bold' });
  });
});

describe('StylePanel — the fonts a Style suggests', () => {
  // Whichever Styles suggest a pair today: the Style WPs choose them.
  const suggesting = PAGE_STYLE_IDS.find((id) => STYLES[id].fonts);
  const plain = PAGE_STYLE_IDS.find((id) => !STYLES[id].fonts);
  if (!suggesting || !plain) throw new Error('needs one Style of each kind');
  const pair = STYLES[suggesting].fonts as { heading: string; body: string };

  const row = () => document.querySelector<HTMLElement>('.style-fonts__row');

  it('appears only on choosing a Style that suggests fonts, and changes no font by itself', () => {
    open(null, plain);
    renderStyle();
    expect(row()).toBeNull();

    el<HTMLButtonElement>(`.style-card[data-style="${suggesting}"]`).click();
    flushSync();
    expect(pageBuilder.pending?.design?.style).toBe(suggesting);
    expect(row()?.textContent).toContain(
      `This Style suggests ${pair.heading} and ${pair.body}.`
    );
    // The sample sets the page's own headline in the suggested face.
    const sample = el('.style-fonts__heading');
    expect(sample.textContent?.trim()).toBe('Quiet hours, every morning');
    expect(sample.style.fontFamily).toContain(pair.heading);
    expect(pageBuilder.pending?.brandOverrides).toBeNull();
  });

  it('writes both fonts as ONE undoable step, which the font fields can undo', () => {
    open(null, suggesting);
    renderStyle();
    el<HTMLButtonElement>('.style-fonts__use').click();
    flushSync();
    expect(pageBuilder.pending?.brandOverrides).toEqual({
      fontHeading: pair.heading,
      fontBody: pair.body,
    });
    expect(row()).toBeNull();
    const [heading, body] =
      document.querySelectorAll<HTMLElement>('.brand-font');
    expect(heading.textContent).toContain('This page only');
    expect(body.textContent).toContain('This page only');

    pageBuilder.undo();
    flushSync();
    expect(pageBuilder.pending?.brandOverrides).toBeNull();
    expect(row()).not.toBeNull();

    pageBuilder.redo();
    flushSync();
    el<HTMLButtonElement>('.brand-font__reset', heading).click();
    flushSync();
    expect(pageBuilder.pending?.brandOverrides).toEqual({
      fontBody: pair.body,
    });
    expect(row()).not.toBeNull();
  });

  it('stays away while the page already renders the pair, as its own or the organisation’s', () => {
    open({ fontHeading: pair.heading, fontBody: pair.body }, suggesting);
    renderStyle();
    expect(row()).toBeNull();
    if (app) unmount(app);
    app = null;
    pageBuilder.close();

    const layout = document.createElement('div');
    layout.className = 'org-layout';
    layout.style.setProperty('--brand-font-heading', `'${pair.heading}'`);
    layout.style.setProperty('--brand-font-body', `'${pair.body}'`);
    // `appendChild`: the ambient Workers types retype `append` (see `el`).
    document.body.appendChild(layout);
    open(null, suggesting);
    renderStyle();
    expect(row()).toBeNull();
  });

  describe('“Keep my fonts”', () => {
    const other = PAGE_STYLE_IDS.find(
      (id) => id !== suggesting && STYLES[id].fonts
    );
    if (!other) throw new Error('needs two Styles that suggest fonts');
    const keep = () => el<HTMLButtonElement>('.style-fonts__keep');
    const reopen = (style: PageStyleId, pageId = PAGE_ID) => {
      if (app) unmount(app);
      app = null;
      pageBuilder.close();
      open(null, style, pageId);
      renderStyle();
    };
    // The panel remembers a decline for the visit at module scope, which
    // outlives a test, so each test declines on a page of its own.
    const pageOf = (n: number) => `00000000-0000-4000-8000-0000000000c${n}`;
    const refuseStorage = () => {
      const refuse = () => {
        throw new DOMException('Storage is disabled', 'SecurityError');
      };
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    };

    it('declines the pair for this page and Style, changes no font, and is remembered', () => {
      open(null, suggesting, pageOf(1));
      renderStyle();
      expect(keep().textContent?.trim()).toBe('Keep my fonts');
      keep().click();
      flushSync();
      expect(row()).toBeNull();
      expect(pageBuilder.pending?.brandOverrides).toBeNull();
      // Stored in this browser, for later visits…
      expect(
        localStorage.getItem(`lp-keep-fonts:${pageOf(1)}:${suggesting}`)
      ).toBe('1');
      // …and back to the page later: still declined.
      reopen(suggesting, pageOf(1));
      expect(row()).toBeNull();
      // Another Style's pair is still offered, on this page…
      el<HTMLButtonElement>(`.style-card[data-style="${other}"]`).click();
      flushSync();
      expect(row()?.textContent).toContain(
        `This Style suggests ${STYLES[other].fonts?.heading}`
      );
      // …and this Style's on another page.
      reopen(suggesting, '00000000-0000-4000-8000-0000000000b9');
      expect(row()).not.toBeNull();
    });

    it('stays declined on a later visit, from what this browser stored', () => {
      localStorage.setItem(`lp-keep-fonts:${pageOf(2)}:${suggesting}`, '1');
      open(null, suggesting, pageOf(2));
      renderStyle();
      expect(row()).toBeNull();
    });

    it('hands focus back to the Style it was about, whichever answer is given', async () => {
      open(null, suggesting, pageOf(3));
      renderStyle();
      const card = el(`.style-card[data-style="${suggesting}"]`);
      keep().focus();
      keep().click();
      await tick();
      await Promise.resolve();
      expect(document.activeElement).toBe(card);

      reopen(other);
      el<HTMLButtonElement>('.style-fonts__use').click();
      await tick();
      await Promise.resolve();
      expect(document.activeElement).toBe(
        el(`.style-card[data-style="${other}"]`)
      );
    });

    it('without storage, offers the pair as before and still declines it for this visit', () => {
      refuseStorage();
      open(null, suggesting, pageOf(4));
      renderStyle();
      // A store that cannot be read hides nothing…
      expect(row()).not.toBeNull();
      // …and a refused write still takes the row away, without an error.
      keep().click();
      flushSync();
      expect(row()).toBeNull();
    });

    it('without storage, a declined pair stays declined when the Style tab is left and opened again', () => {
      refuseStorage();
      open(null, suggesting, pageOf(5));
      renderStyle();
      keep().click();
      flushSync();
      expect(row()).toBeNull();
      // Another tab: the shell unmounts the panel, and mounts it again on return.
      if (app) unmount(app);
      app = null;
      renderStyle();
      expect(row()).toBeNull();
    });
  });

  it('suggests only fonts the page’s font fields offer', () => {
    const headings = new Set(getHeadingFonts().map((font) => font.family));
    const bodies = new Set(getBodyFonts().map((font) => font.family));
    for (const id of PAGE_STYLE_IDS) {
      const fonts = STYLES[id].fonts;
      if (!fonts) continue;
      expect(headings.has(fonts.heading), `${id} heading`).toBe(true);
      expect(bodies.has(fonts.body), `${id} body`).toBe(true);
    }
  });
});

describe('StylePanel — Adjust the Style (Codex-61zsk.59)', () => {
  const dial = (dialId: string, step = '') =>
    el<HTMLButtonElement>(
      `.dial__step[data-dial="${dialId}"][data-step="${step}"]`
    );
  const noteOf = (button: HTMLElement) =>
    document
      .getElementById(button.getAttribute('aria-describedby') ?? '')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim() ?? '';
  const status = () => el('[role="status"]').textContent?.trim();
  const settle = async () => {
    flushSync();
    await tick();
    flushSync();
  };

  it('names each dial’s own step after the Style, and pressing it takes the dial off', () => {
    open();
    renderStyle();
    expect(el('.dials__title').textContent).toBe('Adjust Bold');
    for (const id of ['colour', 'corners', 'spacing', 'motion']) {
      expect(dial(id).textContent?.trim()).toBe('Bold’s, the Style’s own');
      expect(dial(id).getAttribute('aria-pressed')).toBe('true');
    }
    dial('colour', 'muted').click();
    flushSync();
    expect(pageBuilder.pending?.design?.dials).toEqual({ colour: 'muted' });
    expect(dial('colour', 'muted').getAttribute('aria-pressed')).toBe('true');
    expect(noteOf(dial('colour', 'muted'))).toContain(
      'Every coloured band takes a soft tint of your brand.'
    );
    dial('colour').click();
    flushSync();
    expect(pageBuilder.pending?.design).not.toHaveProperty('dials');
  });

  it('says where a step changes nothing in this Style, from the kit', () => {
    open(null, 'bold');
    renderStyle();
    expect(dial('colour', 'vivid').hasAttribute('data-noop')).toBe(true);
    expect(dial('colour', 'muted').hasAttribute('data-noop')).toBe(false);
    // The note is every step's, so the reason names its step: under the
    // Style's own, "this changes nothing" would read as the own step.
    const why = (dialId: string) =>
      document
        .getElementById(dial(dialId).getAttribute('aria-describedby') ?? '')
        ?.querySelector('b')?.textContent ?? null;
    expect(why('colour')).toBe(
      '“More colour” changes nothing in Bold: Bold has no soft tints.'
    );
    expect(noteOf(dial('colour', 'vivid'))).toContain(why('colour'));
    expect(why('corners')).toBeNull();
    unmount(app);
    app = null;
    pageBuilder.close();
    open(null, 'quiet');
    renderStyle();
    expect(dial('colour', 'muted').hasAttribute('data-noop')).toBe(true);
    expect(dial('colour', 'vivid').hasAttribute('data-noop')).toBe(true);
    // Both steps for one reason: one sentence, said once.
    expect(why('colour')).toBe(
      'Neither step changes anything in Quiet: Quiet draws no colour bands.'
    );
    expect(dial('corners', 'rounder').hasAttribute('data-noop')).toBe(false);
  });

  it('names the corners step that is the Style’s own', () => {
    open(null, 'soft');
    renderStyle();
    const note = document.getElementById(
      dial('corners').getAttribute('aria-describedby') ?? ''
    );
    expect(note?.querySelector('b')?.textContent).toBe(
      '“Rounder” changes nothing in Soft: these are Soft’s own corners.'
    );
  });

  it.each([
    ['bold', ['', 'poster', 'soft', 'quiet']],
    ['clean', ['', 'bold', 'soft', 'quiet']],
    ['soft', ['', 'quiet']],
  ] as const)('%s: offers its own headlines and only the proven swaps', (style, offered) => {
    open(null, style);
    renderStyle();
    const facets = [...document.querySelectorAll<HTMLButtonElement>('.facet')];
    expect(facets.map((facet) => facet.dataset.facet)).toEqual(offered);
    // Each a real page root in its Type, its own named as the page names it.
    for (const facet of facets)
      expect(el('.lp', facet).dataset.lpTypeFacet).toBe(
        facet.dataset.facet || style
      );
  });

  it('says why a Style keeps its own headlines, and offers none', () => {
    open(null, 'path');
    renderStyle();
    expect(document.querySelectorAll('.facet')).toHaveLength(0);
    expect(el('[data-dial-group="headlines"]').textContent).toContain(
      'Path keeps its own headlines'
    );
  });

  it('takes a swap off with a Style that may not take it, and says so', async () => {
    open(null, 'bold');
    renderStyle();
    el<HTMLButtonElement>('.facet[data-facet="poster"]').click();
    flushSync();
    expect(pageBuilder.pending?.design?.facets).toEqual({ type: 'poster' });
    el<HTMLButtonElement>('.style-card[data-style="clean"]').click();
    await settle();
    expect(pageBuilder.pending?.design?.style).toBe('clean');
    expect(pageBuilder.pending?.design).not.toHaveProperty('facets');
    expect(status()).toBe(
      'Clean keeps its own headlines, so Poster’s headlines came off this page. Undo puts them back.'
    );
  });

  it('shows each Style card with the page’s dials, and its Type where that Style may take it', () => {
    open(null, 'bold');
    renderStyle();
    dial('corners', 'rounder').click();
    el<HTMLButtonElement>('.facet[data-facet="quiet"]').click();
    flushSync();
    const root = (style: string) =>
      el('.lp', el(`.style-card[data-style="${style}"]`));
    expect(root('clean').dataset.lpCorners).toBe('rounder');
    expect(root('clean').dataset.lpTypeFacet).toBe('quiet');
    // Path takes no swap, and Quiet's Type is its own: each draws its own.
    expect(root('path').dataset.lpTypeFacet).toBe('path');
    expect(root('quiet').dataset.lpTypeFacet).toBe('quiet');
  });

  it('offers to put everything back only once something is adjusted, as one step', async () => {
    open();
    renderStyle();
    expect(document.querySelector('.dials__reset')).toBeNull();
    dial('spacing', 'spacious').click();
    el<HTMLButtonElement>('.facet[data-facet="soft"]').click();
    flushSync();
    el<HTMLButtonElement>('.dials__reset').click();
    await settle();
    expect(pageBuilder.pending?.design).not.toHaveProperty('dials');
    expect(pageBuilder.pending?.design).not.toHaveProperty('facets');
    expect(status()).toBe('Back to Bold’s own.');
    expect(document.activeElement).toBe(dial('colour'));
    expect(document.querySelector('.dials__reset')).toBeNull();
  });

  it('points motion to the preview, where it plays', () => {
    open();
    const onPreview = vi.fn();
    app = mount(StylePanel, {
      target: document.body,
      props: {
        get page() {
          const pending = pageBuilder.pending;
          return upgradePage({
            design: pending?.design,
            sections: pending?.sections,
          });
        },
        context: sampleContext(),
        onPreview,
      },
    });
    flushSync();
    el<HTMLButtonElement>('.dial__preview').click();
    expect(onPreview).toHaveBeenCalledOnce();
  });
});

describe('SectionGallery', () => {
  function renderGallery(
    counts: Record<string, number>,
    design?: Record<string, unknown>
  ) {
    const onChoose = vi.fn();
    app = mount(SectionGallery, {
      target: document.body,
      props: {
        open: true,
        style: 'clean',
        ...(design ? { design: { style: 'clean', ...design } } : {}),
        afterLabel: 'Hero',
        counts,
        onChoose,
      },
    });
    flushSync();
    return onChoose;
  }

  it('previews a new section with the page’s dials and Type, as it will land (Codex-61zsk.59)', () => {
    renderGallery(
      {},
      { dials: { corners: 'rounder' }, facets: { type: 'quiet' } }
    );
    const faq = el('.lp', el('.gallery__item[data-type="faq"]'));
    expect(faq.dataset.lpCorners).toBe('rounder');
    expect(faq.dataset.lpTypeFacet).toBe('quiet');
  });

  it('groups every type, each a real render of its sample in the page’s Style', () => {
    renderGallery({});
    const items = [
      ...document.querySelectorAll<HTMLButtonElement>('.gallery__item'),
    ];
    expect(items).toHaveLength(SECTION_TYPE_IDS.length);
    const faq = el('.gallery__item[data-type="faq"]');
    expect(el('.lp', faq).dataset.lpStyle).toBe('clean');
    expect(el('[data-lp-type="faq"]', faq)).toBeTruthy();
    // Basics (the simple sections, 03 X64) first, then the five a sales page tells.
    expect(
      [...document.querySelectorAll('.gallery__group-title')].map(
        (h) => h.textContent
      )
    ).toEqual([
      'Basics',
      'Opening',
      'Your story',
      'Proof',
      'The offer',
      'Details',
    ]);
  });

  it('shows Story and Gallery in their groups, the gallery drawing its plates before any picture exists', () => {
    renderGallery({});
    const groupOf = (type: string) =>
      el(`.gallery__item[data-type="${type}"]`)
        .closest('.gallery__group')
        ?.querySelector('.gallery__group-title')?.textContent;
    expect(groupOf('story')).toBe('Your story');
    expect(groupOf('gallery')).toBe('Proof');

    const story = el('.gallery__item[data-type="story"]');
    expect(el('[data-lp-type="story"]', story).textContent).toContain(
      'What changes for you'
    );
    // A still render — every thumbnail is — draws the layout's plates.
    const gallery = el('.gallery__item[data-type="gallery"]');
    expect(el('.lp', gallery).hasAttribute('data-lp-still')).toBe(true);
    expect(el('.gallery__plates', gallery).childElementCount).toBeGreaterThan(
      0
    );
  });

  it('disables a type at its maximum, saying why, and inserts the one chosen', () => {
    const onChoose = renderGallery({ hero: 1 });
    const hero = el<HTMLButtonElement>('.gallery__item[data-type="hero"]');
    expect(hero.disabled).toBe(true);
    expect(hero.textContent).toContain('Already on this page');

    el<HTMLButtonElement>('.gallery__item[data-type="faq"]').click();
    flushSync();
    expect(onChoose).toHaveBeenCalledWith('faq');
  });
});

describe('StylePanel — a lettered cover (Codex-4mxee.10.2)', () => {
  it('is off by default; on goes in the page design, undoable', () => {
    open();
    renderStyle();
    const toggle = el('[data-page-lettered] [role="switch"]');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(el('[data-page-lettered]').textContent).toContain(
      'My cover has its own lettering'
    );
    toggle.click();
    flushSync();
    expect(pageBuilder.pending?.design).toEqual({
      style: 'bold',
      lettered: true,
    });
    pageBuilder.undo();
    flushSync();
    expect(pageBuilder.pending?.design).toEqual({ style: 'bold' });
  });
});

describe('StylePanel · its sales page', () => {
  const marrow = (look?: 'drawn') => ({
    slug: 'of-blood-and-bones',
    brandFineTune: {
      tokenOverrides: JSON.stringify(look ? { 'org-look': look } : {}),
    },
  });
  const offered = () =>
    [...document.querySelectorAll<HTMLElement>('.spk [data-page]')].map(
      (tile) => tile.dataset.page
    );

  it('is not offered to a space that may not choose its look', () => {
    space.org = { slug: 'another-space' };
    open();
    renderStyle();
    expect(document.querySelector('.spk')).toBeNull();
  });

  const inUse = () =>
    [
      ...document.querySelectorAll<HTMLElement>('.spk [aria-pressed="true"]'),
    ].map((tile) => tile.dataset.page);

  it('offers the pages the app can draw, and marks the default before one is chosen', () => {
    space.org = marrow('drawn');
    open();
    renderStyle();
    expect(offered()).toEqual([...DRAWN_PAGES]);
    expect(inUse()).toEqual([DRAWN_PAGES[0]]);
    expect(pageBuilder.pending?.design?.page).toBeUndefined();
    expect(el('.spk').textContent).toContain('A Drawn space does not use them');
  });

  it.each(DRAWN_PAGES)('writes %s when it is chosen, and marks it', (page) => {
    space.org = marrow('drawn');
    open();
    renderStyle();
    el<HTMLButtonElement>(`.spk [data-page="${page}"]`).click();
    flushSync();
    expect(pageBuilder.pending?.design?.page).toBe(page);
    expect(inUse()).toEqual([page]);
    expect(el('.spk [role="status"]').textContent).toBe('');
  });

  it('a page chosen before it is made survives: it is named, and nothing is written', () => {
    const waiting = PORTAL_PAGE_IDS.find(
      (id) => !(DRAWN_PAGES as readonly string[]).includes(id)
    );
    // Every page is made: there is nothing left to wait for.
    if (!waiting) return;
    space.org = marrow();
    open();
    pageBuilder.setSalesPage(waiting);
    renderStyle();
    expect(el('.spk [role="status"]').textContent).toContain(
      'which is still being made'
    );
    expect(pageBuilder.pending?.design?.page).toBe(waiting);
    expect(inUse()).toEqual([DRAWN_PAGES[0]]);
    expect(el('.spk').textContent).toContain('once your space is Drawn');
  });
});
