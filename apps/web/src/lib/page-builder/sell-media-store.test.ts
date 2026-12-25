/**
 * Sell-media store tests (Codex-eqh0z; A27 slots per Codex-wqxv4).
 *
 * The failure mode this file exists to catch is silent and specific: the store
 * hydrates and re-baselines its slots by HAND-LISTING them (`open()` maps the
 * persisted shape field by field, `save()` does it again). A slot added to
 * `JourneySellMediaSlot` and to `EMPTY_SLOTS` but forgotten in one of those two
 * mappings type-checks perfectly — `apps/web` runs with `strictNullChecks` off —
 * and then reads back `undefined`. The picker shows nothing selected, the creator
 * re-picks, and the only symptom is media that "won't stick".
 *
 * So the two round-trip tests are DERIVED from `Object.keys(sellMedia.slots)`
 * rather than listing the six slots: adding a seventh slot to the union without
 * wiring both mappings fails these tests instead of shipping.
 *
 * The SAME failure mode has a second half, and it is why `UPLOADED_STILLS` below
 * is a table rather than three hand-written cases: the three uploaded stills
 * (cover, hero image, signature) are hand-listed in `open()` and again in
 * `save()`, and two of the three are OPTIONAL-additive on the wire — a worker
 * still serving an older dist omits the key entirely. So a forgotten mapping
 * reads back `undefined` and, with `strictNullChecks` off, type-checks perfectly;
 * the panel then renders its empty state over a file the creator can see in R2,
 * and offers an Upload where a Replace belongs.
 *
 * AND `open()`'s HALF IS NOT TYPE-CHECKED AT ALL — measured, not assumed. A
 * `query()` call's `.catch()` widens to `any` in this SvelteKit (2.55), so inside
 * `open()` the awaited `media` is `any`: I replaced one read with
 * `media.zzzNonsenseField` and `tsc --noEmit` over apps/web reported NOTHING.
 * `save()`'s half IS checked (a `command()`'s awaited value keeps its type), so
 * the two mappings have asymmetric protection and only these tests cover both.
 *
 * The store is a module-level Svelte 5 `$state` singleton, so every test resets
 * via `close()` first (mirrors `monetisation-store.test.ts`).
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JourneySellMedia } from './journey-queries';

const getJourneySellMedia =
  vi.fn<(input: { pageId: string }) => Promise<JourneySellMedia | null>>();
const updateJourneySellMedia =
  vi.fn<(input: unknown) => Promise<JourneySellMedia>>();
const listMedia = vi.fn<(input: unknown) => Promise<{ items: unknown[] }>>();
const deleteJourneyHeroImage =
  vi.fn<(input: { pageId: string }) => Promise<void>>();
const deleteJourneySignatureImage =
  vi.fn<(input: { pageId: string }) => Promise<void>>();

/**
 * Every named export the STORE imports has to be here, and the factory is
 * CLOSED: a `vi.mock` factory replaces the whole module, so an import the store
 * adds later throws "No X export is defined on the mock" at first ACCESS — i.e.
 * inside the one method that uses it, not at load. That is late enough to look
 * like a bug in the method. The two delete commands are real `vi.fn()`s rather
 * than inline ones so a test can assert the request was actually made; the two
 * upload FORMS are only in the store's module graph via the panel, so a stub
 * shape is enough.
 */
vi.mock('$lib/remote/journeys.remote', () => ({
  getJourneySellMedia: (input: { pageId: string }) =>
    getJourneySellMedia(input),
  updateJourneySellMedia: (input: unknown) => updateJourneySellMedia(input),
  uploadJourneyCoverForm: { enhance: vi.fn(), fields: {}, pending: 0 },
  deleteJourneyCover: vi.fn(),
  uploadJourneyHeroImageForm: { enhance: vi.fn(), fields: {}, pending: 0 },
  deleteJourneyHeroImage: (input: { pageId: string }) =>
    deleteJourneyHeroImage(input),
  uploadJourneySignatureImageForm: { enhance: vi.fn(), fields: {}, pending: 0 },
  deleteJourneySignatureImage: (input: { pageId: string }) =>
    deleteJourneySignatureImage(input),
}));

vi.mock('$lib/remote/media.remote', () => ({
  listMedia: (input: unknown) => listMedia(input),
}));

