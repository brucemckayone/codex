/**
 * The editor session: open (upgrade + crash recovery), the draft/published
 * save split, the publish gate and the three status transitions, and the two
 * guards. Remotes are mocked; the three stores are the real modules.
 */
import type { PageSection } from '@codex/shared-types';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JourneyPageRecord } from '$lib/page-builder';
import { RECIPE_IDS, RECIPES } from '$lib/page-builder/kit/model/recipes';

const remotes = vi.hoisted(() => ({
  getJourneyForBuilder: vi.fn(),
  saveJourneyPage: vi.fn(),
  updateJourneyOffer: vi.fn(),
  getCourseCurriculum: vi.fn(),
  getCourseOffer: vi.fn(),
  getCoursePagePreview: vi.fn(),
  resolveSellPreview: vi.fn(),
  getJourneySellMedia: vi.fn(),
  updateJourneySellMedia: vi.fn(),
  getCourseMonetisation: vi.fn(),
  updateCourseMonetisation: vi.fn(),
}));
const nav = vi.hoisted(() => ({
  guards: [] as Array<(navigation: unknown) => void>,
  goto: vi.fn(),
  invalidate: vi.fn(),
}));
const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
  add: vi.fn(() => ({ id: 'said' })),
  dismiss: vi.fn(),
}));

vi.mock('$app/navigation', () => ({
  beforeNavigate: (guard: (navigation: unknown) => void) => {
    nav.guards.push(guard);
  },
  goto: (...args: unknown[]) => nav.goto(...args),
  invalidate: (...args: unknown[]) => nav.invalidate(...args),
}));
vi.mock('$app/state', () => ({
  page: {
    url: new URL('http://studio-alpha.lvh.me:3000/studio/journeys/p/page-next'),
    params: {},
  },
}));
vi.mock('$lib/components/ui/Toast/toast-store', () => ({ toast: toasts }));
vi.mock('$lib/remote/journeys.remote', () => ({
  getJourneyForBuilder: (input: unknown) => remotes.getJourneyForBuilder(input),
  saveJourneyPage: (input: unknown) => remotes.saveJourneyPage(input),
  updateJourneyOffer: (input: unknown) => remotes.updateJourneyOffer(input),
  getCourseCurriculum: (input: unknown) => remotes.getCourseCurriculum(input),
  getCourseOffer: (input: unknown) => remotes.getCourseOffer(input),
  getCoursePagePreview: (input: unknown) => remotes.getCoursePagePreview(input),
  resolveSellPreview: (input: unknown) => remotes.resolveSellPreview(input),
  getJourneySellMedia: (input: unknown) => remotes.getJourneySellMedia(input),
  updateJourneySellMedia: (input: unknown) =>
    remotes.updateJourneySellMedia(input),
  deleteJourneyCover: vi.fn(),
  deleteJourneyHeroImage: vi.fn(),
  deleteJourneySignatureImage: vi.fn(),
  getCourseMonetisation: (input: unknown) =>
    remotes.getCourseMonetisation(input),
  updateCourseMonetisation: (input: unknown) =>
    remotes.updateCourseMonetisation(input),
  // The store re-reads the plan's price changes after a re-price.
  getCoursePlanPriceChanges: () => ({ refresh: async () => {} }),
}));
vi.mock('$lib/remote/media.remote', () => ({
  listMedia: vi.fn(async () => ({ items: [] })),
}));

const { createBuilderSession } = await import('./builder-session.svelte');
const { pageBuilder } = await import(
  '$lib/page-builder/page-builder-store.svelte'
);
const { monetisation } = await import(
  '$lib/page-builder/monetisation-store.svelte'
);
const { sellMedia } = await import('$lib/page-builder/sell-media-store.svelte');

type Session = ReturnType<typeof createBuilderSession>;

/** A remote query as the session reads it, reactive like the real one. */
class FakeQuery<T> {
  current = $state<T | null | undefined>(undefined);
  loading = $state(true);
  error = $state<unknown>(undefined);
  refresh = vi.fn(async () => {});
}

const PAGE_ID = '00000000-0000-4000-8000-0000000000a1';
const STORAGE_KEY = 'codex:page-builder';

const hero = (): PageSection => ({
  id: 'sec-hero',
  type: 'hero',
  enabled: true,
  props: { heading: 'Find your ground' },
});

function record(overrides: Partial<JourneyPageRecord> = {}): JourneyPageRecord {
  return {
    id: PAGE_ID,
    organizationId: 'org-1',
    publishedAt: null,
    pageType: 'course',
    slug: 'bone-deep',
    title: 'Bone Deep',
    status: 'draft',
    subjectType: null,
    subjectId: null,
    brandOverrides: null,
    design: { style: 'bold' },
    sections: [hero()],
    ...overrides,
  };
}

/** The legacy row shape the old builder stored. */
function legacyRecord(): JourneyPageRecord {
  return record({
    design: { width: 'wide', density: 'regular' },
    sections: [
      {
        id: 'sec-hero',
        type: 'hero',
        enabled: true,
        variant: 'split-media',
        props: { headline: 'Bone Deep' },
      },
      {
        id: 'sec-ache',
        type: 'ache',
        enabled: true,
        design: { surface: 'invert' },
        props: { heading: 'You already know' },
      },
    ],
  });
}

let draft: FakeQuery<JourneyPageRecord>;
let stop: (() => void) | null = null;

function start(loaded: JourneyPageRecord | null = record()): Session {
  draft.current = loaded;
  draft.loading = false;
  let session: Session | undefined;
  stop = $effect.root(() => {
    session = createBuilderSession({ pageId: () => PAGE_ID });
  });
  flushSync();
  if (!session) throw new Error('session not created');
  return session;
}

function editHeading(value: string): void {
  pageBuilder.setSectionProp('sec-hero', 'heading', value);
  flushSync();
}

/** The tab goes down: the session is gone, its recovery row is not. */
function crash(): void {
  const row = sessionStorage.getItem(STORAGE_KEY);
  stop?.();
  stop = null;
  if (row) sessionStorage.setItem(STORAGE_KEY, row);
}

/** Resolve the promises a save chain awaits, one macrotask at a time. */
async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await Promise.resolve();
  flushSync();
}

/** Settle a whole chain: a save, then the follow-up it queued. */
async function drain(): Promise<void> {
  for (let i = 0; i < 8; i++) await settle();
}

