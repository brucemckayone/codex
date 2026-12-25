/**
 * Page-builder store (Svelte 5 runes) — Codex-2pryk.3.3 · WP-5.
 *
 * The `saved` / `pending` runes spine for the journey/page builder, cloned from
 * `$lib/brand-editor/brand-editor-store.svelte.ts`. The studio builder mutates
 * `pending` (add / reorder / toggle a {@link PageSection}, edit its props, edit
 * page meta + brand overrides). The builder canvas renders `pending` directly,
 * so edits are live on the editing surface; the PUBLIC page always renders the
 * saved row — a draft preview is a server-side read (`draftPreview`), never
 * this store, and Save is what carries `pending` there.
 *
 * PUBLIC-SAFE PLACEMENT: this lives under `$lib/page-builder` (a CE-4
 * public-lib scan root, `apps/web/scripts/check-brand-editor-boundary.mjs`),
 * the inert half of the boundary the builder UI must never invert. It
 * therefore uses only runes + sessionStorage and imports NO
 * `$lib/components/*` — mirroring why the brand store lives in
 * `$lib/brand-editor`, not `$lib/components/brand-editor`.
 *
 * Uses $state/$derived/$effect — NOT svelte/store. Module-level $effect needs an
 * explicit `$effect.root()`, wired lazily on first `open`.
 */

import type {
  PageBuilderState,
  PageOffer,
  PageSection,
  PageSeo,
  SectionDesign,
  SectionProps,
} from '@codex/shared-types';
import { isPortalPageId, type PortalPageId } from '@codex/validation/pure';
import { browser } from '$app/environment';
import { canonicalJson, hash } from '$lib/utils/fingerprint';
import { toPersistedOffer } from './builder-save';
import { DEFINITIONS } from './kit/model/catalog';
import {
  isColourSchemeId,
  isLayoutOf,
  isPageDialStep,
  isPortalWorldId,
  isSectionSpacingId,
  isSectionTypeId,
  type PageDialId,
  type PageDialStep,
  type PageStyleId,
  type PortalWorldId,
  type SectionTypeId,
  TYPE_FACET_BASES,
  type TypeFacet,
} from './kit/model/ids';
import { resolveStyle } from './kit/model/resolve';
import type { SectionStyle } from './kit/model/types';

// ── Constants ─────────────────────────────────────────────────────────────

const STORAGE_KEY = 'codex:page-builder';

// ── Crash recovery ──────────────────────────────────────────────────────────
// The tab keeps its unsaved draft in sessionStorage, so a reload or a crash
// does not lose it. A draft is only safe to restore over the page it was
// edited FROM: once another tab has saved the page, the draft is stale, and
// restoring it would autosave the old page over the newer one. So the row
// carries a fingerprint of the saved page it was written against, and `open`
// restores it only when that still matches what the server holds.

/** What {@link open} did with the tab's crash-recovery row. */
export type RecoveryOutcome = 'none' | 'restored' | 'discarded';

interface RecoveryRow {
  pageId?: string;
  /** {@link fingerprint} of the saved page the draft was edited from. */
  baseline?: string;
  pending?: PageBuilderState;
  selectedSectionId?: string | null;
}

/**
 * A saved page's fingerprint, taken the way the SERVER will hand the page
 * back, so a page this tab saved matches its own next load.
 *
 * The save is lossy in three known ways, each normalised here: the save body
 * trims the title, the slug and the SEO text; the offer is stored as a TOTAL
 * bag, so "no bag" and "every way in off" are the same offer; and jsonb does
 * not keep key order.
 */
function fingerprint(page: PageBuilderState): string {
  const seo = page.seo && {
    ...page.seo,
    title: page.seo.title?.trim(),
    description: page.seo.description?.trim(),
  };
  return hash(
    canonicalJson({
      ...page,
      title: page.title.trim(),
      slug: page.slug.trim(),
      seo,
      offer: toPersistedOffer(page.offer ?? {}),
    })
  );
}

// ── ID factory (injectable for tests) ───────────────────────────────────────
// Defaults to crypto.randomUUID (present in the SvelteKit + Node runtimes).
let makeId: () => string = () => crypto.randomUUID();

/** Override the section-id factory (tests inject a deterministic sequence). */
function setIdFactory(fn: () => string): void {
  makeId = fn;
}

// ── Internal State ────────────────────────────────────────────────────────

const state = $state<{
  /** The persisted draft last loaded/saved — the diff baseline for `isDirty`. */
  saved: PageBuilderState | null;
  /** The editable draft the rail mutates and the preview bridge streams. */
  pending: PageBuilderState | null;
  /** Persisted page row id — the crash-recovery scope. null in a preview frame. */
  pageId: string | null;
  /** Which section the rail's config editor is focused on. */
  selectedSectionId: string | null;
  /** Whether a builder/preview session is active (mirrors brandEditor.isOpen). */
  isOpen: boolean;
}>({
  saved: null,
  pending: null,
  pageId: null,
  selectedSectionId: null,
  isOpen: false,
});

