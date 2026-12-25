import { afterEach, describe, expect, test } from 'vitest';
import * as m from '$paraglide/messages';
import { mount, unmount } from '$tests/utils/component-test-utils.svelte';
import ContentCard from './ContentCard.svelte';

/**
 * ContentCard shape-system unit tests (WP-7).
 *
 * These run under jsdom, which does NOT apply component `<style>` rules or
 * compute `:hover` styles. So we assert the DOM CONTRACT the CSS keys on —
 * `data-shape` / `data-chrome` attributes and the `cc--title-in-cover`
 * class + overlay structure — rather than computed geometry. The visual
 * geometry (aspect-ratio, transparent→hover) is verified end-to-end in the
 * epic's Playwright gate (WP-12).
 */

const base = { id: 'c1', title: 'Test Content' } as const;

function render(props: Record<string, unknown>) {
  return mount(ContentCard, {
    target: document.body,
    props: { ...base, ...props },
  });
}

const card = () => document.querySelector<HTMLElement>('.cc');

describe('ContentCard — shape prop', () => {
  let component: ReturnType<typeof mount> | null = null;

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    document.body.innerHTML = '';
  });

  test.each([
    ['16:9'],
    ['1:1'],
    ['3:4'],
    ['3:2'],
  ] as const)('shape="%s" emits matching data-shape', (shape) => {
    component = render({ shape });
    expect(card()?.getAttribute('data-shape')).toBe(shape);
  });

  test('no shape and no normalizeRatio emits no data-shape (default cascade)', () => {
    component = render({ contentType: 'video' });
    expect(card()?.hasAttribute('data-shape')).toBe(false);
  });

  test('normalizeRatio={true} is a backward-compatible alias for shape="16:9"', () => {
    component = render({ normalizeRatio: true });
    expect(card()?.getAttribute('data-shape')).toBe('16:9');
  });

  test('explicit shape wins over normalizeRatio', () => {
    component = render({ normalizeRatio: true, shape: '3:4' });
    expect(card()?.getAttribute('data-shape')).toBe('3:4');
  });
});

describe('ContentCard — chrome prop', () => {
  let component: ReturnType<typeof mount> | null = null;

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    document.body.innerHTML = '';
  });

  test('default chrome ("auto") emits no data-chrome attribute', () => {
    component = render({});
    expect(card()?.hasAttribute('data-chrome')).toBe(false);
  });

  test('chrome="transparent" emits data-chrome the CSS hover rule keys on', () => {
    component = render({ chrome: 'transparent' });
    expect(card()?.getAttribute('data-chrome')).toBe('transparent');
  });

  test('chrome="solid" emits data-chrome="solid"', () => {
    component = render({ chrome: 'solid' });
    expect(card()?.getAttribute('data-chrome')).toBe('solid');
  });
});