function deferred<T = void>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** The course the monetisation leg reads and writes, as the remote returns it. */
function plan(priceMonthly: number) {
  return {
    courseId: 'course-1',
    subscription: { priceMonthly, priceAnnual: 10000 },
    tierIds: [],
    tierOptions: [],
  };
}

/** The sell media the media leg writes, as the remote echoes it back. */
function mediaEcho(heroMediaId: string | null) {
  return {
    courseId: 'course-1',
    introVideoMediaId: null,
    previewVideoMediaId: null,
    guideVideoMediaId: null,
    guidePortraitMediaId: null,
    heroMediaId,
    signatureMediaId: null,
    coverImageUrl: null,
  };
}

/**
 * An in-memory `BroadcastChannel`, delivering synchronously to every OTHER
 * open channel of the same name — never back to the sender, as the real one.
 */
class FakeChannel {
  static open: FakeChannel[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  constructor(readonly name: string) {
    FakeChannel.open.push(this);
  }
  postMessage(data: unknown): void {
    for (const other of FakeChannel.open) {
      if (other !== this && other.name === this.name)
        other.onmessage?.({ data });
    }
  }
  close(): void {
    FakeChannel.open = FakeChannel.open.filter((channel) => channel !== this);
  }
}

/** A second editor tab on the same page, as the session's channel sees it. */
function otherTab(): FakeChannel {
  return new FakeChannel(`codex:page-builder:${PAGE_ID}`);
}

beforeEach(() => {
  vi.stubGlobal('BroadcastChannel', FakeChannel);
  FakeChannel.open = [];
  draft = new FakeQuery<JourneyPageRecord>();
  remotes.getJourneyForBuilder.mockImplementation(() => draft);
  remotes.saveJourneyPage.mockReset().mockResolvedValue(undefined);
  remotes.updateJourneyOffer.mockReset().mockResolvedValue(undefined);
  for (const read of [
    remotes.getCourseCurriculum,
    remotes.getCourseOffer,
    remotes.getCoursePagePreview,
    remotes.resolveSellPreview,
  ]) {
    read.mockReset().mockReturnValue(undefined);
  }
  remotes.getJourneySellMedia.mockReset().mockResolvedValue(null);
  remotes.updateJourneySellMedia.mockReset();
  remotes.getCourseMonetisation.mockReset().mockResolvedValue(null);
  remotes.updateCourseMonetisation.mockReset();
  nav.guards.length = 0;
  nav.goto.mockReset().mockResolvedValue(undefined);
  nav.invalidate.mockReset().mockResolvedValue(undefined);
  for (const spy of Object.values(toasts)) spy.mockClear();
  sessionStorage.clear();
});

afterEach(() => {
  stop?.();
  stop = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('load', () => {
  it('reports loading, then missing for a page this org does not have', () => {
    draft.loading = true;
    let session: Session | undefined;
    stop = $effect.root(() => {
      session = createBuilderSession({ pageId: () => PAGE_ID });
    });
    flushSync();
    expect(session?.load).toBe('loading');
    draft.current = null;
    draft.loading = false;
    flushSync();
    expect(session?.load).toBe('missing');
  });

  it('reports a failed read with its message, never the spinner', () => {
    let session: Session | undefined;
    stop = $effect.root(() => {
      session = createBuilderSession({ pageId: () => PAGE_ID });
    });
    // A rejected query: `current` stays undefined and `loading` goes false.
    draft.error = { status: 500, body: { message: 'Worker down' } };
    draft.loading = false;
    flushSync();
    expect(session?.load).toBe('error');
    expect(session?.loadError).toBe('Worker down');
  });
});

describe('open', () => {
  it('upgrades a legacy page before the store sees it, and stays clean', () => {
    const session = start(legacyRecord());
    expect(session.load).toBe('ready');
    const pending = pageBuilder.pending;
    expect(pending?.design).toEqual({ style: 'bold' });
    expect(pending?.sections.map((s) => s.type)).toEqual(['hero', 'problem']);
    expect(pending?.sections[0].props).toEqual({ heading: 'Bone Deep' });
    expect(pending?.sections[0].variant).toBe('split');
    expect(pending?.sections[1].design).toEqual({ scheme: 'contrast' });
    // The upgraded page IS the baseline: nothing to save until an edit.
    expect(session.isDirty).toBe(false);
    expect(session.page?.sections).toHaveLength(2);
  });

  it('restores unsaved changes edited from the page the server still holds', () => {
    start(legacyRecord());
    pageBuilder.updateMeta('title', 'Bone Deep, recovered');
    flushSync();
    crash();

    const session = start(legacyRecord());
    // The draft is the UPGRADED page it was edited as, with the edit on it.
    expect(pageBuilder.pending?.sections.map((s) => s.type)).toEqual([
      'hero',
      'problem',
    ]);
    expect(pageBuilder.pending?.title).toBe('Bone Deep, recovered');
    expect(session.isDirty).toBe(true);
    expect(toasts.info).toHaveBeenCalledWith('Restored your unsaved changes');
  });

  it('reloading with a recovery row older than the server copy does not autosave it', async () => {
    vi.useFakeTimers();
    start();
    editHeading('Typed in this tab');
    crash();

    // Meanwhile another tab renamed the page and published it.
    const session = start(
      record({ title: 'Edited in the other tab', status: 'published' })
    );
    expect(pageBuilder.pending?.title).toBe('Edited in the other tab');
    expect(pageBuilder.pending?.sections[0].props.heading).toBe(
      'Find your ground'
    );
    expect(session.status).toBe('published');
    expect(session.isDirty).toBe(false);
    expect(toasts.warning).toHaveBeenCalledWith(
      'Unsaved changes from an earlier session weren’t restored because the page has changed since.'
    );
    vi.advanceTimersByTime(5000);
    await settle();
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
  });

  it('never takes the status from a recovery row', () => {
    start();
    // The tab went down mid-publish, with the status already flipped.
    pageBuilder.updateMeta('status', 'published', { record: false });
    editHeading('Typed before the crash');
    crash();

    const session = start();
    expect(pageBuilder.pending?.sections[0].props.heading).toBe(
      'Typed before the crash'
    );
    expect(session.status).toBe('draft');
  });
});

describe('autosave', () => {
  it('saves a draft ~1.5s after the last change, in v2 vocabulary', async () => {
    vi.useFakeTimers();
    const session = start(legacyRecord());
    editHeading('Bone Deep, again');
    vi.advanceTimersByTime(1000);
    editHeading('Bone Deep, again and again');
    vi.advanceTimersByTime(1000);
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600);
    await settle();
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(1);
    const sent = remotes.saveJourneyPage.mock.calls[0][0];
    expect(sent.design).toEqual({ style: 'bold' });
    expect(sent.sections.map((s: PageSection) => s.type)).toEqual([
      'hero',
      'problem',
    ]);
    expect(sent.sections[0].props.heading).toBe('Bone Deep, again and again');
    // The save's own chain, however deep, before reading where it ended.
    await drain();
    expect(session.isDirty).toBe(false);
    expect(session.saveStatus).toBe('saved');
  });

  it('never autosaves a published page — changes wait for Publish changes', async () => {
    vi.useFakeTimers();
    const session = start(record({ status: 'published' }));
    editHeading('A live edit');
    vi.advanceTimersByTime(5000);
    await settle();
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
    expect(session.hasUnpublishedChanges).toBe(true);
  });

  it('does not mark keystrokes typed during a save as saved', async () => {
    vi.useFakeTimers();
    const first = deferred();
    remotes.saveJourneyPage.mockImplementationOnce(() => first.promise);
    const session = start();
    editHeading('Sent in the first save');
    vi.advanceTimersByTime(1500);
    await settle();
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(1);
    editHeading('Typed while it was saving');
    first.resolve();
    await settle();
    await settle();
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(2);
    expect(
      remotes.saveJourneyPage.mock.calls[1][0].sections[0].props.heading
    ).toBe('Typed while it was saving');
    expect(session.isDirty).toBe(false);
  });

  it('a crash after an overtaken save still restores the edit typed during it', async () => {
    vi.useFakeTimers();
    const first = deferred();
    remotes.saveJourneyPage
      .mockImplementationOnce(() => first.promise)
      // The follow-up never lands: the tab goes down first.
      .mockImplementationOnce(() => new Promise(() => {}));
    start();
    editHeading('Sent in the first save');
    vi.advanceTimersByTime(1500);
    await settle();
    editHeading('Typed while it was saving');
    first.resolve();
    await drain();
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(2);
    crash();

    // The server holds what the first save sent, so the draft still applies.
    start(
      record({
        sections: [{ ...hero(), props: { heading: 'Sent in the first save' } }],
      })
    );
    expect(pageBuilder.pending?.sections[0].props.heading).toBe(
      'Typed while it was saving'
    );
    expect(toasts.info).toHaveBeenCalledWith('Restored your unsaved changes');
  });

  it('a one-off price typed during an autosave survives the save', async () => {
    vi.useFakeTimers();
    const first = deferred();
    remotes.saveJourneyPage.mockImplementationOnce(() => first.promise);
    const session = start();
    pageBuilder.updateOffer({ oneOffEnabled: true, oneOffPriceCents: 4900 });
    flushSync();
    vi.advanceTimersByTime(1500);
    await settle();
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(1);

    // Corrected while the page leg is in flight.
    pageBuilder.updateOffer({ oneOffPriceCents: 4500 });
    flushSync();
    first.resolve();
    await drain();

    const sent = remotes.updateJourneyOffer.mock.calls.map(
      (call) => call[0].offer.oneOffPriceCents
    );
    expect(sent).toEqual([4900, 4500]);
    expect(pageBuilder.pending?.offer?.oneOffPriceCents).toBe(4500);
    expect(session.isDirty).toBe(false);
    expect(session.saveStatus).toBe('saved');
  });

  it('a price typed during the monetisation leg is not reverted', async () => {
    vi.useFakeTimers();
    remotes.getCourseMonetisation.mockResolvedValue(plan(1000));
    const inflight = deferred<ReturnType<typeof plan>>();
    remotes.updateCourseMonetisation
      .mockImplementationOnce(() => inflight.promise)
      .mockResolvedValueOnce(plan(2900));
    const session = start(
      record({ subjectType: 'course', subjectId: 'course-1' })
    );
    await settle();
    expect(monetisation.loaded).toBe(true);

    monetisation.setPriceMonthly(2000);
    flushSync();
    vi.advanceTimersByTime(1500);
    await drain();
    expect(remotes.updateCourseMonetisation).toHaveBeenCalledTimes(1);

    // Typed while the Stripe-backed write is in flight.
    monetisation.setPriceMonthly(2900);
    flushSync();
    inflight.resolve(plan(2000));
    await drain();

    const sent = remotes.updateCourseMonetisation.mock.calls.map(
      (call) => call[0].subscriptionPriceMonthly
    );
    expect(sent).toEqual([2000, 2900]);
    expect(monetisation.draft.priceMonthlyCents).toBe(2900);
    expect(session.isDirty).toBe(false);
    expect(session.saveStatus).toBe('saved');
  });

  it('an offer set back after a later leg failed is sent again', async () => {
    vi.useFakeTimers();
    remotes.updateJourneySellMedia
      .mockRejectedValueOnce({ body: { message: 'That clip is not ready' } })
      .mockResolvedValueOnce(mediaEcho('media-2'));
    const session = start(
      record({
        subjectType: 'course',
        subjectId: 'course-1',
        offer: { oneOffEnabled: true, oneOffPriceCents: 4900 },
      })
    );
    await settle();
    expect(sellMedia.loaded).toBe(true);
    const oneOffPrices = () =>
      remotes.updateJourneyOffer.mock.calls.map(
        (call) => call[0].offer.oneOffPriceCents
      );

    pageBuilder.updateOffer({ oneOffPriceCents: 5900 });
    sellMedia.setSlot('heroMediaId', 'media-1');
    flushSync();
    vi.advanceTimersByTime(1500);
    await drain();
    // The price landed; the media leg after it was refused.
    expect(oneOffPrices()).toEqual([5900]);
    expect(session.saveStatus).toBe('error');

    // The creator changes their mind about the price, and fixes the media.
    pageBuilder.updateOffer({ oneOffPriceCents: 4900 });
    sellMedia.setSlot('heroMediaId', 'media-2');
    flushSync();
    vi.advanceTimersByTime(1500);
    await drain();

    // The server holds £59, so £49 is a change and is sent.
    expect(oneOffPrices()).toEqual([5900, 4900]);
    expect(session.isDirty).toBe(false);
    expect(session.saveStatus).toBe('saved');
  });

  it('toasts a failed autosave once, with the server’s reason', async () => {
    vi.useFakeTimers();
    remotes.saveJourneyPage.mockRejectedValue({
      body: { message: 'The slug "bone-deep" is already in use' },
    });
    const session = start();
    editHeading('Will not save');
    vi.advanceTimersByTime(1500);
    await settle();
    expect(session.saveStatus).toBe('error');
    expect(toasts.error).toHaveBeenCalledTimes(1);
    expect(toasts.error.mock.calls[0][1]).toContain('already in use');
  });
});

describe('publish', () => {
  it('refuses a page with no hero, names why and focuses nothing it cannot', async () => {
    const session = start(record({ sections: [] }));
    const result = await session.publish();
    expect(result.ok).toBe(false);
    expect(toasts.error).toHaveBeenCalled();
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
    expect(session.status).toBe('draft');
  });

  it('refuses a second hero and selects it for the creator', async () => {
    const session = start(
      record({ sections: [hero(), { ...hero(), id: 'sec-hero-2' }] })
    );
    const result = await session.publish();
    expect(result).toEqual({ ok: false, reveal: 'sec-hero-2' });
    expect(pageBuilder.selectedSectionId).toBe('sec-hero-2');
  });

  it('publishes a draft: status, one save, a clean page', async () => {
    const session = start();
    const result = await session.publish();
    await settle();
    expect(result.ok).toBe(true);
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(1);
    expect(remotes.saveJourneyPage.mock.calls[0][0].status).toBe('published');
    expect(session.status).toBe('published');
    expect(session.isDirty).toBe(false);
    expect(toasts.success).toHaveBeenCalledWith('Page published');
  });

  it('rolls the status back when nothing reached the server', async () => {
    remotes.saveJourneyPage.mockRejectedValue(new Error('offline'));
    const session = start();
    const result = await session.publish();
    expect(result.ok).toBe(false);
    expect(session.status).toBe('draft');
    expect(toasts.success).not.toHaveBeenCalled();
  });

  it('keeps the page live when only a later leg failed', async () => {
    remotes.updateJourneyOffer.mockRejectedValue({
      body: { message: 'Set a one-off price' },
    });
    const session = start();
    pageBuilder.updateOffer({ oneOffEnabled: true });
    flushSync();
    const result = await session.publish();
    expect(result.ok).toBe(false);
    // The page row — with its status — landed before the pricing leg.
    expect(remotes.saveJourneyPage.mock.calls[0][0].status).toBe('published');
    expect(session.status).toBe('published');
  });

  it('publishes changes on a live page', async () => {
    const session = start(record({ status: 'published' }));
    editHeading('A better promise');
    const result = await session.publishChanges();
    expect(result.ok).toBe(true);
    expect(
      remotes.saveJourneyPage.mock.calls[0][0].sections[0].props.heading
    ).toBe('A better promise');
    expect(session.hasUnpublishedChanges).toBe(false);
  });

  it('unpublishes back to a draft', async () => {
    const session = start(record({ status: 'published' }));
    const ok = await session.unpublish();
    expect(ok).toBe(true);
    expect(remotes.saveJourneyPage.mock.calls[0][0].status).toBe('draft');
    expect(session.status).toBe('draft');
  });

  it('claims no publish when the editor closes before the status is saved', async () => {
    vi.useFakeTimers();
    const first = deferred();
    remotes.saveJourneyPage.mockImplementationOnce(() => first.promise);
    const session = start();
    editHeading('In flight with the draft status');
    vi.advanceTimersByTime(1500);
    await settle();
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(1);

    const publishing = session.publish();
    // The creator leaves before the in-flight save comes back.
    stop?.();
    stop = null;
    first.resolve();
    const result = await publishing;
    await settle();

    expect(result.ok).toBe(false);
    expect(toasts.success).not.toHaveBeenCalled();
    // Nothing ever sent the new status.
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(1);
    expect(remotes.saveJourneyPage.mock.calls[0][0].status).toBe('draft');
  });
});

/**
 * Codex-6sbn1: the server will not put a course page live while a slot holds
 * media deleted from its library (422, `code: 'MEDIA_DELETED'`, the slots).
 */
describe('published with no way in', () => {
  const NO_WAY_IN = 'It is live, but nobody can join yet';
  const course = () => record({ subjectType: 'course', subjectId: 'course-1' });
  const offered = (current: unknown, error?: unknown) => {
    const query = new FakeQuery<unknown>();
    query.current = current;
    query.error = error;
    query.loading = false;
    remotes.getCourseOffer.mockReturnValue(query);
  };

  it('says so, and where to add one, and stays until it is closed', async () => {
    offered({ paths: [] });
    expect((await start(course()).publish()).ok).toBe(true);
    expect(toasts.success).toHaveBeenCalledWith('Page published');
    expect(toasts.add).toHaveBeenCalledTimes(1);
    expect(toasts.add).toHaveBeenCalledWith(
      expect.objectContaining({
        title: NO_WAY_IN,
        description: 'Add a price or a membership in Offer.',
      }),
      { closeDelay: 0 }
    );
  });

  it('is taken back when it is no longer true: a way in, or no longer live', async () => {
    const query = new FakeQuery<unknown>();
    query.current = { paths: [] };
    query.loading = false;
    remotes.getCourseOffer.mockReturnValue(query);
    const session = start(course());
    await session.publish();
    flushSync();
    expect(toasts.dismiss).not.toHaveBeenCalled();
    query.current = { paths: [{ kind: 'purchase', priceCents: 6900 }] };
    flushSync();
    expect(toasts.dismiss).toHaveBeenCalledExactlyOnceWith('said');

    query.current = { paths: [] };
    toasts.dismiss.mockClear();
    await session.unpublish();
    await session.publish();
    flushSync();
    await session.unpublish();
    flushSync();
    expect(toasts.dismiss).toHaveBeenCalledExactlyOnceWith('said');
  });

  it('goes with the builder, and leaves nothing said of another page', async () => {
    offered({ paths: [] });
    await start(course()).publish();
    flushSync();
    stop?.();
    stop = null;
    expect(toasts.dismiss).toHaveBeenCalledExactlyOnceWith('said');
  });

  it('says nothing when there is one', async () => {
    offered({ paths: [{ kind: 'purchase', priceCents: 6900 }] });
    expect((await start(course()).publish()).ok).toBe(true);
    expect(toasts.add).not.toHaveBeenCalled();
  });

  it('says nothing of an offer that was not read', async () => {
    for (const read of [
      () => offered(undefined, { status: 500 }),
      () => offered(undefined),
      () => offered({ paths: [] }, { status: 500 }),
    ]) {
      read();
      expect((await start(course()).publish()).ok).toBe(true);
      stop?.();
    }
    expect(toasts.add).not.toHaveBeenCalled();
  });

  it('says nothing of a page that sells no course', async () => {
    offered({ paths: [] });
    expect((await start(record()).publish()).ok).toBe(true);
    expect(toasts.add).not.toHaveBeenCalled();
  });

  it('says nothing when it did not go live', async () => {
    offered({ paths: [] });
    remotes.saveJourneyPage.mockRejectedValue(new Error('offline'));
    expect((await start(course()).publish()).ok).toBe(false);
    expect(toasts.add).not.toHaveBeenCalled();
  });
});

describe('a publish refused for want of payouts', () => {
  const REFUSED = 'Set up payouts before publishing paid content.';

  it('says it can’t be published, not that nothing was saved, and gives the way there', async () => {
    remotes.saveJourneyPage.mockRejectedValue({
      status: 422,
      body: { message: REFUSED, code: 'CREATOR_CONNECT_REQUIRED' },
    });
    const session = start();
    expect(await session.publish()).toEqual({ ok: false });
    expect(session.status).toBe('draft');
    expect(toasts.error).not.toHaveBeenCalled();
    expect(toasts.add).toHaveBeenCalledWith({
      title: 'This page can’t be published yet',
      description: REFUSED,
      variant: 'error',
      action: { label: 'Set up payouts', href: '/studio/monetisation' },
    });
  });

  it('any other refusal is still a save that failed', async () => {
    remotes.saveJourneyPage.mockRejectedValue({
      status: 409,
      body: { message: 'That address is taken.', code: 'CONFLICT' },
    });
    expect((await start().publish()).ok).toBe(false);
    expect(toasts.add).not.toHaveBeenCalled();
    expect(toasts.error).toHaveBeenCalledWith(
      'Couldn’t save your changes',
      'That address is taken.'
    );
  });
});

describe('a publish refused over deleted media', () => {
  const REFUSED =
    'Replace the deleted media on this course page before you publish it.';
  const BLOCKED = 'This page can’t be published yet';
  const course = () => record({ subjectType: 'course', subjectId: 'course-1' });
  const refusal = (slots: unknown[]) => ({
    status: 422,
    body: { message: REFUSED, code: 'MEDIA_DELETED', slots },
  });

  it('says why and where, each slot with its deleted item’s title, and stays a draft', async () => {
    const held = { ...mediaEcho(null), previewVideoMediaId: 'media-gone' };
    remotes.getJourneySellMedia.mockResolvedValue(held);
    remotes.saveJourneyPage.mockRejectedValue(refusal(['reel', 'hero']));
    const session = start(course());
    await settle();
    // Deleted after the builder opened: only a fresh read knows. The read is
    // still cached, as kit keeps one something tracks.
    const read = {
      ready: true,
      loading: false,
      current: held as Record<string, unknown>,
      refresh: vi.fn(async () => {
        read.current = {
          ...held,
          missingMedia: [{ id: 'media-gone', title: 'Winter Light' }],
        };
      }),
    };
    remotes.getJourneySellMedia.mockReturnValue(read);
    expect(sellMedia.missingTitle('previewVideoMediaId')).toBeNull();

    const result = await session.publish();

    // The title is in the toast: it waited for the fresh read.
    expect(result).toEqual({ ok: false });
    expect(toasts.error).toHaveBeenCalledTimes(1);
    expect(toasts.error).toHaveBeenCalledWith(
      BLOCKED,
      `${REFUSED} Settings → Media: Hero film, Practice reel (Winter Light).`
    );
    expect(toasts.success).not.toHaveBeenCalled();
    expect(session.status).toBe('draft');
    expect(read.refresh).toHaveBeenCalledTimes(1);
    expect(sellMedia.missingTitle('previewVideoMediaId')).toBe('Winter Light');
  });

  it('a refusal naming no slot this build knows says why in the server’s words alone', async () => {
    remotes.saveJourneyPage.mockRejectedValue(refusal(['trailer']));
    const session = start(course());
    await settle();

    const result = await session.publish();

    expect(result).toEqual({ ok: false });
    expect(toasts.error).toHaveBeenCalledWith(BLOCKED, REFUSED);
  });

  it('Replace then Publish is not refused: the new media is saved before the page goes live', async () => {
    remotes.getJourneySellMedia.mockResolvedValue(mediaEcho('media-gone'));
    let replaced = false;
    remotes.updateJourneySellMedia.mockImplementation(async () => {
      replaced = true;
      return mediaEcho('media-new');
    });
    // The server as it is: a publish while the course still holds the
    // deleted item is refused.
    remotes.saveJourneyPage.mockImplementation(
      async (input: { status: string }) => {
        if (input.status === 'published' && !replaced) {
          throw refusal(['hero']);
        }
      }
    );
    const session = start(course());
    await settle();
    expect(sellMedia.loaded).toBe(true);
    // Replace, and Publish before the autosave's debounce runs.
    sellMedia.setSlot('heroMediaId', 'media-new');
    flushSync();

    const result = await session.publish();

    expect(result.ok).toBe(true);
    const pages = remotes.saveJourneyPage.mock;
    expect(pages.calls.map((call) => call[0].status)).toEqual([
      'draft',
      'published',
    ]);
    // The media landed between the two: before the page went live.
    const mediaAt = remotes.updateJourneySellMedia.mock.invocationCallOrder[0];
    expect(mediaAt).toBeGreaterThan(pages.invocationCallOrder[0]);
    expect(mediaAt).toBeLessThan(pages.invocationCallOrder[1]);
    expect(session.status).toBe('published');
  });
});

describe('the status is never an undo step', () => {
  it('undo after publish never changes the status, and never unpublishes', async () => {
    vi.useFakeTimers();
    const session = start();
    editHeading('Before going live');
    expect((await session.publish()).ok).toBe(true);
    await settle();
    remotes.saveJourneyPage.mockClear();

    editHeading('An edit on the live page');
    while (pageBuilder.canUndo) pageBuilder.undo();
    flushSync();

    expect(pageBuilder.pending?.sections[0].props.heading).toBe(
      'Find your ground'
    );
    expect(session.status).toBe('published');
    vi.advanceTimersByTime(5000);
    await settle();
    // Still live, so nothing autosaves — and nothing ever sent 'draft'.
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
  });

  it('undo after unpublish never shows Live over a draft', async () => {
    const session = start(record({ status: 'published' }));
    editHeading('A live edit');
    expect(await session.unpublish()).toBe(true);

    while (pageBuilder.canUndo) pageBuilder.undo();
    flushSync();

    expect(session.status).toBe('draft');
    expect(session.hasUnpublishedChanges).toBe(false);
  });

  it('a failed publish rolls back without leaving a step to undo', async () => {
    remotes.saveJourneyPage.mockRejectedValue(new Error('offline'));
    const session = start();
    expect((await session.publish()).ok).toBe(false);

    expect(session.status).toBe('draft');
    expect(pageBuilder.canUndo).toBe(false);
  });
});

/**
 * An action the creator started says when it fails, every time. The autosave
 * toast is deduped (one per distinct failure), and routed through it, an
 * action that failed the same way as the last autosave said nothing at all.
 */
describe('an action the creator started reports its own failure', () => {
  const IN_USE = 'The slug "bone-deep" is already in use';

  it('Publish says why it failed, even when the last autosave failed the same way', async () => {
    vi.useFakeTimers();
    remotes.saveJourneyPage.mockRejectedValue({ body: { message: IN_USE } });
    const session = start();
    editHeading('Will not save');
    vi.advanceTimersByTime(1500);
    await settle();
    expect(toasts.error).toHaveBeenCalledTimes(1);

    expect((await session.publish()).ok).toBe(false);

    expect(toasts.error).toHaveBeenCalledTimes(2);
    expect(toasts.error.mock.calls[1][1]).toBe(IN_USE);
    expect(session.status).toBe('draft');
  });

  it('Publish changes and Unpublish say so on every failed attempt', async () => {
    remotes.saveJourneyPage.mockRejectedValue(new Error('offline'));
    const session = start(record({ status: 'published' }));
    editHeading('A live edit');

    await session.publishChanges();
    await session.publishChanges();
    expect(toasts.error).toHaveBeenCalledTimes(2);

    expect(await session.unpublish()).toBe(false);
    expect(toasts.error).toHaveBeenCalledTimes(3);
    expect(toasts.error.mock.calls.map((call) => call[1])).toEqual([
      'offline',
      'offline',
      'offline',
    ]);
  });

  it('leaving says why the save failed, and stays on the page', async () => {
    vi.useFakeTimers();
    remotes.saveJourneyPage.mockRejectedValue({ body: { message: IN_USE } });
    start();
    editHeading('Will not save');
    vi.advanceTimersByTime(1500);
    await settle();
    expect(toasts.error).toHaveBeenCalledTimes(1);

    const cancel = vi.fn();
    nav.guards[0]({
      willUnload: false,
      to: { url: new URL('http://studio-alpha.lvh.me:3000/studio/journeys') },
      cancel,
    });
    await settle();

    expect(cancel).toHaveBeenCalled();
    expect(nav.goto).not.toHaveBeenCalled();
    expect(toasts.error).toHaveBeenCalledTimes(2);
    expect(toasts.error.mock.calls[1][1]).toBe(IN_USE);
  });

  it('a background repeat of a failure already reported does not toast again', async () => {
    vi.useFakeTimers();
    remotes.saveJourneyPage.mockRejectedValue(new Error('offline'));
    const session = start();
    expect((await session.publish()).ok).toBe(false);
    expect(toasts.error).toHaveBeenCalledTimes(1);

    editHeading('Still offline');
    vi.advanceTimersByTime(1500);
    await settle();

    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(2);
    expect(toasts.error).toHaveBeenCalledTimes(1);
  });
});

/**
 * Two editor tabs on one page. A save sends the WHOLE page, so the tab that
 * saves last silently wins — unless the other one knows its copy is stale.
 */
describe('another tab on the same page', () => {
  /** The other tab announces that it saved this page. */
  function savedElsewhere(): void {
    otherTab().postMessage({ tab: 'the-other-tab' });
    flushSync();
  }

  it('hears about each save this tab makes, and this tab stays editable', async () => {
    const heard = vi.fn();
    otherTab().onmessage = heard;
    const session = start(record({ status: 'published' }));
    editHeading('A better promise');
    expect((await session.publishChanges()).ok).toBe(true);

    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard.mock.calls[0][0].data).toEqual({ tab: expect.any(String) });
    expect(session.stale).toBe(false);
  });

  it('once another tab has saved, this one stops saving and cannot publish', async () => {
    vi.useFakeTimers();
    const session = start();
    editHeading('Typed in this tab');
    savedElsewhere();

    expect(session.stale).toBe(true);
    // The scheduled save is gone, and so is its "Saving…".
    expect(session.saveStatus).toBe('idle');
    vi.advanceTimersByTime(5000);
    await settle();
    editHeading('Typed after the other tab saved');
    vi.advanceTimersByTime(5000);
    await settle();
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();

    // Nor can it put its older copy live.
    expect((await session.publish()).ok).toBe(false);
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
    expect(session.status).toBe('draft');
  });

  it('a stale live page can neither publish its changes nor unpublish', async () => {
    const session = start(record({ status: 'published' }));
    editHeading('Not published yet');
    savedElsewhere();

    expect((await session.publishChanges()).ok).toBe(false);
    expect(await session.unpublish()).toBe(false);
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
    expect(session.status).toBe('published');
  });

  it('a stale draft leaves without saving first', async () => {
    start();
    editHeading('Cannot be saved now');
    savedElsewhere();
    const cancel = vi.fn();
    nav.guards[0]({
      willUnload: false,
      to: { url: new URL('http://studio-alpha.lvh.me:3000/studio/journeys') },
      cancel,
    });
    await settle();

    expect(cancel).not.toHaveBeenCalled();
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
  });

  it('its Reload leaves without the browser’s leave prompt', () => {
    const session = start();
    editHeading('Cannot be saved now');
    savedElsewhere();

    // jsdom prints "Not implemented: navigation" instead of reloading.
    session.reloadTab();
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);

    expect(unload.defaultPrevented).toBe(false);
  });
});