// ── Derived State ─────────────────────────────────────────────────────────

const isDirty = $derived.by(() => {
  if (!state.saved || !state.pending) return false;
  return JSON.stringify(state.saved) !== JSON.stringify(state.pending);
});

/** Moves only when `saved` does — never once per keystroke. */
const savedFingerprint = $derived(
  state.saved ? fingerprint(state.saved) : null
);

const sections = $derived<PageSection[]>(state.pending?.sections ?? []);

const selectedSection = $derived.by<PageSection | null>(
  () => sections.find((s) => s.id === state.selectedSectionId) ?? null
);

// ── Effects ───────────────────────────────────────────────────────────────
// Wrapped in $effect.root() because module-level $effect needs an explicit
// root — it runs at import time, outside any component lifecycle.

let effectsInitialized = false;

function initEffects(): void {
  if (effectsInitialized) return;
  effectsInitialized = true;

  $effect.root(() => {
    // sessionStorage crash-recovery. Guarded on `pageId`: a session that has
    // not opened a page must never write a recovery row.
    $effect(() => {
      if (!browser || !state.pageId || !state.pending) return;
      // Only UNSAVED work gets a row. A clean one could only ever restore the
      // saved page — or, once another tab has saved over it, a stale copy.
      if (!isDirty || !savedFingerprint) {
        clearStorage();
        return;
      }
      const row: RecoveryRow = {
        pageId: state.pageId,
        baseline: savedFingerprint,
        pending: state.pending,
        selectedSectionId: state.selectedSectionId,
      };
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(row));
      } catch {
        // sessionStorage full/unavailable — crash recovery is best-effort.
      }
    });
  });
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Structural deep-clone that survives `$state` proxies (via snapshot). */
function clone<T>(value: T): T {
  return structuredClone($state.snapshot(value)) as T;
}

/** Index of a section by id in the pending draft, or -1. */
function indexOf(id: string): number {
  return state.pending?.sections.findIndex((s) => s.id === id) ?? -1;
}

/**
 * Whole-bag equality over two style/axis bags — same keys, same values,
 * ABSENCE INCLUDED. Used by {@link setSectionStyle} to detect a no-op patch;
 * per-axis comparison cannot serve this, because absence is overloaded (a
 * missing key means "inherited", never "cleared").
 */
function sameBag(
  a: Readonly<SectionDesign> | undefined,
  b: Readonly<SectionDesign> | undefined
): boolean {
  const x = (a ?? {}) as Record<string, string>;
  const y = (b ?? {}) as Record<string, string>;
  const kx = Object.keys(x);
  const ky = Object.keys(y);
  return kx.length === ky.length && kx.every((k) => x[k] === y[k]);
}

// ── Undo / redo (whole-draft history) ────────────────────────────────────────
// snapshot() captures `pending` BEFORE a discrete action; snapshotEdit() coalesces
// a burst of typing into ONE step (mirrors the prototype's snap()/snapEdit()).
//
// SCOPE: EVERY mutator takes a step. It used to be "scoped to the section model —
// the same scope the prototype's history covers", and that scope was a data-loss
// bug rather than a limitation, because undo replaces the WHOLE `pending` object
// (see {@link undo}) while only SOME mutators recorded one. So the page title, the
// status select, the brand overrides, the SEO bag and the one-off price were not
// undoable AND were silently reverted to stale values by an undo aimed at a
// section: the snapshot a section edit took carried the OLD title and price, and
// restoring it took back edits the author had made since, with nothing on screen
// to say so. A history that is narrower than what it restores can only destroy.
//
// If a future mutator is added, it takes a snapshot too — `snapshotEdit()` when
// its call site is keystroke-driven (`oninput`), `snapshot()` for a discrete
// action. When in doubt use `snapshotEdit()`: over-coalescing costs granularity,
// under-recording costs the author their work.
//
// The one field outside the history is `status`: it is the server's publish
// state, not an edit, and undo/redo never move it (see {@link undo}).

const history = $state<{ undo: PageBuilderState[]; redo: PageBuilderState[] }>({
  undo: [],
  redo: [],
});
const MAX_HISTORY = 80;
let burstTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * WHICH field the open typing burst belongs to.
 *
 * A burst used to be global: any `snapshotEdit()` within 600ms of any other
 * folded into the same step. That was harmless while only section props used it,
 * and destructive the moment page-level edits did — typing a title and then
 * setting a price two seconds later became ONE step, so a single undo aimed at
 * the price also took back the rename. Which is the very failure this history is
 * being widened to prevent, reintroduced through the coalescing window instead of
 * through a missing snapshot.
 *
 * So a burst coalesces only while consecutive edits target the SAME field. A
 * different field, or any discrete action, seals it.
 */
let burstKey: string | null = null;