// Imported AFTER the mocks so the store binds to the fakes.
const { sellMedia } = await import('./sell-media-store.svelte');

const PAGE_ID = '00000000-0000-4000-8000-0000000000b0';
const COURSE_ID = '00000000-0000-4000-8000-0000000000c0';

/**
 * A persisted shape whose every slot holds a DISTINCT id, so a mapping that
 * crosses two slots (`heroMediaId: media.signatureMediaId`) fails as loudly as
 * one that omits a slot entirely.
 */
const PERSISTED: JourneySellMedia = {
  courseId: COURSE_ID,
  introVideoMediaId: '00000000-0000-4000-8000-000000000001',
  previewVideoMediaId: '00000000-0000-4000-8000-000000000002',
  guideVideoMediaId: '00000000-0000-4000-8000-000000000003',
  guidePortraitMediaId: '00000000-0000-4000-8000-000000000004',
  heroMediaId: '00000000-0000-4000-8000-000000000005',
  signatureMediaId: '00000000-0000-4000-8000-000000000006',
  coverImageUrl: null,
};

/**
 * The slot names the store declares, captured from a PRISTINE (closed) store —
 * i.e. from `EMPTY_SLOTS`, the one place that names all of them.
 *
 * Captured once, before any `open()`, and deliberately NOT re-derived per test:
 * `open()` REPLACES the pending record wholesale, so a slot missing from its
 * mapping is missing from `Object.keys(sellMedia.slots)` too — deriving the
 * expectation from the post-load record would let exactly the bug this file
 * exists to catch derive itself away. Verified by mutation: dropping
 * `heroMediaId` from `open()` fails `hydrates EVERY slot`.
 */
const ALL_SLOTS: readonly string[] = (() => {
  sellMedia.close();
  return Object.keys(sellMedia.slots);
})();

beforeEach(() => {
  sellMedia.close();
  getJourneySellMedia.mockReset();
  updateJourneySellMedia.mockReset();
  listMedia.mockReset();
  listMedia.mockResolvedValue({ items: [] });
  deleteJourneyHeroImage.mockReset();
  deleteJourneyHeroImage.mockResolvedValue(undefined);
  deleteJourneySignatureImage.mockReset();
  deleteJourneySignatureImage.mockResolvedValue(undefined);
});

describe('sell-media store · slots', () => {
  it('carries the A27 hero and signature slots', () => {
    // Named explicitly for exactly one reason: the DERIVED tests below would all
    // pass on a store that had silently DROPPED a slot from its record. This is
    // the anchor that says which slots must exist at all.
    expect(ALL_SLOTS).toEqual(
      expect.arrayContaining(['heroMediaId', 'signatureMediaId'])
    );
  });

  it('starts every slot empty', () => {
    for (const slot of ALL_SLOTS) {
      expect(sellMedia.slots[slot], `${slot} is not empty on open`).toBeNull();
    }
  });
});

describe('sell-media store · load', () => {
  it('hydrates EVERY slot from the persisted shape', async () => {
    getJourneySellMedia.mockResolvedValue(PERSISTED);

    await sellMedia.open(PAGE_ID);

    for (const slot of ALL_SLOTS) {
      expect(
        sellMedia.slot(slot as never),
        `${slot} was not hydrated — check open()'s mapping`
      ).toBe(PERSISTED[slot as keyof JourneySellMedia]);
    }
  });

  it('is not dirty straight after a load', async () => {
    getJourneySellMedia.mockResolvedValue(PERSISTED);

    await sellMedia.open(PAGE_ID);

    expect(sellMedia.isDirty).toBe(false);
  });

  it('treats a set A27 slot as dirty, and a no-op write as not', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      heroMediaId: null,
    });
    await sellMedia.open(PAGE_ID);

    // Melt-based pickers echo their value on mount, so re-setting what is already
    // pending must NOT dirty the draft.
    sellMedia.setSlot('heroMediaId', null);
    expect(sellMedia.isDirty).toBe(false);

    sellMedia.setSlot('heroMediaId', PERSISTED.heroMediaId);
    expect(sellMedia.isDirty).toBe(true);
    expect(sellMedia.slot('heroMediaId')).toBe(PERSISTED.heroMediaId);
  });
});

