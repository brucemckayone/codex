/**
 * Settings → Media says "Media missing" under a slot whose media was deleted
 * from its library (Codex-6sbn1, mockup draft-after M2). The course keeps the
 * link, so the picker reads empty; the note under the slot is the reason, and
 * it goes as soon as another item (or none) is picked.
 *
 * Rendered, not read from the source: the store is the real one, fed by a
 * faked `getJourneySellMedia`.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { JourneySellMedia } from '$lib/page-builder/journey-queries';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

const { getJourneySellMedia, drawCover, uploadCoverEngraving } = vi.hoisted(
  () => ({
    getJourneySellMedia:
      vi.fn<(input: { pageId: string }) => Promise<JourneySellMedia | null>>(),
    drawCover: vi.fn(),
    uploadCoverEngraving: vi.fn(),
  })
);

vi.mock('$lib/portals/engraving/draw-cover', () => ({ drawCover }));
vi.mock('$lib/remote/query-result', async (original) => ({
  ...(await original<typeof import('$lib/remote/query-result')>()),
  readFreshQuery: (query: Promise<unknown>) => query,
}));

vi.mock('$lib/remote/journeys.remote', async () => {
  const { createFakeRemoteForm } = await import(
    '$tests/utils/fake-remote-form.svelte'
  );
  return {
    getJourneySellMedia: (input: { pageId: string }) =>
      getJourneySellMedia(input),
    updateJourneySellMedia: vi.fn(),
    uploadJourneyCoverForm: createFakeRemoteForm({
      respond: () => ({
        result: {
          outcome: 'uploaded',
          coverImageUrl: 'https://cdn.test/new/md.webp',
        },
      }),
    }),
    uploadCoverEngraving,
    deleteJourneyCover: vi.fn(),
    uploadJourneyHeroImageForm: createFakeRemoteForm(),
    deleteJourneyHeroImage: vi.fn(),
    uploadJourneySignatureImageForm: createFakeRemoteForm(),
    deleteJourneySignatureImage: vi.fn(),
    uploadPortalPictureForm: { for: () => createFakeRemoteForm() },
    removePortalPicture: vi.fn(),
  };
});

vi.mock('$lib/remote/media.remote', () => ({
  // The picker reads its chosen item by id (Codex-a6ofh.1.8); never loaded here.
  getMediaItem: () => ({
    current: undefined,
    error: undefined,
    refresh: async () => {},
  }),
  listMedia: async () => ({ items: [] }),
}));

vi.mock('$lib/utils/shrink-photo', () => ({ shrinkPhotoAndSubmit: vi.fn() }));

const { sellMedia } = await import('$lib/page-builder/sell-media-store.svelte');
const PageMediaPanel = (await import('./PageMediaPanel.svelte')).default;

const PAGE_ID = '00000000-0000-4000-8000-0000000000b0';
const REEL_ID = '00000000-0000-4000-8000-000000000002';

const MARROW = 'of-blood-and-bones';

const MEDIA: JourneySellMedia = {
  courseId: '00000000-0000-4000-8000-0000000000c0',
  introVideoMediaId: '00000000-0000-4000-8000-000000000001',
  previewVideoMediaId: REEL_ID,
  guideVideoMediaId: null,
  guidePortraitMediaId: null,
  heroMediaId: null,
  signatureMediaId: null,
  coverImageUrl: null,
  missingMedia: [{ id: REEL_ID, title: 'Winter Light (rough cut)' }],
};

let component: ReturnType<typeof mount> | null = null;

afterEach(() => {
  if (component) unmount(component);
  component = null;
  sellMedia.close();
  document.body.innerHTML = '';
});

/** The slot's field, found by its visible label. */
function field(label: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>('.panel__field')].find(
    (el) => el.querySelector('.panel__label')?.textContent?.trim() === label
  );
}

describe('PageMediaPanel · media missing', () => {
  test('says so under the slot whose media was deleted, and under no other', async () => {
    getJourneySellMedia.mockResolvedValue(MEDIA);
    await sellMedia.open(PAGE_ID);
    component = mount(PageMediaPanel, { target: document.body, props: {} });
    flushSync();

    expect(
      field('Practice reel')
        ?.querySelector('.panel__missing')
        ?.textContent?.trim()
    ).toBe(
      'Media missing: Winter Light (rough cut) was deleted. Choose another media item.'
    );
    expect(document.querySelectorAll('.panel__missing')).toHaveLength(1);
  });

  test('in the real order, panel up before the read lands: the note shows and no slot loses its media', async () => {
    // The builder mounts the panel, then the read answers. With the REAL
    // picker: one that echoed a slot's id the library lacks as a clear
    // emptied the slot, hid the note, and the autosave cut the link.
    getJourneySellMedia.mockResolvedValue(MEDIA);
    component = mount(PageMediaPanel, { target: document.body, props: {} });
    flushSync();
    await sellMedia.open(PAGE_ID);
    flushSync();

    expect(
      field('Practice reel')?.querySelector('.panel__missing')
    ).not.toBeNull();
    expect(sellMedia.slot('previewVideoMediaId')).toBe(REEL_ID);
    expect(sellMedia.slot('introVideoMediaId')).toBe(MEDIA.introVideoMediaId);
    expect(sellMedia.isDirty).toBe(false);
  });

  test('clearing the slot takes the note away', async () => {
    getJourneySellMedia.mockResolvedValue(MEDIA);
    await sellMedia.open(PAGE_ID);
    component = mount(PageMediaPanel, { target: document.body, props: {} });
    flushSync();

    sellMedia.setSlot('previewVideoMediaId', null);
    flushSync();
    expect(document.querySelector('.panel__missing')).toBeNull();
  });
});