/** Close any open typing burst, so the next edit starts its own step. */
function sealBurst(): void {
  if (burstTimer) clearTimeout(burstTimer);
  burstTimer = null;
  burstKey = null;
}

function clearHistory(): void {
  history.undo = [];
  history.redo = [];
  sealBurst();
}

/** Capture the pre-mutation `pending` as one undo step (a discrete action). */
function snapshot(): void {
  if (!state.pending) return;
  // A discrete action ends whatever was being typed: without this, an edit
  // arriving within 600ms AFTER it would find the burst still open and fold
  // itself into the discrete step.
  sealBurst();
  history.undo.push(clone(state.pending));
  if (history.undo.length > MAX_HISTORY) history.undo.shift();
  history.redo = [];
}

/**
 * Capture once per typing burst — coalesces consecutive keystrokes ON ONE FIELD
 * into a single step. `key` identifies that field; edits under different keys are
 * separate steps however close together they arrive.
 */
function snapshotEdit(key: string): void {
  if (burstTimer && burstKey === key) {
    clearTimeout(burstTimer);
  } else {
    // `snapshot()` seals the previous burst for us.
    snapshot();
  }
  burstKey = key;
  burstTimer = setTimeout(() => {
    burstTimer = null;
    burstKey = null;
  }, 600);
}

/** Re-focus a valid section after a history swap replaced the section list. */
function ensureSelection(): void {
  if (!state.pending) return;
  if (!state.pending.sections.some((s) => s.id === state.selectedSectionId)) {
    state.selectedSectionId = firstSectionId(state.pending);
  }
}

/**
 * Step back one discrete edit (Cmd/Ctrl+Z).
 *
 * THE STATUS IS NOT PART OF THE HISTORY, and a restored snapshot keeps the
 * CURRENT one. `status` is what the server holds — live or draft — and only
 * Publish and Unpublish change it (never as an undo step). A snapshot's status
 * is whatever it was when some other edit was made, so restoring it would
 * unpublish a live page through Cmd+Z, or show "Live" over a draft.
 */
function undo(): void {
  if (!state.pending || history.undo.length === 0) return;
  // Seal any in-flight typing burst so it is its own step before walking back.
  sealBurst();
  history.redo.push(clone(state.pending));
  const prev = history.undo.pop();
  if (prev) {
    prev.status = state.pending.status;
    state.pending = prev;
  }
  ensureSelection();
}

/**
 * Re-apply the last undone edit (Cmd/Ctrl+Shift+Z / Ctrl+Y). Keeps the current
 * status, for the reason {@link undo} gives.
 */
function redo(): void {
  if (!state.pending || history.redo.length === 0) return;
  history.undo.push(clone(state.pending));
  const next = history.redo.pop();
  if (next) {
    next.status = state.pending.status;
    state.pending = next;
  }
  ensureSelection();
}

// ── Actions ───────────────────────────────────────────────────────────────

/**
 * Begin a builder session for a persisted page. Seeds `saved`/`pending` from the
 * loaded draft and focuses the first section — then restores the tab's unsaved
 * draft of this page, if it has one that is still safe to restore (see
 * {@link recover}). Returns what happened to that draft, for the caller to say.
 */
function open(pageId: string, saved: PageBuilderState): RecoveryOutcome {
  initEffects();
  clearHistory();
  state.pageId = pageId;
  state.saved = clone(saved);
  state.pending = clone(saved);
  state.selectedSectionId = firstSectionId(state.pending);
  state.isOpen = true;
  try {
    return recover(pageId, saved);
  } catch {
    // Corrupt persisted state — the saved page stands.
    return 'none';
  }
}

/**
 * Restore the tab's unsaved draft of `pageId`, but only over the page it was
 * edited from. A row written against a different saved page is DISCARDED: the
 * server's copy has moved on (another tab saved it), and restoring the draft
 * would autosave the older page over the newer one.
 *
 * The draft never brings its STATUS. That is the server's, and a stale one
 * would publish or unpublish the page on the draft's first save.
 */
function recover(pageId: string, saved: PageBuilderState): RecoveryOutcome {
  if (!browser) return 'none';
  const raw = sessionStorage.getItem(STORAGE_KEY);
  const row = raw ? (JSON.parse(raw) as RecoveryRow) : null;
  if (row?.pageId !== pageId || !row.pending) return 'none';
  const baseline = fingerprint(saved);
  const draft: PageBuilderState = { ...row.pending, status: saved.status };
  // Nothing in it that the saved page does not already say.
  if (fingerprint(draft) === baseline) return 'none';
  if (row.baseline !== baseline) {
    clearStorage();
    return 'discarded';
  }
  const selected = row.selectedSectionId ?? firstSectionId(draft);
  state.pending = draft;
  state.selectedSectionId = selected;
  return 'restored';
}

function firstSectionId(page: PageBuilderState): string | null {
  return page.sections[0]?.id ?? null;
}