describe('sell-media store · save', () => {
  it('sends EVERY slot on the wire — the write is total, so a missing key clears', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      heroMediaId: null,
      signatureMediaId: null,
    });
    updateJourneySellMedia.mockResolvedValue(PERSISTED);
    await sellMedia.open(PAGE_ID);

    sellMedia.setSlot('heroMediaId', PERSISTED.heroMediaId);
    sellMedia.setSlot('signatureMediaId', PERSISTED.signatureMediaId);
    await sellMedia.save();

    const sent = updateJourneySellMedia.mock.calls[0]?.[0] as {
      pageId: string;
      media: Record<string, string | null>;
    };
    expect(sent.pageId).toBe(PAGE_ID);
    for (const slot of ALL_SLOTS) {
      expect(
        Object.hasOwn(sent.media, slot),
        `${slot} was not sent — an absent key CLEARS the column`
      ).toBe(true);
    }
    expect(sent.media.heroMediaId).toBe(PERSISTED.heroMediaId);
    expect(sent.media.signatureMediaId).toBe(PERSISTED.signatureMediaId);
  });

  it('re-baselines EVERY slot from the persisted response', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      heroMediaId: null,
      signatureMediaId: null,
    });
    updateJourneySellMedia.mockResolvedValue(PERSISTED);
    await sellMedia.open(PAGE_ID);

    sellMedia.setSlot('heroMediaId', PERSISTED.heroMediaId);
    sellMedia.setSlot('signatureMediaId', PERSISTED.signatureMediaId);
    await sellMedia.save();

    // Clean again — a slot missing from save()'s re-baseline would stay dirty
    // forever and the panel's Save button would never settle.
    expect(sellMedia.isDirty).toBe(false);
    for (const slot of ALL_SLOTS) {
      expect(
        sellMedia.slot(slot as never),
        `${slot} was not re-baselined — check save()'s mapping`
      ).toBe(PERSISTED[slot as keyof JourneySellMedia]);
    }
  });

  it('propagates a refused save instead of reporting success', async () => {
    getJourneySellMedia.mockResolvedValue({ ...PERSISTED, heroMediaId: null });
    updateJourneySellMedia.mockRejectedValue(
      new Error('Media item does not belong to this space')
    );
    await sellMedia.open(PAGE_ID);

    sellMedia.setSlot('heroMediaId', PERSISTED.heroMediaId);
    await expect(sellMedia.save()).rejects.toThrow(
      'Media item does not belong to this space'
    );
    // The baseline must NOT have moved — the creator's draft is still unsaved.
    expect(sellMedia.isDirty).toBe(true);
  });

  it('keeps a slot picked while the write is in flight, unsaved against the new baseline', async () => {
    getJourneySellMedia.mockResolvedValue({ ...PERSISTED, heroMediaId: null });
    let answer: (media: JourneySellMedia) => void = () => {};
    updateJourneySellMedia.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    await sellMedia.open(PAGE_ID);

    sellMedia.setSlot('heroMediaId', PERSISTED.heroMediaId);
    const saving = sellMedia.save();
    // Picked again while the write is in flight.
    const newer = PERSISTED.signatureMediaId;
    sellMedia.setSlot('heroMediaId', newer);
    answer(PERSISTED);
    await saving;

    // The echo does not revert the newer pick, and it is still to be sent.
    expect(sellMedia.slot('heroMediaId')).toBe(newer);
    expect(sellMedia.isDirty).toBe(true);
    // The baseline DID move to what the server holds.
    sellMedia.setSlot('heroMediaId', PERSISTED.heroMediaId);
    expect(sellMedia.isDirty).toBe(false);
  });
});

/**
 * THE THREE UPLOADED STILLS — the other half of this file's failure mode.
 *
 * They are not slots: they are written by their own multipart uploads, not by
 * `save()`, and the store only READS them back. But `open()` and `save()` still
 * hand-list all three, and the hero and signature are OPTIONAL-additive on the
 * wire, so a worker on an older dist omits the key rather than sending null.
 *
 * Derived table, for the same reason `ALL_SLOTS` is derived: a fourth uploaded
 * still added to the wire and to one mapping but not the other must fail HERE
 * rather than ship. Verified by mutation both ways — see each test.
 */