/**
 * Another DEVICE on the same page (Codex-61zsk.18). No channel reaches it, so
 * each save names the revision this copy was made from, and the server
 * refuses one made from a copy older than its own (412). The tab then goes
 * stale, as for another tab.
 */
describe('another device on the same page', () => {
  const READ = 'a'.repeat(32);
  const SAVED = 'b'.repeat(32);
  const failure = (status: number, message: string) =>
    Object.assign(new Error(message), { status });

  it('names the revision it read, then the one each save returns', async () => {
    vi.useFakeTimers();
    remotes.saveJourneyPage.mockResolvedValue({ revision: SAVED });
    start(record({ revision: READ }));
    editHeading('First');
    vi.advanceTimersByTime(5000);
    await drain();
    editHeading('Second');
    vi.advanceTimersByTime(5000);
    await drain();

    expect(
      remotes.saveJourneyPage.mock.calls.map(([sent]) => sent.revision)
    ).toEqual([READ, SAVED]);
  });

  it('goes stale when the server refuses a save made from an older copy, and saves nothing more', async () => {
    vi.useFakeTimers();
    remotes.saveJourneyPage.mockRejectedValueOnce(
      failure(412, 'This page was saved somewhere else since you opened it.')
    );
    const session = start(record({ revision: READ }));
    editHeading('Typed on this device');
    vi.advanceTimersByTime(5000);
    await drain();

    expect(session.stale).toBe(true);
    editHeading('Typed after the refusal');
    vi.advanceTimersByTime(5000);
    await drain();
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(1);
  });

  it('opens nothing of a portal that is changed in the maker, and keeps nothing of it here', () => {
    const session = start(record({ inMaker: true }));
    expect(session.load).toBe('maker');
    expect(pageBuilder.isOpen).toBe(false);
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('stays editable when a save meets a slug in use (409), which editing fixes', async () => {
    vi.useFakeTimers();
    remotes.saveJourneyPage.mockRejectedValueOnce(
      failure(409, 'The slug "bone-deep" is already in use')
    );
    const session = start(record({ revision: READ }));
    editHeading('Typed');
    vi.advanceTimersByTime(5000);
    await drain();

    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(1);
    expect(session.stale).toBe(false);
  });

  // A save can commit after its answer is lost (a timeout, a 5xx): the
  // server's revision is then this tab's own, and the next save is refused.
  // That is not another device: the page it reads back is the lost save.
  const LANDED = 'c'.repeat(32);

  /** The read-back after a refusal: the page as `sent` left it. */
  function readsBack(sent: Record<string, unknown>, revision: string) {
    draft.refresh.mockImplementation(async () => {
      draft.current = {
        ...record(),
        slug: sent.slug as string,
        title: sent.title as string,
        status: sent.status as JourneyPageRecord['status'],
        brandOverrides:
          sent.brandOverrides as JourneyPageRecord['brandOverrides'],
        sections: sent.sections as PageSection[],
        design: sent.design as JourneyPageRecord['design'],
        revision,
      };
    });
  }

  it('does not go stale over its own save that landed unheard: it takes that revision and saves again', async () => {
    vi.useFakeTimers();
    remotes.saveJourneyPage
      .mockRejectedValueOnce(failure(408, 'The request timed out'))
      .mockRejectedValueOnce(
        failure(412, 'This page was saved somewhere else since you opened it.')
      )
      .mockResolvedValue({ revision: SAVED });
    const session = start(record({ revision: READ }));
    editHeading('Landed though unheard');
    vi.advanceTimersByTime(5000);
    await drain();
    readsBack(remotes.saveJourneyPage.mock.calls[0][0], LANDED);

    editHeading('Typed after the timeout');
    vi.advanceTimersByTime(5000);
    await drain();

    expect(session.stale).toBe(false);
    const calls = remotes.saveJourneyPage.mock.calls.map(([sent]) => sent);
    expect(calls.at(-1)?.revision).toBe(LANDED);
    expect(calls.at(-1)?.sections[0].props.heading).toBe(
      'Typed after the timeout'
    );
  });

  it('still goes stale when the page it reads back is not its lost save', async () => {
    vi.useFakeTimers();
    // A retry WOULD land, so only the comparison keeps it from being sent.
    remotes.saveJourneyPage
      .mockRejectedValueOnce(failure(408, 'The request timed out'))
      .mockRejectedValueOnce(
        failure(412, 'This page was saved somewhere else since you opened it.')
      )
      .mockResolvedValue({ revision: SAVED });
    const session = start(record({ revision: READ }));
    editHeading('Mine, unheard');
    vi.advanceTimersByTime(5000);
    await drain();
    readsBack(
      {
        ...remotes.saveJourneyPage.mock.calls[0][0],
        title: 'Retitled on another device',
      },
      LANDED
    );

    editHeading('Typed after the timeout');
    vi.advanceTimersByTime(5000);
    await drain();

    expect(session.stale).toBe(true);
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(2);
  });
});

/**
 * The four reads the canvas is drawn from besides the page. Each falls back
 * to its empty shape, so a FAILED read used to render as content that is
 * missing — no stages, no price, images on their plates — with nothing to
 * say it was only unread.
 */
describe('the course reads the canvas is drawn from', () => {
  const coursePage = () =>
    record({ subjectType: 'course', subjectId: 'course-1' });

  function answered<T>(current: T): FakeQuery<T> {
    const query = new FakeQuery<T>();
    query.current = current;
    query.loading = false;
    return query;
  }

  function failed(): FakeQuery<unknown> {
    const query = new FakeQuery<unknown>();
    query.loading = false;
    query.error = { status: 503, body: { message: 'Worker down' } };
    return query;
  }

  it('a failed read says so, and Retry reads again only what failed', () => {
    const curriculum = answered({ stages: [] });
    const preview = failed();
    remotes.getCourseCurriculum.mockReturnValue(curriculum);
    remotes.getCoursePagePreview.mockReturnValue(preview);
    const session = start(coursePage());

    expect(session.contextError).toBe(true);
    session.retryContext();
    expect(preview.refresh).toHaveBeenCalledOnce();
    expect(curriculum.refresh).not.toHaveBeenCalled();
  });

  it('says nothing while a read is loading, even when it is a retry of a failure', () => {
    const offer = new FakeQuery<unknown>();
    remotes.getCourseOffer.mockReturnValue(offer);
    const session = start(coursePage());
    expect(session.contextError).toBe(false);

    // A retry in flight: loading again, the last failure still on it.
    offer.error = { status: 500, body: { message: 'Worker down' } };
    offer.loading = true;
    flushSync();
    expect(session.contextError).toBe(false);

    offer.loading = false;
    flushSync();
    expect(session.contextError).toBe(true);
  });

  it('put away, it stays away until a read fails again', () => {
    const offer = failed();
    remotes.getCourseOffer.mockReturnValue(offer);
    const session = start(coursePage());
    expect(session.contextError).toBe(true);

    session.dismissContextError();
    flushSync();
    expect(session.contextError).toBe(false);

    offer.error = { status: 503, body: { message: 'Worker down again' } };
    flushSync();
    expect(session.contextError).toBe(true);
  });

  // `context.offer` is null both unread and when there is no offer, so the
  // pricing picker is told which (Codex-61zsk.14, codex-review).
  it('says whether the offer has answered, an answer of none included', () => {
    const offer = new FakeQuery<unknown>();
    remotes.getCourseOffer.mockReturnValue(offer);
    const session = start(coursePage());
    expect(session.offerRead).toBe('loading');

    offer.current = null;
    offer.loading = false;
    flushSync();
    expect(session.offerRead).toBe('read');

    offer.error = { status: 503, body: { message: 'Worker down' } };
    flushSync();
    expect(session.offerRead).toBe('failed');
  });

  it('has no offer to wait for on a page with no course', () => {
    expect(start(record()).offerRead).toBe('read');
  });
});

/**
 * Preview opens its tab INSIDE the click. Opened after the save's round trip,
 * the click's activation can have lapsed and the browser blocks the popup —
 * so the click appeared to do nothing.
 */
describe('preview', () => {
  function fakeTab() {
    return {
      opener: {} as unknown,
      location: { href: '' },
      close: vi.fn(),
    };
  }

  function openReturns(tab: ReturnType<typeof fakeTab> | null) {
    return vi
      .spyOn(window, 'open')
      .mockReturnValue(tab as unknown as Window | null);
  }

  it('opens the tab before the save, and sends it to the page once the save lands', async () => {
    const first = deferred();
    remotes.saveJourneyPage.mockImplementationOnce(() => first.promise);
    const tab = fakeTab();
    const open = openReturns(tab);
    const session = start();
    editHeading('Show me this');

    const previewing = session.preview();
    // Still inside the click: the save has not come back.
    expect(open).toHaveBeenCalledTimes(1);
    expect(tab.location.href).toBe('');
    first.resolve();
    await previewing;

    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(1);
    expect(tab.location.href).toBe('/journeys/bone-deep?preview=1');
    expect(tab.opener).toBeNull();
    expect(tab.close).not.toHaveBeenCalled();
  });

  it('closes the tab and says why when the save fails', async () => {
    remotes.saveJourneyPage.mockRejectedValue({
      body: { message: 'The slug "bone-deep" is already in use' },
    });
    const tab = fakeTab();
    openReturns(tab);
    const session = start();
    editHeading('Will not save');

    await session.preview();

    expect(tab.close).toHaveBeenCalledOnce();
    expect(tab.location.href).toBe('');
    expect(toasts.error).toHaveBeenCalledWith(
      'Couldn’t save your changes',
      'The slug "bone-deep" is already in use'
    );
  });

  it('says so when the browser blocks the tab', async () => {
    openReturns(null);
    const session = start();
    editHeading('Show me this');

    await session.preview();

    expect(toasts.error).toHaveBeenCalledWith(
      'Your browser blocked the preview tab. Allow pop-ups for this site, then try Preview again.'
    );
    // Nothing to save FOR: the tab it would have filled does not exist.
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
  });

  it('a live page opens straight away, and says the preview shows what is live', async () => {
    const tab = fakeTab();
    openReturns(tab);
    const session = start(record({ status: 'published' }));
    editHeading('Not published yet');

    await session.preview();

    expect(tab.location.href).toBe('/journeys/bone-deep?preview=1');
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
    expect(toasts.info).toHaveBeenCalledWith(
      'The preview shows the live page. Publish your changes to see them there.'
    );
  });
});

describe('guards', () => {
  it('blocks an unload while anything is unsaved', () => {
    start();
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    editHeading('Unsaved');
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it('saves a dirty draft before an in-app navigation, then continues it', async () => {
    start();
    editHeading('Save me first');
    const cancel = vi.fn();
    const to = new URL('http://studio-alpha.lvh.me:3000/studio/journeys');
    nav.guards[0]({ willUnload: false, to: { url: to }, cancel });
    expect(cancel).toHaveBeenCalled();
    await drain();
    expect(remotes.saveJourneyPage).toHaveBeenCalledTimes(1);
    expect(nav.goto).toHaveBeenCalledWith(to);
  });

  it('asks before leaving a live page with unpublished changes', () => {
    start(record({ status: 'published' }));
    editHeading('Not published yet');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const cancel = vi.fn();
    nav.guards[0]({
      willUnload: false,
      to: { url: new URL('http://studio-alpha.lvh.me:3000/studio') },
      cancel,
    });
    expect(confirm).toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
    expect(remotes.saveJourneyPage).not.toHaveBeenCalled();
  });

  it('keeps the canvas’s own links from navigating the editor away', () => {
    start();
    const cancel = vi.fn();
    nav.guards[0]({
      willUnload: false,
      to: {
        url: new URL(
          'http://studio-alpha.lvh.me:3000/journeys/bone-deep/checkout'
        ),
      },
      cancel,
    });
    expect(cancel).toHaveBeenCalled();
  });
});

describe('sections', () => {
  it('inserts at the top as one undoable step, with course-aware starter copy', () => {
    const session = start();
    const id = session.insertSection('cta', null);
    flushSync();
    expect(pageBuilder.pending?.sections[0].id).toBe(id);
    expect(pageBuilder.selectedSectionId).toBe(id);
    pageBuilder.undo();
    expect(pageBuilder.pending?.sections.map((s) => s.id)).toEqual([
      'sec-hero',
    ]);
  });

  it.each(
    RECIPE_IDS
  )('fills an empty page from the %s starting page as ONE undoable step', (recipe) => {
    const session = start(record({ sections: [] }));
    session.startFromTemplate(recipe);
    flushSync();
    const sections = pageBuilder.pending?.sections ?? [];
    expect(sections.map((s) => s.type)).toEqual(
      RECIPES[recipe].sections.map((s) => s.type)
    );
    // Only the layouts the recipe pins; the Style decides the rest.
    expect(sections.map((s) => s.variant)).toEqual(
      RECIPES[recipe].sections.map((s) => s.layout)
    );
    expect(sections[0].props.heading).toBe('Bone Deep');
    expect(pageBuilder.selectedSectionId).toBe(sections[0].id);

    pageBuilder.undo();
    expect(pageBuilder.pending?.sections).toEqual([]);
    expect(pageBuilder.canUndo).toBe(false);
  });
});