/** End the session and clear crash-recovery state. */
function close(): void {
  clearStorage();
  clearHistory();
  state.saved = null;
  state.pending = null;
  state.pageId = null;
  state.selectedSectionId = null;
  state.isOpen = false;
}

/** Focus a section in the rail's config editor (null clears the selection). */
function selectSection(id: string | null): void {
  state.selectedSectionId = id;
}

/**
 * Set a top-level page-meta field (title / slug / status / subjectId / …).
 *
 * UNDOABLE, and `snapshotEdit` rather than `snapshot` because the two call sites
 * that matter are keystroke-driven — the top bar's title input and the SEO
 * panel's slug input both fire on `oninput`, so a per-keystroke step would fill
 * the 80-step history with one sentence and evict every real edit behind it.
 *
 * `record: false` writes without an undo step, mirroring {@link updateOffer}.
 * A STATUS write must pass it: the status is outside the history (see
 * {@link undo}), so a step recorded for it would restore nothing.
 *
 * A no-op write is dropped before the snapshot: a step that changes nothing is
 * a step the author has to press undo twice to get past.
 */
function updateMeta<K extends keyof PageBuilderState>(
  field: K,
  value: PageBuilderState[K],
  options: { record?: boolean } = {}
): void {
  if (!state.pending) return;
  if (state.pending[field] === value) return;
  if (options.record !== false) snapshotEdit(`meta:${String(field)}`);
  state.pending[field] = value;
}

/** Replace one section's props wholesale (merge is the caller's choice). */
function setSectionProps(id: string, props: SectionProps): void {
  const i = indexOf(id);
  if (i < 0 || !state.pending) return;
  snapshotEdit(`props:${id}`);
  state.pending.sections[i].props = props;
}

/**
 * Set a single key within a section's props bag (the config editor's per-field write).
 *
 * `undefined` DELETES THE KEY rather than storing it, mirroring
 * {@link updateBrandOverrides} — which already documents the reason: a key holding
 * `undefined` SURVIVES `structuredClone` while it does NOT survive
 * `JSON.stringify`. Spreading it in leaves three consumers disagreeing about the
 * same draft:
 *   · `getSavePayload()` ships the phantom key,
 *   · the `isDirty` diff and the crash-recovery snapshot (a `structuredClone`) keep it,
 *   · and the jsonb column silently drops it on the way in.
 * So a creator who clears a field could save a draft whose stored shape differs
 * from the one the builder believes it holds, and absence is the only
 * round-trip-stable way to say "this field has no value" — which is what the
 * store's own contract says.
 *
 * Reached today only by the number field's cleared-box path
 * (`feel.previewDuration`), so the live impact is bounded; this closes the shape
 * rather than waiting for a second caller to widen it.
 */
function setSectionProp(id: string, key: string, value: unknown): void {
  const i = indexOf(id);
  if (i < 0 || !state.pending) return;
  snapshotEdit(`prop:${id}:${key}`);
  const next: SectionProps = { ...state.pending.sections[i].props };
  if (value === undefined) delete next[key];
  else next[key] = value;
  state.pending.sections[i].props = next;
}

/** Flip a section on/off (§4.1 toggleable). */
function toggleSection(id: string): void {
  const i = indexOf(id);
  if (i < 0 || !state.pending) return;
  snapshot();
  state.pending.sections[i].enabled = !state.pending.sections[i].enabled;
}

/**
 * Duplicate a section in place (inserted directly after the source, focused).
 * The copy gets a fresh id and a " copy"-suffixed display name. Returns the new
 * id, or '' when the source is absent.
 */
function duplicateSection(id: string): string {
  const i = indexOf(id);
  if (i < 0 || !state.pending) return '';
  snapshot();
  const src = state.pending.sections[i];
  const baseName =
    src.name ??
    (isSectionTypeId(src.type) ? DEFINITIONS[src.type].label : undefined) ??
    src.type;
  const copy: PageSection = {
    ...clone(src),
    id: makeId(),
    name: `${baseName} copy`,
  };
  state.pending.sections.splice(i + 1, 0, copy);
  state.selectedSectionId = copy.id;
  return copy.id;
}

// ── Page-kit v2 actions (docs/design/landing-builder/01-contract.md §3/§7,
//    WP-7a) ────────────────────────────────────────────────────────────────
// The NEW editor (WP7/WP8) calls `upgradePage()` before handing a page to
// `open()`, so by the time these run `pending` already holds v2 vocabulary:
// `design.style` (not the legacy nine axes), and each section's `variant` is
// a LAYOUT id while its `design` is a `SectionStyle` (`{ scheme?, spacing? }`,
// not the legacy axis bag). `SectionDesign` (`@codex/shared-types`) carries
// both roles on one interface (see its own doc comment), which is what lets
// `pending.design`/`section.design` hold either shape without a cast.
//
// These four REPLACE the legacy `setPageDesign` / `setSectionVariant` /
// `setSectionDesignAxis` / `addSection` quartet (and the `applyLookSignature`
// helper), removed in WP9c along with the `./section-catalog` and
// `./section-design-defaults` imports they were the store's last callers of.
// None of the four below calls `createSection`, `resolveDesign` or
// `sectionDesignForType`: those three encoded the LEGACY nine-axis rhythm and
// have no v2 concept at all (`kit/model/resolve.ts`, WP2, owns v2 resolution).