const UPLOADED_STILLS: readonly {
  /** The key on the wire (`JourneySellMedia`). */
  wire: 'coverImageUrl' | 'heroImageUrl' | 'signatureImageUrl';
  /** The store getter the panel actually renders from. */
  read: () => string | null;
  /**
   * True when the worker may omit the key entirely (deployment skew). The cover
   * predates the additive pair and is always sent.
   */
  optional: boolean;
}[] = [
  {
    wire: 'coverImageUrl',
    read: () => sellMedia.coverImageUrl,
    optional: false,
  },
  { wire: 'heroImageUrl', read: () => sellMedia.heroImageUrl, optional: true },
  {
    wire: 'signatureImageUrl',
    read: () => sellMedia.signatureImageUrl,
    optional: true,
  },
];

/** A distinct URL per still, so a crossed mapping fails as loudly as a missing one. */
const STILL_URLS: Record<string, string> = {
  coverImageUrl: 'https://cdn.example/courses/c/cover/md.webp',
  heroImageUrl: 'https://cdn.example/courses/c/hero/lg.webp',
  signatureImageUrl: 'https://cdn.example/courses/c/signature/md.webp',
};

describe('sell-media store · the uploaded stills', () => {
  it('hydrates EVERY uploaded still from the persisted shape', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      ...STILL_URLS,
    } as JourneySellMedia);

    await sellMedia.open(PAGE_ID);

    for (const still of UPLOADED_STILLS) {
      expect(
        still.read(),
        `${still.wire} was not hydrated — check open()'s mapping`
      ).toBe(STILL_URLS[still.wire]);
    }
  });

  it('reads an OMITTED optional-additive key as null, never undefined', async () => {
    // The deployment-skew case: a worker predating the column simply does not
    // send the key. `undefined` would leave `src={undefined}` one loosened guard
    // away from the DOM, and reads identically to "no upload" while being a
    // different fact — so it is normalised at the wire boundary, once.
    // Mutation-verified: deleting `?? null` from open() fails this.
    getJourneySellMedia.mockResolvedValue(PERSISTED);

    await sellMedia.open(PAGE_ID);

    for (const still of UPLOADED_STILLS.filter((s) => s.optional)) {
      expect(
        still.read(),
        `${still.wire} read back undefined — open() dropped its \`?? null\``
      ).toBeNull();
    }
  });

  it('re-baselines EVERY uploaded still from the save response', async () => {
    // `save()` writes only the six SLOTS, but the service echoes the whole row —
    // so the stills come back too, and dropping one from this mapping makes a
    // just-uploaded signature vanish from the panel the moment the creator
    // presses Save on unrelated copy.
    getJourneySellMedia.mockResolvedValue({ ...PERSISTED, heroMediaId: null });
    updateJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      ...STILL_URLS,
    } as JourneySellMedia);
    await sellMedia.open(PAGE_ID);

    sellMedia.setSlot('heroMediaId', PERSISTED.heroMediaId);
    await sellMedia.save();

    for (const still of UPLOADED_STILLS) {
      expect(
        still.read(),
        `${still.wire} was not re-baselined — check save()'s mapping`
      ).toBe(STILL_URLS[still.wire]);
    }
  });

  it('clearing the signature asks the server, and touches nothing else', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      ...STILL_URLS,
    } as JourneySellMedia);
    await sellMedia.open(PAGE_ID);

    await sellMedia.clearSignatureImage();

    expect(deleteJourneySignatureImage).toHaveBeenCalledWith({
      pageId: PAGE_ID,
    });
    expect(sellMedia.signatureImageUrl).toBeNull();
    // The two siblings are independent columns and independent uploads: clearing
    // one must not blank the others in the panel.
    expect(sellMedia.coverImageUrl).toBe(STILL_URLS.coverImageUrl);
    expect(sellMedia.heroImageUrl).toBe(STILL_URLS.heroImageUrl);
    // And it is not a slot write — the letter keeps its film fallback.
    expect(sellMedia.slot('signatureMediaId')).toBe(PERSISTED.signatureMediaId);
    expect(sellMedia.isDirty).toBe(false);
    expect(updateJourneySellMedia).not.toHaveBeenCalled();
  });

  it('a clear with no page open makes no request', async () => {
    // The panel disables its buttons on `!sellMedia.pageId`, but the store is the
    // boundary: a clear fired against a closed store would send `pageId:
    // undefined` and 400 in the creator's face.
    sellMedia.close();

    await sellMedia.clearSignatureImage();

    expect(deleteJourneySignatureImage).not.toHaveBeenCalled();
  });

  it('close() forgets every uploaded still', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      ...STILL_URLS,
    } as JourneySellMedia);
    await sellMedia.open(PAGE_ID);

    sellMedia.close();

    for (const still of UPLOADED_STILLS) {
      expect(
        still.read(),
        `${still.wire} survived close() — the next page would open showing it`
      ).toBeNull();
    }
  });
});