describe('PageMediaPanel · the cover’s drawings', () => {
  const DRAWN = {
    paper: 'https://cdn.test/new/p.webp',
    dark: 'https://cdn.test/new/d.webp',
    inks: 'ink1',
  };
  const COVERED = {
    ...MEDIA,
    coverImageUrl: 'https://cdn.test/old/md.webp',
    coverKey: 'old',
  };

  async function show(orgSlug: string, media: JourneySellMedia = COVERED) {
    getJourneySellMedia.mockResolvedValue(media);
    await sellMedia.open(PAGE_ID);
    component = mount(PageMediaPanel, {
      target: document.body,
      props: { orgSlug },
    });
    flushSync();
  }

  const drawings = () =>
    [...document.querySelectorAll<HTMLImageElement>('.drawings img')].map(
      (img) => img.src
    );
  const upload = () =>
    document
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));

  test('any other space: no drawings, and an upload draws nothing', async () => {
    await show('another-space');
    expect(document.querySelector('.drawings')).toBeNull();
    upload();
    await vi.waitFor(() =>
      expect(sellMedia.coverImageUrl).toBe('https://cdn.test/new/md.webp')
    );
    expect(drawCover).not.toHaveBeenCalled();
  });

  test('no cover yet: nothing to draw, so nothing is said of it', async () => {
    await show('of-blood-and-bones', { ...COVERED, coverImageUrl: null });
    expect(document.querySelector('.drawings')).toBeNull();
  });

  test('a cover chosen is drawn and sent by itself, and both are shown', async () => {
    drawCover.mockResolvedValue({
      ok: true,
      drawings: { paper: 'P', dark: 'D' },
    });
    uploadCoverEngraving.mockResolvedValue({ ok: true, coverEngraving: DRAWN });
    await show('of-blood-and-bones');
    getJourneySellMedia.mockResolvedValue({
      ...COVERED,
      coverImageUrl: 'https://cdn.test/new/md.webp',
      coverKey: 'new',
    });
    upload();
    await vi.waitFor(() =>
      expect(drawings()).toEqual([DRAWN.paper, DRAWN.dark])
    );
    expect(uploadCoverEngraving).toHaveBeenCalledWith({
      pageId: PAGE_ID,
      coverKey: 'new',
      inks: 'ink1',
      paper: 'P',
      dark: 'D',
    });
  });

  test('a cover removed takes its drawings and any failure with it', async () => {
    drawCover.mockResolvedValue({ ok: false, why: 'unreadable' });
    await show('of-blood-and-bones');
    document.querySelector<HTMLButtonElement>('.drawings button')?.click();
    await vi.waitFor(() =>
      expect(document.querySelector('.drawings [role="alert"]')).not.toBeNull()
    );
    [...document.querySelectorAll<HTMLButtonElement>('.cover button')]
      .find((el) => el.textContent?.trim() === 'Remove')
      ?.click();
    await vi.waitFor(() =>
      expect(document.querySelector('.drawings')).toBeNull()
    );
    sellMedia.applyCoverUrl('https://cdn.test/third/md.webp');
    flushSync();
    expect(document.querySelector('.drawings [role="alert"]')).toBeNull();
  });
});

describe('PageMediaPanel · the guide’s photograph', () => {
  const PHOTO = 'https://cdn.test/guide/md.webp';
  const box = () => document.querySelector('.picture');
  const says = () => box()?.textContent?.replace(/\s+/g, ' ') ?? '';

  async function show(over: Record<string, unknown>, slug = MARROW) {
    getJourneySellMedia.mockResolvedValue({
      ...MEDIA,
      ...over,
    } as JourneySellMedia);
    await sellMedia.open(PAGE_ID);
    component = mount(PageMediaPanel, {
      target: document.body,
      props: { orgSlug: slug },
    });
    flushSync();
  }

  test('stands right above the guide’s still, and only in a space that may choose its look', async () => {
    await show({ guidePictureUrl: PHOTO });
    expect(box()?.querySelector('img')?.getAttribute('src')).toBe(PHOTO);
    expect(box()?.nextElementSibling).toBe(field('Guide portrait'));
    // A page with no name in "About you" leaves the guide out, picture and all.
    expect(says()).toContain('Shown with “About you”, once that section has');
    if (component) unmount(component);
    await show({ guidePictureUrl: PHOTO }, 'hollow-oak');
    expect(field('Guide portrait')).toBeDefined();
    expect(box()).toBeNull();
  });

  test('with none: says what the page shows instead', async () => {
    await show({ guidePictureUrl: null });
    expect(says()).toContain('your name and your words stand alone');
    if (component) unmount(component);
    await show({ guidePictureUrl: null, guidePortraitMediaId: REEL_ID });
    expect(says()).toContain('still from your guide portrait video');
  });

  test('not said, or not read: never "no photograph yet"', async () => {
    await show({});
    expect(says()).not.toContain('No photograph yet');
    if (component) unmount(component);
    getJourneySellMedia.mockRejectedValue(new Error('down'));
    await sellMedia.open(PAGE_ID);
    component = mount(PageMediaPanel, {
      target: document.body,
      props: { orgSlug: MARROW },
    });
    flushSync();
    expect(says()).not.toContain('No photograph yet');
  });

  test('an answer for another portal changes nothing here', async () => {
    await show({ guidePictureUrl: null });
    sellMedia.applyGuidePicture('another', PHOTO);
    expect(sellMedia.guidePictureUrl).toBeNull();
    sellMedia.applyGuidePicture(PAGE_ID, PHOTO);
    flushSync();
    expect(box()?.querySelector('img')?.getAttribute('src')).toBe(PHOTO);
  });
});