/**
 * Set the page's v2 Style (`kit/model/ids.ts` `PageStyleId`) — the Style tab's
 * write (contract §7). `design` is the same bag the legacy nine axes live on
 * (see the section header above), so this MERGES rather than replaces: a page
 * that still carries other `design` keys keeps them.
 */
function setPageStyle(style: PageStyleId): void {
  if (!state.pending) return;
  if (state.pending.design?.style === style) return;
  snapshot();
  const design: SectionDesign = { ...state.pending.design, style };
  // A Type the new Style may not take comes off in the same step, so one
  // undo brings back both (Codex-61zsk.59); `upgradePage` would drop it on
  // read anyway, and the dirty check would then see a change nobody made.
  const type = design.facets?.type;
  if (type && !TYPE_FACET_BASES[style].includes(type))
    withoutFacet(design, 'type');
  state.pending.design = design;
}

/**
 * One page dial (03 X61, X62; Codex-61zsk.59). `undefined` is the Style's
 * own, so the reset deletes the key, and an emptied bag is deleted rather
 * than kept as `{}`: the dirty check compares JSON with a load, which never
 * holds an empty bag (`upgradePage`), so `{}` would read as an unsaved edit.
 */
function setPageDial<D extends PageDialId>(
  dial: D,
  step: PageDialStep<D> | undefined
): void {
  if (!state.pending) return;
  if (step !== undefined && !isPageDialStep(dial, step)) return;
  const current = state.pending.design?.dials ?? {};
  if (current[dial] === step) return;
  snapshot();
  const dials: Record<string, string> = { ...current };
  if (step === undefined) delete dials[dial];
  else dials[dial] = step;
  const design: SectionDesign = { ...state.pending.design };
  if (Object.keys(dials).length > 0)
    design.dials = dials as SectionDesign['dials'];
  else delete design.dials;
  state.pending.design = design;
}

/**
 * The page's Type facet (03 X73, X74; Codex-61zsk.59): another Style's
 * headlines, only from the page Style's proven menu. `undefined` is the
 * Style's own and deletes the key, the empty bag with it.
 */
function setTypeFacet(type: TypeFacet | undefined): void {
  if (!state.pending) return;
  const style = resolveStyle(state.pending.design);
  if (type !== undefined && !TYPE_FACET_BASES[style].includes(type)) return;
  if (state.pending.design?.facets?.type === type) return;
  snapshot();
  const design: SectionDesign = { ...state.pending.design };
  if (type === undefined) withoutFacet(design, 'type');
  else design.facets = { ...design.facets, type };
  state.pending.design = design;
}

/** "Use the Style's own for all of these": every dial and facet off, as one step. */
function resetPageLook(): void {
  const design = state.pending?.design;
  if (
    !state.pending ||
    !design ||
    (design.dials === undefined && design.facets === undefined)
  )
    return;
  snapshot();
  const next: SectionDesign = { ...design };
  delete next.dials;
  delete next.facets;
  state.pending.design = next;
}

/**
 * A portal page's world (Codex-4mxee.10.1): the studio's world picker writes
 * it here, and the builder's page save sends it in `design`. `undefined` is
 * the default (Mist) and deletes the key, so a page put back to Mist has
 * nothing to save. Not part of the look `resetPageLook` puts back: the world
 * is the portal's, not its Style's.
 */
function setPageWorld(world: PortalWorldId | undefined): void {
  if (!state.pending) return;
  if (world !== undefined && !isPortalWorldId(world)) return;
  if (state.pending.design?.world === world) return;
  snapshot();
  const design: SectionDesign = { ...state.pending.design };
  if (world === undefined) delete design.world;
  else design.world = world;
  state.pending.design = design;
}

/**
 * Which drawn sales page the portal is shown on: the studio's picker writes it
 * here, beside the world, and the page save sends it in `design`. Not part of
 * the look `resetPageLook` puts back, which is today's page's.
 */
function setSalesPage(page: PortalPageId): void {
  if (!state.pending || !isPortalPageId(page)) return;
  if (state.pending.design?.page === page) return;
  snapshot();
  state.pending.design = { ...state.pending.design, page };
}

/**
 * Whether the portal's cover carries its own lettering (Codex-4mxee.10.2):
 * the Style tab's switch writes it here, beside the world, and the page save
 * sends it in `design`. Off deletes the key (absent is not lettered), so a
 * page put back has nothing to save. Not part of the look `resetPageLook`
 * puts back: it says what the cover is, not how the Style draws it.
 */