/** The cover's two drawings are always the drawings of the cover shown. */
describe('sell-media store · the cover’s drawings', () => {
  const DRAWN = { paper: 'p.webp', dark: 'd.webp', inks: 'ink1' };
  const COVERED: JourneySellMedia = {
    ...PERSISTED,
    coverImageUrl: STILL_URLS.coverImageUrl,
    coverEngraving: DRAWN,
  };

  async function openWith(media: JourneySellMedia) {
    getJourneySellMedia.mockResolvedValue(media);
    await sellMedia.open(PAGE_ID);
  }

  /** Save one slot, answered by `echo`. */
  async function saveAnswered(echo: Partial<JourneySellMedia>) {
    updateJourneySellMedia.mockResolvedValue({
      ...COVERED,
      heroMediaId: null,
      ...echo,
    });
    sellMedia.setSlot('heroMediaId', null);
    await sellMedia.save();
  }

  it('are read with the cover, and null from a worker that omits them', async () => {
    await openWith(COVERED);
    expect(sellMedia.coverEngraving).toEqual(DRAWN);
    await openWith({ ...PERSISTED });
    expect(sellMedia.coverEngraving).toBeNull();
  });

  it('go with the cover: a new one, none, or a closed page', async () => {
    await openWith(COVERED);
    sellMedia.applyCoverUrl('https://cdn.example/new/md.webp');
    expect(sellMedia.coverEngraving).toBeNull();

    await openWith(COVERED);
    await sellMedia.clearCover();
    expect(sellMedia.coverEngraving).toBeNull();

    await openWith(COVERED);
    sellMedia.close();
    expect(sellMedia.coverEngraving).toBeNull();
  });

  it('finished after the page was closed or switched: not put on another page', async () => {
    await openWith({ ...COVERED, coverEngraving: null });
    sellMedia.applyCoverEngraving('another-page', DRAWN);
    expect(sellMedia.coverEngraving).toBeNull();
    sellMedia.applyCoverEngraving(PAGE_ID, DRAWN);
    expect(sellMedia.coverEngraving).toEqual(DRAWN);
  });

  it('a save read before they were kept does not take them away', async () => {
    await openWith(COVERED);
    await saveAnswered({ coverEngraving: null });
    expect(sellMedia.coverEngraving).toEqual(DRAWN);
  });

  it('a save that answers with another cover takes that cover’s drawings', async () => {
    await openWith(COVERED);
    await saveAnswered({
      coverImageUrl: 'https://cdn.example/elsewhere/md.webp',
      coverEngraving: null,
    });
    expect(sellMedia.coverEngraving).toBeNull();
  });
});

/**
 * A FAILED read — the state the builder had no treatment for anywhere.
 *
 * Both reads were `.catch(() => null)` with the reason discarded and only
 * `loading` exposed, so a media library that failed to list was
 * indistinguishable from an org with no ready media: six empty pickers, plus the
 * same `media` control in every section inspector, all quietly claiming "you have
 * nothing". And because `save()` is a TOTAL write, a creator who picked one clip
 * after a failed read would have sent five explicit nulls and CLEARED the other
 * five slots on the live sales page.
 *
 * So: the reason is kept, and a store with no baseline refuses to write.
 */