describe('ContentCard — article title-in-cover', () => {
  let component: ReturnType<typeof mount> | null = null;

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    document.body.innerHTML = '';
  });

  test('article + shape="1:1" auto-enables the title-in-cover overlay', () => {
    component = render({
      contentType: 'article',
      shape: '1:1',
      description: 'An excerpt that should not surface as a body paragraph.',
    });
    const el = card();
    expect(el?.classList.contains('cc--title-in-cover')).toBe(true);
    // Title still renders (moved into the scrimmed overlay body)...
    expect(document.querySelector('.cc__title')?.textContent).toContain(
      'Test Content'
    );
    // ...and the plain body excerpt is suppressed in favour of the cover.
    expect(document.querySelector('.cc__description')).toBeNull();
  });

  test('article + shape="3:4" with no image renders the brand gradient cover', () => {
    component = render({
      contentType: 'article',
      shape: '3:4',
      thumbnail: null,
    });
    expect(document.querySelector('.cc__thumb .cc__cover--brand')).toBeTruthy();
    // No file-text placeholder icon — the cover stands in for the image.
    expect(document.querySelector('.cc__placeholder')).toBeNull();
  });

  test('article + shape="3:4" WITH an image renders the image over an always-present brand cover', () => {
    component = render({
      contentType: 'article',
      shape: '3:4',
      thumbnail: 'https://cdn.example/img.jpg',
    });
    expect(document.querySelector('img.cc__image')).toBeTruthy();
    // The brand cover is ALWAYS painted behind the (promoted) image — not
    // hidden — so a load error, even pre-hydration / no-JS, falls back to the
    // gradient with no onerror handler required.
    const brandCover = document.querySelector('.cc__cover--brand');
    expect(brandCover).toBeTruthy();
    expect(brandCover?.classList.contains('hidden')).toBe(false);
  });

  test('article without a shape does NOT enable title-in-cover (default cascade)', () => {
    component = render({
      contentType: 'article',
      description: 'This excerpt should still render in the body.',
    });
    const el = card();
    expect(el?.classList.contains('cc--title-in-cover')).toBe(false);
    expect(document.querySelector('.cc__description')?.textContent).toContain(
      'This excerpt should still render'
    );
  });

  test('titleInCover={false} forces the overlay off even for a shaped article', () => {
    component = render({
      contentType: 'article',
      shape: '3:4',
      titleInCover: false,
    });
    expect(card()?.classList.contains('cc--title-in-cover')).toBe(false);
  });

  test('titleInCover={true} forces the overlay on for a non-article type', () => {
    component = render({
      contentType: 'video',
      shape: '16:9',
      titleInCover: true,
    });
    expect(card()?.classList.contains('cc--title-in-cover')).toBe(true);
  });

  // ── Browse-grid opt-in (explore/library/discover pass shape="3:4" +
  //    titleInCover): every type joins the title-in-cover treatment with its
  //    own per-type flair. This is the homogenisation feature. ──
  test('opt-in video tile → title-in-cover with the play-ring flair (no audio disc)', () => {
    component = render({
      contentType: 'video',
      shape: '3:4',
      titleInCover: true,
    });
    expect(card()?.classList.contains('cc--title-in-cover')).toBe(true);
    expect(document.querySelector('.cc__flair-ring')).toBeTruthy();
    expect(document.querySelector('.cc__flair-disc')).toBeNull();
  });

  // Codex-gxe2p: the card sized the waveform by passing a class INTO
  // AudioWaveform, whose own scoped `.waveform { width/height: 100% }`
  // out-ranked it, so the bars filled the whole cover. The card now sizes a
  // box of its own and the waveform fills that, as CataloguePreviewTile does.
  test('audio flair: the waveform fills a wrapper the card sizes, never carries the card’s class', () => {
    component = render({
      contentType: 'audio',
      shape: '3:4',
      titleInCover: true,
    });
    const wave = document.querySelector('.cc__flair svg.waveform');
    expect(wave).toBeTruthy();
    expect(wave?.classList.contains('cc__flair-wave')).toBe(false);
    expect(wave?.parentElement?.classList.contains('cc__flair-wave')).toBe(
      true
    );
  });

  test('opt-in audio tile → play disc flair, and the below-cover audio overlay is suppressed', () => {
    component = render({
      contentType: 'audio',
      shape: '3:4',
      titleInCover: true,
    });
    expect(card()?.classList.contains('cc--title-in-cover')).toBe(true);
    expect(document.querySelector('.cc__flair-disc')).toBeTruthy();
    // Superseded by the flair — the old audio-media overlay must not render.
    expect(document.querySelector('.cc__audio-overlay')).toBeNull();
  });

  test('imageless article tile → dropcap flair with the uppercased initial', () => {
    component = render({
      contentType: 'article',
      shape: '3:4',
      title: 'deep work',
      thumbnail: null,
    });
    const dropcap = document.querySelector('.cc__flair-dropcap');
    expect(dropcap).toBeTruthy();
    expect(dropcap?.textContent).toBe('D');
  });

  test('title-in-cover always paints a brand cover behind the image (JS-free fallback)', () => {
    component = render({
      contentType: 'video',
      shape: '3:4',
      titleInCover: true,
      thumbnail: 'https://cdn.example/v.jpg',
    });
    expect(document.querySelector('.cc__cover--brand')).toBeTruthy();
    expect(document.querySelector('img.cc__image')).toBeTruthy();
  });
});