function setPageLettered(on: boolean): void {
  if (!state.pending) return;
  if ((state.pending.design?.lettered === true) === on) return;
  snapshot();
  const design: SectionDesign = { ...state.pending.design };
  if (on) design.lettered = true;
  else delete design.lettered;
  state.pending.design = design;
}

/** Remove one facet from `design`, and the bag once it is empty. */
function withoutFacet(design: SectionDesign, facet: 'type'): void {
  if (!design.facets) return;
  const facets = { ...design.facets };
  delete facets[facet];
  if (Object.keys(facets).length > 0) design.facets = facets;
  else delete design.facets;
}

/**
 * Set one section's v2 layout (`variant` holds the layout id; contract §3).
 * `isLayoutOf` is the single source of truth for which layouts exist per type
 * (`kit/model/ids.ts`, mirrored by the server's write-time validator) — a
 * layout invalid for this section's type is IGNORED rather than stored,
 * matching the "never emit an attribute that matches no CSS rule" discipline
 * `SectionDesign`'s own doc comment states for an unknown axis value.
 * `section.type` is checked against `SectionTypeId` first because
 * {@link PageSection.type} is a widenable `string` — a legacy row's raw type
 * is never a valid layout target.
 */
function setSectionLayout(id: string, layout: string): void {
  const i = indexOf(id);
  if (i < 0 || !state.pending) return;
  const section = state.pending.sections[i];
  if (!isSectionTypeId(section.type) || !isLayoutOf(section.type, layout)) {
    return;
  }
  if (section.variant === layout) return;
  snapshot();
  section.variant = layout;
}

/**
 * Merge a partial v2 `SectionStyle` (`{ scheme?, spacing? }`) into one
 * section's `design` — the inspector's Colour/Spacing controls (contract §3,
 * §7). Mirrors the removed `setSectionDesignAxis`'s absence-means-inherited
 * contract exactly: a key patched to `undefined` is REMOVED (so "back to the
 * Style default" is expressible — `kit/model/resolve.ts` resolves an absent
 * key from the page's Style), and the whole bag is dropped once empty, since
 * absence is the only round-trip-stable representation through the save.
 *
 * Each key is validated against its `kit/model/ids.ts` guard before being
 * written. A `<select>`'s `.value` is always a plain `string`, so an invalid
 * value can reach here even though the parameter's TYPE says otherwise; an
 * invalid value is IGNORED — the existing value, if any, is left standing —
 * matching {@link setSectionLayout}'s own "ignore, don't store" rule. If
 * nothing in the patch was both valid and different, this takes no undo step
 * and does not dirty the draft (the same no-op discipline
 * {@link updateBrandOverrides}/{@link updateSeo}/{@link updateOffer} already
 * apply to their own merges, needed here for the same reason: a `<select>`
 * can re-fire its current value on mount).
 */