describe('sell-media store · read failure', () => {
  it('a clean load reports no error', async () => {
    getJourneySellMedia.mockResolvedValue(PERSISTED);

    await sellMedia.open(PAGE_ID);

    expect(sellMedia.loadError).toBeNull();
    expect(sellMedia.loaded).toBe(true);
  });

  // The picker reads the creator's library itself, searched and paged on the
  // server (Codex-a6ofh.1.8): the store's old 100-item read is gone, so a
  // library past 100 is never cut short here, and its failure is the picker's.
  it('never reads the library: the pickers do, on open', async () => {
    getJourneySellMedia.mockResolvedValue(PERSISTED);

    await sellMedia.open(PAGE_ID);

    expect(listMedia).not.toHaveBeenCalled();
    expect(sellMedia.loaded).toBe(true);
    expect(sellMedia.slot('heroMediaId')).toBe(PERSISTED.heroMediaId);
  });

  it('tells each picker what its slot holds: a still needs a frame, a clip may be audio', () => {
    expect(sellMedia.acceptsFor('heroMediaId')).toEqual(['video']);
    expect(sellMedia.acceptsFor('guidePortraitMediaId')).toEqual(['video']);
    expect(sellMedia.acceptsFor('introVideoMediaId')).toEqual([
      'video',
      'audio',
    ]);
  });

  it('a failed ATTACHED-media read leaves no baseline, so a pick cannot wipe the rest', async () => {
    getJourneySellMedia.mockRejectedValue(
      new Error('Journey media unavailable')
    );

    await sellMedia.open(PAGE_ID);
    expect(sellMedia.loadError).toBe('Journey media unavailable');
    expect(sellMedia.loaded).toBe(false);

    sellMedia.setSlot('heroMediaId', PERSISTED.heroMediaId);
    // Not dirty ⇒ Save does not offer to persist a placeholder, and the leg in
    // `saveBuilderDraft` is skipped.
    expect(sellMedia.isDirty).toBe(false);

    await sellMedia.save();
    // THE ASSERTION THAT MATTERS: the destructive total write never happened.
    expect(updateJourneySellMedia).not.toHaveBeenCalled();
  });

  it('a journey with no subject course does not read media at all, and is not an error', async () => {
    // The slots live on the COURSE; the service answers NotFoundError for a page
    // with none. Asking anyway put a guaranteed 404 in every plain landing page's
    // log — and, once the reason is kept, an error in its author's face.
    await sellMedia.open(PAGE_ID, { hasCourse: false });

    expect(getJourneySellMedia).not.toHaveBeenCalled();
    expect(sellMedia.loadError).toBeNull();
    expect(sellMedia.loaded).toBe(false);
  });

  it('close() forgets a previous failure', async () => {
    getJourneySellMedia.mockRejectedValue(
      new Error('Journey media unavailable')
    );
    await sellMedia.open(PAGE_ID);
    expect(sellMedia.loadError).not.toBeNull();

    sellMedia.close();

    expect(sellMedia.loadError).toBeNull();
    expect(sellMedia.loaded).toBe(false);
  });
});

/**
 * `loadError` HAS A CONSUMER — and until this guard it did not.
 *
 * The field, its getter and the two `.catch` legs that populate it were all
 * present, tested (above) and reached by NOTHING: `PageMediaPanel.svelte` had no
 * `loadError` reference at all, so a failed library read still rendered as six
 * empty pickers — precisely the state the field was added to distinguish. The
 * sibling had been wired the whole time (`monetisation.loadError` →
 * `PagePricingPanel.svelte`), which is what makes this a wiring omission rather
 * than an open design question.
 *
 * WHY THE ASSERTION LIVES HERE, in the store's own suite rather than beside the
 * component: the file partition for this round did not give the panel's directory
 * a test file, and the invariant belongs to the field anyway — "this state is
 * recorded AND it is sayable" is one fact, and splitting it is how the recorded
 * half came to exist alone. Move it beside the panel when that suite exists.
 *
 * Source text, not a mount: the panel renders six Melt comboboxes and three
 * multipart `form()` bindings, none of which jsdom can stand up, and the thing
 * that regresses is a deleted branch.
 */
describe('sell-media store · the read failure is RENDERED', () => {
  const PANEL = readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '..',
      'components/page-builder/PageMediaPanel.svelte'
    ),
    'utf8'
  );

  it('the media panel branches on loadError', () => {
    expect(PANEL).toMatch(/\{#if sellMedia\.loadError\}/);
  });

  it('announces it, and renders it ABOVE the slots it explains', () => {
    // `role="alert"`, matching `PagePricingPanel`: the failure explains every
    // frame and every picker below it, and a creator who has just watched their
    // media "disappear" is the one person who must not have to find it.
    const branch = PANEL.slice(PANEL.indexOf('{#if sellMedia.loadError}'));
    expect(branch.slice(0, 400)).toContain('role="alert"');
    expect(PANEL.indexOf('{#if sellMedia.loadError}')).toBeLessThan(
      PANEL.indexOf('{#each SLOTS as entry')
    );
  });

  it('prints the store’s own reason, never a generic failure line', () => {
    // The reason is the whole value of the field: "Could not list your media
    // library." and "Could not read the media attached to this journey." are
    // different facts with different next actions.
    const branch = PANEL.slice(PANEL.indexOf('{#if sellMedia.loadError}'));
    expect(branch.slice(0, 400)).toContain('{sellMedia.loadError}');
  });
});