// A purchase paused by an open payment dispute stays in the library, dimmed
// and labelled (Codex-2hxff.60). The label is always shown (the CSS keys on
// `data-access-cta="disputed"`; jsdom applies no component styles) and goes
// to the item's own page, which explains and offers Contact support.
describe('ContentCard — access state', () => {
  let component: ReturnType<typeof mount> | null = null;
  const HREF = '/content/breathwork-for-deep-sleep';
  const cta = () =>
    document.querySelector<HTMLAnchorElement>('.cc__access-cta');

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    document.body.innerHTML = '';
  });

  test("'disputed' dims the card and labels it, linking to the card's own page", () => {
    component = render({ href: HREF, accessState: 'disputed' });
    expect(card()?.classList.contains('cc--access-dimmed')).toBe(true);
    expect(card()?.getAttribute('data-access-state')).toBe('disputed');
    expect(cta()?.textContent?.trim()).toBe(m.access_paused_dispute_label());
    expect(cta()?.getAttribute('data-access-cta')).toBe('disputed');
    expect(cta()?.getAttribute('href')).toBe(HREF);
  });

  test("'revoked' keeps its reactivate label and the subscriptions link", () => {
    component = render({ href: HREF, accessState: 'revoked' });
    expect(card()?.classList.contains('cc--access-dimmed')).toBe(true);
    expect(cta()?.textContent?.trim()).toBe(
      m.library_access_subscription_ended()
    );
    expect(cta()?.getAttribute('href')).toBe('/account/subscriptions');
  });

  test("'active' draws no label and no dim", () => {
    component = render({ href: HREF, accessState: 'active' });
    expect(card()?.classList.contains('cc--access-dimmed')).toBe(false);
    expect(cta()).toBeNull();
  });
});

describe('ContentCard — takes (Codex-4mxee.5.4)', () => {
  let component: ReturnType<typeof mount> | null = null;

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    document.body.innerHTML = '';
  });

  test('says what it takes under the title, in place of the price badge', () => {
    component = render({
      takes: 'Members',
      contentAccessType: 'subscribers',
      price: { amount: 1200, currency: 'GBP' },
    });
    expect(document.querySelector('.cc__takes')?.textContent).toBe('Members');
    expect(document.querySelector('.cc__price-badge')).toBeNull();
  });

  test('a compact card says it too', () => {
    component = render({ variant: 'compact', takes: '£12.00' });
    expect(document.querySelector('.cc__takes')?.textContent).toBe('£12.00');
  });

  test('null is open to you: nothing said, no badge', () => {
    component = render({ takes: null, contentAccessType: 'paid' });
    expect(document.querySelector('.cc__takes')).toBeNull();
    expect(document.querySelector('.cc__price-badge')).toBeNull();
  });

  test('left out, the badge reads the access props as before', () => {
    component = render({ contentAccessType: 'subscribers' });
    expect(document.querySelector('.cc__takes')).toBeNull();
    expect(document.querySelector('.cc__price-badge')).not.toBeNull();
  });
});

// No list says where a maker's own page is, so a card has their name and no
// link (Codex-dx07q). It was a link to "#", or to an address that is not
// there, and it lay over the card's own.
describe('ContentCard — who made it', () => {
  let component: ReturnType<typeof mount> | null = null;
  const HREF = '/content/breathwork-for-deep-sleep';

  afterEach(() => {
    if (component) {
      unmount(component);
      component = null;
    }
    document.body.innerHTML = '';
  });

  test.each([
    ['under the title', { variant: 'grid' }],
    ['under a cover that holds the title', { titleInCover: true }],
  ])('is a name %s, and the only way on is the piece', (_, props) => {
    component = render({
      href: HREF,
      thumbnail: 'https://cdn.test/a/md.webp',
      contentType: 'video',
      creator: { username: 'luna', displayName: 'Luna Moss' },
      ...props,
    });
    expect(card()?.querySelector('.cc__creator-name')?.textContent).toContain(
      'Luna Moss'
    );
    const links = [...(card()?.querySelectorAll('a') ?? [])];
    expect(links.length).toBeGreaterThan(0);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      links.map(() => HREF)
    );
  });
});