function setSectionStyle(id: string, patch: Partial<SectionStyle>): void {
  const i = indexOf(id);
  if (i < 0 || !state.pending) return;
  const section = state.pending.sections[i];
  const current = section.design;
  const next: SectionDesign = { ...(current ?? {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      delete next[key as 'scheme' | 'spacing'];
    } else if (key === 'scheme' && isColourSchemeId(value)) {
      next.scheme = value;
    } else if (key === 'spacing' && isSectionSpacingId(value)) {
      next.spacing = value;
    }
  }
  if (sameBag(current, next)) return;
  snapshot();
  if (Object.keys(next).length === 0) delete section.design;
  else section.design = next;
}

/**
 * Insert a v2 section (contract §3): `{ id, type, enabled: true, props }` —
 * deliberately NO `variant` and NO `design`. Both resolve from the page's
 * Style the moment the renderer draws it (`kit/model/resolve.ts`), so a fresh
 * v2 section carries no opinion until the creator picks one.
 *
 * This is why the removed `addSection`'s catalogue seeding (`createSection` +
 * `applyLookSignature`) was the wrong shape for v2 rather than merely an
 * unneeded one: that path existed to stamp a legacy RHYTHM bag onto a new
 * section, and a v2 section has no rhythm bag to stamp — `design` staying
 * absent is the correct starting state, not a gap to backfill.
 *
 * `props` is shallow-copied so a caller handing in a shared literal (a
 * `definition.sample`/`starter()` return reused across the section gallery)
 * can never be mutated through this section later — the same defensive
 * posture {@link duplicateSection} takes with `clone(src)`.
 *
 * Inserts after `afterId` when given and found, else appends — matching
 * the removed `addSection`'s own insertion rule. Focuses the new section and
 * returns its id ('' when there is no open session).
 */
function addKitSection(
  type: SectionTypeId,
  props: Record<string, unknown>,
  afterId?: string
): string {
  if (!state.pending) return '';
  snapshot();
  const section: PageSection = {
    id: makeId(),
    type,
    enabled: true,
    props: { ...props },
  };
  const from = afterId ? indexOf(afterId) : -1;
  const at = from >= 0 ? from + 1 : state.pending.sections.length;
  state.pending.sections.splice(at, 0, section);
  state.selectedSectionId = section.id;
  return section.id;
}

/** Move a section to an absolute index (the drag-reorder drop target). */
function moveSectionTo(id: string, toIndex: number): void {
  const from = indexOf(id);
  if (from < 0 || !state.pending) return;
  const list = state.pending.sections;
  const to = Math.max(0, Math.min(toIndex, list.length - 1));
  if (from === to) return;
  snapshot();
  const [moved] = list.splice(from, 1);
  list.splice(to, 0, moved);
}

/** Remove a section; re-focus a neighbour so the editor never points at nothing. */
function removeSection(id: string): void {
  const i = indexOf(id);
  if (i < 0 || !state.pending) return;
  snapshot();
  state.pending.sections.splice(i, 1);
  if (state.selectedSectionId === id) {
    const next = state.pending.sections[i] ?? state.pending.sections[i - 1];
    state.selectedSectionId = next?.id ?? null;
  }
}

/** Reorder a section one slot up (-1) or down (+1); a no-op at the ends. */
function moveSection(id: string, direction: -1 | 1): void {
  const i = indexOf(id);
  if (i < 0 || !state.pending) return;
  const target = i + direction;
  if (target < 0 || target >= state.pending.sections.length) return;
  snapshot();
  const list = state.pending.sections;
  [list[i], list[target]] = [list[target], list[i]];
}

/**
 * True when every key in `patch` already holds that value — a write that would
 * change nothing.
 *
 * Dropped before the snapshot because these three mergers are all driven by
 * `oninput` on controls that echo: `<input type="color">` fires continuously
 * while the picker is dragged (including on the value it already has), and the
 * Melt-based pickers re-emit their value on mount. Recording those would both
 * flood the history and, worse, mark a pristine draft dirty — the sell-media
 * store guards its own setter for exactly this reason.
 */
function patchIsNoop(current: unknown, patch: object): boolean {
  // `unknown` in, cast once: the three bags are INTERFACES, and TS gives an
  // interface no implicit index signature, so a `Record<string, unknown>`
  // parameter would not accept them without a cast at every call site.
  const base = (current ?? {}) as Record<string, unknown>;
  return Object.entries(patch).every(([key, value]) => base[key] === value);
}

/**
 * Merge a partial brand-override patch into `pending.brandOverrides`.
 *
 * CLEARING A KEY DELETES IT, and drops the whole bag to `null` once nothing is
 * left — the same "absence means inherited" representation
 * {@link setSectionDesignAxis} documents, and for the same reason: it is the only
 * round-trip-stable shape.
 *
 * The merge used to write `{ primaryColor: undefined }` for a clear, and that key
 * SURVIVES `structuredClone` (so `getSavePayload()` shipped a phantom key the
 * `.strict()` save body has no business receiving) while it does NOT survive
 * `JSON.stringify` (so the `isDirty` diff and the sessionStorage crash-recovery
 * snapshot each saw a different draft from the one the save sent). Concretely: an
 * override turned on and back off left `brandOverrides` as an object where the
 * baseline held `null`, so the draft read as DIRTY with nothing to persist —
 * `Save` lit up and a navigation prompted over an empty change. Deleting the key
 * makes the three views of the draft agree again.
 */
function updateBrandOverrides(
  patch: NonNullable<PageBuilderState['brandOverrides']>
): void {
  if (!state.pending) return;
  if (patchIsNoop(state.pending.brandOverrides, patch)) return;
  snapshotEdit(`brand:${Object.keys(patch).join(',')}`);
  const next: Record<string, unknown> = {
    ...(state.pending.brandOverrides ?? {}),
  };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  state.pending.brandOverrides =
    Object.keys(next).length === 0
      ? null
      : (next as NonNullable<PageBuilderState['brandOverrides']>);
}

/**
 * Merge a partial SEO patch into `pending.seo` (the SEO panel's write).
 *
 * PERSISTED as of Codex-2j8nq: migration 0090 added `landing_pages.seo` jsonb,
 * `pageSeoSchema` declares the key on the `.strict()` save body, and
 * `saveJourneyPage` writes it. Before that this had no consumer and
 * `PageSeoPanel` disabled its two fields rather than accept keystrokes the save
 * would discard under a "Page saved" toast.
 *
 * A MERGE, not a replace, so the panel can write `title` and `description`
 * independently. Clearing a field is the EMPTY STRING (which persists), never
 * deleting the key — the public head falls back with `||`, so an empty override
 * resumes deriving from the page title / course lede, while an ABSENT `seo` is
 * what the service reads as "leave the stored bag alone".
 *
 * UNDOABLE via `snapshotEdit` — both panel fields write on `oninput`.
 */
function updateSeo(patch: Partial<PageSeo>): void {
  if (!state.pending) return;
  if (patchIsNoop(state.pending.seo, patch)) return;
  snapshotEdit(`seo:${Object.keys(patch).join(',')}`);
  state.pending.seo = { ...(state.pending.seo ?? {}), ...patch };
}

/**
 * Merge a partial offer patch into `pending.offer` (Pricing builder mode).
 *
 * UNDOABLE via `snapshotEdit`: the one-off PRICE field writes on `oninput`
 * (`PagePricingPanel`'s `setPounds`), so a per-keystroke step would spend the
 * whole history on one number. The one-off TOGGLE beside it is discrete and gets
 * its own step unless it lands inside 600ms of typing a price — which is the
 * cheaper error of the two, since coalescing loses granularity while
 * under-recording loses the price itself.
 *
 * `syncOffer` calls this with the bag the server just persisted, immediately
 * before `markSaved()` clears the history, so the post-save write costs nothing.
 */
/**
 * `record: false` is for adopting what the SERVER normalised after a save
 * (e.g. offer flags false → null): it is not a creator edit, so it must not
 * become an undo step that visibly does nothing.
 */
function updateOffer(
  patch: Partial<PageOffer>,
  options: { record?: boolean } = {}
): void {
  if (!state.pending) return;
  if (patchIsNoop(state.pending.offer, patch)) return;
  if (options.record !== false) {
    snapshotEdit(`offer:${Object.keys(patch).join(',')}`);
  }
  state.pending.offer = { ...(state.pending.offer ?? {}), ...patch };
}

/** Revert every pending edit to the last saved draft. */
function discard(): void {
  if (!state.saved) return;
  state.pending = clone(state.saved);
  state.selectedSectionId = firstSectionId(state.pending);
  clearStorage();
  clearHistory();
}

/**
 * Revert ONE section to its saved value, leaving other pending edits intact
 * (mirrors `brandEditor.resetField`). No-op when the section is new (absent from
 * `saved`) or already equal to saved.
 */
function resetSection(id: string): void {
  if (!state.pending || !state.saved) return;
  const savedSection = state.saved.sections.find((s) => s.id === id);
  const i = indexOf(id);
  if (!savedSection || i < 0) return;
  snapshot();
  state.pending.sections[i] = clone(savedSection);
}

/** The payload to persist — a plain (non-proxy) deep snapshot of `pending`. */
function getSavePayload(): PageBuilderState | null {
  return state.pending ? clone(state.pending) : null;
}

/**
 * Mark the current pending draft as the new saved baseline (post-persist).
 *
 * `keepHistory` is for AUTOSAVE: a save that fires ~1.5s after every edit must
 * not erase the undo stack, or ⌘Z only ever reaches back to the last pause. An
 * explicit Save (the legacy builder) still clears it, as before.
 *
 * `baseline` is what the server now holds, when that is NOT the current draft
 * — a save overtaken by an edit made while it was in flight. The baseline
 * moves to what landed, and the edit stays unsaved until a save sends it.
 */
function markSaved(
  options: { keepHistory?: boolean; baseline?: PageBuilderState } = {}
): void {
  if (!state.pending) return;
  state.saved = clone(options.baseline ?? state.pending);
  clearStorage();
  if (!options.keepHistory) clearHistory();
}

function clearStorage(): void {
  if (!browser) return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

// ── Exports ───────────────────────────────────────────────────────────────

export const pageBuilder = {
  // Reactive getters
  get isOpen() {
    return state.isOpen;
  },
  get isDirty() {
    return isDirty;
  },
  get pageId() {
    return state.pageId;
  },
  get saved() {
    return state.saved;
  },
  get pending() {
    return state.pending;
  },
  get sections() {
    return sections;
  },
  get selectedSectionId() {
    return state.selectedSectionId;
  },
  get selectedSection() {
    return selectedSection;
  },
  get canUndo() {
    return history.undo.length > 0;
  },
  get canRedo() {
    return history.redo.length > 0;
  },

  // Actions
  open,
  close,
  undo,
  redo,
  selectSection,
  updateMeta,
  setSectionProps,
  setSectionProp,
  toggleSection,
  duplicateSection,
  // Page-kit v2 (WP-7a) — additive; see the section header above.
  setPageStyle,
  setPageDial,
  setTypeFacet,
  resetPageLook,
  setPageWorld,
  setPageLettered,
  setSalesPage,
  setSectionLayout,
  setSectionStyle,
  addKitSection,
  removeSection,
  moveSection,
  moveSectionTo,
  updateBrandOverrides,
  updateSeo,
  updateOffer,
  discard,
  resetSection,
  getSavePayload,
  markSaved,

  // Test seam — deterministic section ids.
  setIdFactory,
};