/**
 * Owner P10, "Full film unless it's paid": a film slot holding media that paid
 * content uses plays only its 30s preview on the live page, and the panel says
 * so under the slot. The set arrives with the read (`previewOnlyMediaIds`) and
 * covers every media the slots may hold, so the note follows a fresh PICK too,
 * not only what was saved.
 */
describe('sell-media store · preview-only films (owner P10)', () => {
  const PAID = PERSISTED.introVideoMediaId as string;

  it('names a saved film slot that holds a paid film, and no other', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      previewOnlyMediaIds: [PAID],
    });
    await sellMedia.open(PAGE_ID);

    expect(sellMedia.previewOnly('introVideoMediaId')).toBe(true);
    expect(sellMedia.previewOnly('previewVideoMediaId')).toBe(false);
    expect(sellMedia.previewOnly('guideVideoMediaId')).toBe(false);
  });

  it('follows a pick: a paid film picked into another film slot is named at once', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      previewOnlyMediaIds: [PAID],
    });
    await sellMedia.open(PAGE_ID);

    sellMedia.setSlot('guideVideoMediaId', PAID);
    expect(sellMedia.previewOnly('guideVideoMediaId')).toBe(true);
    sellMedia.setSlot('introVideoMediaId', null);
    expect(sellMedia.previewOnly('introVideoMediaId')).toBe(false);
  });

  it('never names the hero loop or a still, which are not cut short', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      previewOnlyMediaIds: [PAID],
    });
    await sellMedia.open(PAGE_ID);

    sellMedia.setSlot('heroMediaId', PAID);
    sellMedia.setSlot('guidePortraitMediaId', PAID);
    expect(sellMedia.previewOnly('heroMediaId')).toBe(false);
    expect(sellMedia.previewOnly('guidePortraitMediaId')).toBe(false);
  });

  it('an older worker that omits the set names nothing', async () => {
    getJourneySellMedia.mockResolvedValue(PERSISTED);
    await sellMedia.open(PAGE_ID);
    expect(sellMedia.previewOnly('introVideoMediaId')).toBe(false);
  });

  it('keeps the set across a save, whose echo omits it, and forgets it on close', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      previewOnlyMediaIds: [PAID],
    });
    await sellMedia.open(PAGE_ID);
    sellMedia.setSlot('previewVideoMediaId', PAID);
    updateJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      previewVideoMediaId: PAID,
    });
    await sellMedia.save();

    expect(sellMedia.previewOnly('previewVideoMediaId')).toBe(true);
    sellMedia.close();
    expect(sellMedia.previewOnly('previewVideoMediaId')).toBe(false);
  });

  it('the media panel says why, under the slot', () => {
    const PANEL = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        '..',
        'components/page-builder/PageMediaPanel.svelte'
      ),
      'utf8'
    );
    const loop = PANEL.slice(PANEL.indexOf('{#each SLOTS as entry'));
    expect(loop).toMatch(/\{#if sellMedia\.previewOnly\(entry\.slot\)\}/);
    expect(loop).toContain('m.studio_builder_media_slot_preview_only()');
  });
});

/**
 * Codex-6sbn1: a slot whose media was deleted from its library keeps the link
 * (a support restore heals it), so the picker reads empty. The read names the
 * deleted media (`missingMedia`) and the panel says "Media missing" under the
 * slot, until another item is picked.
 */
describe('sell-media store · media missing (Codex-6sbn1)', () => {
  const DELETED = PERSISTED.previewVideoMediaId as string;

  it('names a slot whose media was deleted, and no other', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      missingMedia: [{ id: DELETED, title: 'Winter Light (rough cut)' }],
    });
    await sellMedia.open(PAGE_ID);

    expect(sellMedia.missingTitle('previewVideoMediaId')).toBe(
      'Winter Light (rough cut)'
    );
    expect(sellMedia.missingTitle('introVideoMediaId')).toBeNull();
  });

  it('a pick of another item clears it; picking nothing clears it too', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      missingMedia: [{ id: DELETED, title: 'Winter Light (rough cut)' }],
    });
    await sellMedia.open(PAGE_ID);

    sellMedia.setSlot('previewVideoMediaId', PERSISTED.introVideoMediaId);
    expect(sellMedia.missingTitle('previewVideoMediaId')).toBeNull();
    sellMedia.setSlot('previewVideoMediaId', null);
    expect(sellMedia.missingTitle('previewVideoMediaId')).toBeNull();
  });

  it('an older worker that omits it names nothing, and close forgets it', async () => {
    getJourneySellMedia.mockResolvedValue(PERSISTED);
    await sellMedia.open(PAGE_ID);
    expect(sellMedia.missingTitle('previewVideoMediaId')).toBeNull();

    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      missingMedia: [{ id: DELETED, title: 'Winter Light (rough cut)' }],
    });
    await sellMedia.open(PAGE_ID);
    sellMedia.close();
    expect(sellMedia.missingTitle('previewVideoMediaId')).toBeNull();
  });

  it("a save's echo is the truth: a slot it no longer names isn't missing", async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      missingMedia: [{ id: DELETED, title: 'Winter Light (rough cut)' }],
    });
    await sellMedia.open(PAGE_ID);
    // Any edit makes the store dirty, so the save runs.
    sellMedia.setSlot('heroMediaId', null);
    // e.g. support restored the item meanwhile: the echo names nothing.
    updateJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      heroMediaId: null,
      missingMedia: [],
    });
    await sellMedia.save();
    expect(sellMedia.missingTitle('previewVideoMediaId')).toBeNull();
  });

  it('an echo without it (an older worker) keeps what the read named', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      missingMedia: [{ id: DELETED, title: 'Winter Light (rough cut)' }],
    });
    await sellMedia.open(PAGE_ID);
    sellMedia.setSlot('heroMediaId', null);
    updateJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      heroMediaId: null,
    });
    await sellMedia.save();
    expect(sellMedia.missingTitle('previewVideoMediaId')).toBe(
      'Winter Light (rough cut)'
    );
  });

  /**
   * The read as kit hands it back when something still tracks it: landed,
   * idle, holding `cached`. Only `refresh()` asks the server again.
   */
  function cachedRead(
    cached: JourneySellMedia,
    refresh: () => Promise<JourneySellMedia>
  ) {
    const read = {
      ready: true,
      loading: false,
      current: cached,
      refresh: vi.fn(async () => {
        read.current = await refresh();
      }),
    };
    getJourneySellMedia.mockImplementation(
      () => read as unknown as Promise<JourneySellMedia>
    );
    return read;
  }

  it('a refused publish asks again which media is deleted, past a cached read, and moves nothing else', async () => {
    getJourneySellMedia.mockResolvedValue(PERSISTED);
    await sellMedia.open(PAGE_ID);
    sellMedia.setSlot('heroMediaId', null);
    // Deleted from the library after the builder opened.
    const read = cachedRead(PERSISTED, async () => ({
      ...PERSISTED,
      missingMedia: [{ id: DELETED, title: 'Winter Light (rough cut)' }],
    }));

    await sellMedia.refreshMissing();

    expect(read.refresh).toHaveBeenCalledTimes(1);
    expect(sellMedia.missingTitle('previewVideoMediaId')).toBe(
      'Winter Light (rough cut)'
    );
    expect(sellMedia.slot('heroMediaId')).toBeNull();
    expect(sellMedia.isDirty).toBe(true);
  });

  it('a re-read that fails keeps what the open read named', async () => {
    getJourneySellMedia.mockResolvedValue({
      ...PERSISTED,
      missingMedia: [{ id: DELETED, title: 'Winter Light (rough cut)' }],
    });
    await sellMedia.open(PAGE_ID);
    cachedRead(PERSISTED, async () => {
      throw new Error('offline');
    });

    await expect(sellMedia.refreshMissing()).resolves.toBeUndefined();
    expect(sellMedia.missingTitle('previewVideoMediaId')).toBe(
      'Winter Light (rough cut)'
    );
  });
});
