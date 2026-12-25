/**
 * Brand Editor Store (Svelte 5 Runes)
 *
 * Module-level reactive state for the floating brand editor panel.
 * Uses $state/$derived/$effect — NOT svelte/store.
 *
 * CSS injection happens automatically via $effect when pending values change.
 * An unsaved brand is kept in sessionStorage for crash recovery (see below).
 */

import { LOOK_KEY, type Look } from '@codex/validation/pure';
import { browser } from '$app/environment';
import { logger } from '$lib/observability';
import { canonicalJson, hash } from '$lib/utils/fingerprint';
import {
  clearBrandVars,
  injectBrandVars,
  loadGoogleFont,
} from './css-injection';
import { migrateSharedFx } from './hero-fx-helpers';
import { getBreadcrumb, isLevelId, LEVELS } from './levels';
import { withLook } from './look-choice';
import type {
  BrandEditorState,
  BrandPreset,
  LevelId,
  PanelState,
  ThemeColorField,
} from './types';

// ── Constants ─────────────────────────────────────────────────────────────

const STORAGE_KEY = 'codex:brand-editor';

// ── Crash recovery ────────────────────────────────────────────────────────
// The tab keeps its unsaved brand in sessionStorage, so a reload or a crash
// does not lose it. A draft is only safe to restore over the brand it was
// edited FROM: once someone has saved the brand since, the draft is stale,
// and one Save would write the older brand over the newer one. So the row
// carries a fingerprint of the saved brand it was written against, and `open`
// restores it only when that still matches what the server holds. This is
// the page editor's rule (page-builder-store) (Codex-0keaj).

/** What {@link open} did with the tab's crash-recovery row. */
type RecoveryOutcome = 'none' | 'restored' | 'discarded';

interface RecoveryRow {
  orgId: string;
  /**
   * {@link fingerprint} of the saved brand the draft was edited from. Absent
   * from a row an older editor wrote, which is then never restored.
   */
  baseline?: string;
  pending: BrandEditorState;
  level?: unknown;
}

/** An upper-cased hex, or null for none, as the server stores a colour. */
function storedColour(value: string | null): string | null {
  return value?.trim().toUpperCase() || null;
}

/**
 * A saved brand's fingerprint, taken the way the SERVER hands the brand back,
 * so a brand this tab saved matches its own next load. Save is lossy in known
 * ways, each normalised here:
 * - colours are trimmed and upper-cased (`hexColorSchema`); empty is null;
 * - fonts are trimmed; empty is null;
 * - a radius that isn't a number reads back as 0.5 (a 0 stays 0), and a
 *   density of 0 as 1 (`|| 1`);
 * - an empty dark token map is not sent, so it reads back as null, and an
 *   empty token map reads back as `{}`;
 * - an unset hero layout reads back as 'default';
 * - no Front settings read back as none, set or not (and print as before
 *   the field existed);
 * - key order is ignored, as a precaution: the stored text keeps it.
 *
 * The logo is left out. Save never sends it (the logo control commits on
 * pick), so the server's is always current, and a draft never brings one.
 */
function fingerprint(brand: BrandEditorState): string {
  return hash(
    canonicalJson({
      ...brand,
      logoUrl: undefined,
      primaryColor: storedColour(brand.primaryColor) ?? '#C24129',
      secondaryColor: storedColour(brand.secondaryColor),
      accentColor: storedColour(brand.accentColor),
      backgroundColor: storedColour(brand.backgroundColor),
      fontBody: brand.fontBody?.trim() || null,
      fontHeading: brand.fontHeading?.trim() || null,
      radius: Number.isFinite(brand.radius) ? brand.radius : 0.5,
      density: Number(brand.density) || 1,
      tokenOverrides: brand.tokenOverrides ?? {},
      darkTokenOverrides:
        brand.darkTokenOverrides &&
        Object.keys(brand.darkTokenOverrides).length > 0
          ? brand.darkTokenOverrides
          : null,
      // Absent unless set, so a brand with none keeps the print it had
      // before the field existed, and its tab's draft still comes back.
      front:
        brand.front && Object.keys(brand.front).length > 0
          ? brand.front
          : undefined,
    })
  );
}

/**
 * The brand with its legacy shared intensity/grain/vignette folded into its
 * shader preset's own keys (`migrateSharedFx`), so a preset switch in
 * the editor never inherits them. The page renders the same either way.
 *
 * Applied to the SAVED brand as the editor opens it, not only the draft, so
 * the editor does not open showing changes nobody made (and write a recovery
 * row for them): the fold is saved by the first Save of anything else, which
 * sends the whole draft. The recovery baseline is fingerprinted from this
 * same folded brand on every open, so it stays stable; a row kept before the
 * fold existed is matched against the server's own print (`recover`).
 */
function withPresetFx(brand: BrandEditorState): BrandEditorState {
  const maps = {
    tokenOverrides: brand.tokenOverrides,
    darkTokenOverrides: brand.darkTokenOverrides,
  };
  const folded = migrateSharedFx(maps);
  return folded === maps ? brand : { ...brand, ...folded };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * An override map. Its values are not checked: the saved brand carries the
 * same ones (older stored JSON may hold a number), so a draft holding them is
 * no less usable than the brand itself.
 */
function isMap(value: unknown): boolean {
  return isRecord(value);
}

function isTextOrNull(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

/** Every field of {@link BrandEditorState}, so a restored draft is one. */
function isBrandEditorState(value: unknown): value is BrandEditorState {
  if (!isRecord(value)) return false;
  return (
    typeof value.primaryColor === 'string' &&
    isTextOrNull(value.secondaryColor) &&
    isTextOrNull(value.accentColor) &&
    isTextOrNull(value.backgroundColor) &&
    isTextOrNull(value.fontBody) &&
    isTextOrNull(value.fontHeading) &&
    Number.isFinite(value.radius) &&
    Number.isFinite(value.density) &&
    isTextOrNull(value.logoUrl) &&
    isMap(value.tokenOverrides) &&
    (value.darkOverrides === null || isMap(value.darkOverrides)) &&
    (value.darkTokenOverrides === null || isMap(value.darkTokenOverrides)) &&
    (value.front === undefined || isRecord(value.front))
  );
}

function isRecoveryRow(value: unknown): value is RecoveryRow {
  return (
    isRecord(value) &&
    typeof value.orgId === 'string' &&
    (value.baseline === undefined || typeof value.baseline === 'string') &&
    isBrandEditorState(value.pending)
  );
}

// ── Internal State ────────────────────────────────────────────────────────

const state = $state<{
  panel: PanelState;
  orgId: string | null;
  saved: BrandEditorState | null;
  pending: BrandEditorState | null;
  level: LevelId;
  // Scoped preview context — 'which palette am I editing'. Applied as
  // data-editing-theme on .org-layout; independent of the user's global
  // theme preference (Codex-9u8wg + Codex-z91af).
  editingTheme: 'light' | 'dark';
}>({
  panel: 'closed',
  orgId: null,
  saved: null,
  pending: null,
  level: 'home',
  editingTheme: 'light',
});

// ── Derived State ─────────────────────────────────────────────────────────

const isOpen = $derived(state.panel === 'open');
const isMinimized = $derived(state.panel === 'minimized');
const isClosed = $derived(state.panel === 'closed');

/**
 * Compared whatever the order of the keys: a choice taken back and made again
 * goes to the end of its map, and the same brand is not an unsaved one.
 */
const isDirty = $derived.by(() => {
  if (!state.saved || !state.pending) return false;
  return canonicalJson(state.saved) !== canonicalJson(state.pending);
});

/** Moves only when `saved` does, never once per edit. */
const savedFingerprint = $derived(
  state.saved ? fingerprint(state.saved) : null
);

const currentLevel = $derived(LEVELS[state.level]);
const breadcrumbs = $derived(getBreadcrumb(state.level));

// ── Effects ───────────────────────────────────────────────────────────────
// Wrapped in $effect.root() because module-level $effect needs an explicit
// root — it runs at import time, outside any component lifecycle.

let effectsInitialized = false;
/** A failed draft write is logged once per page load, not once per edit. */
let writeFailureLogged = false;

function initEffects() {
  if (effectsInitialized) return;
  effectsInitialized = true;

  $effect.root(() => {
    // CSS injection — runs whenever pending values change
    $effect(() => {
      if (!browser || !state.pending) return;
      injectBrandVars(state.pending);

      // Load fonts if specified — light (fields) AND the per-theme dark
      // variants (darkTokenOverrides) so previewing dark loads its font file.
      if (state.pending.fontBody) loadGoogleFont(state.pending.fontBody);
      if (state.pending.fontHeading) loadGoogleFont(state.pending.fontHeading);
      const darkBody = state.pending.darkTokenOverrides?.['font-body'];
      const darkHeading = state.pending.darkTokenOverrides?.['font-heading'];
      if (darkBody) loadGoogleFont(darkBody);
      if (darkHeading) loadGoogleFont(darkHeading);
    });

    // sessionStorage crash recovery. Guarded on `orgId`, so a preview frame
    // (applyPreviewVars) never writes a row.
    $effect(() => {
      if (!browser || !state.orgId || !state.pending) return;
      // Only UNSAVED work gets a row. A clean one could only restore the saved
      // brand, or, once someone saved over it, a stale copy: an editor left
      // open untouched used to revert another admin's save on reload + Save.
      if (!isDirty || !savedFingerprint) {
        clearStorage();
        return;
      }
      const row: RecoveryRow = {
        orgId: state.orgId,
        baseline: savedFingerprint,
        pending: state.pending,
        level: state.level,
      };
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(row));
      } catch (error) {
        // sessionStorage full or unavailable: crash recovery is best-effort.
        // Drop the older row, which a reload would restore as if it were all
        // of this work, and say once that recovery is off for this tab.
        clearStorage();
        if (!writeFailureLogged) {
          writeFailureLogged = true;
          logger.warn('Brand editor draft could not be kept', {
            reason: errorName(error),
          });
        }
      }
    });
  });
}

// ── Actions ───────────────────────────────────────────────────────────────

/**
 * Open the editor on the server's brand (shared shader settings folded into
 * the preset's own keys: `withPresetFx`), then restore the tab's unsaved draft of this
 * org's brand if it has one that is still safe to restore (see
 * {@link recover}). Returns what happened to that draft, for the caller to say.
 */
function open(orgId: string, server: BrandEditorState): RecoveryOutcome {
  initEffects();
  const saved = withPresetFx(server);
  state.orgId = orgId;
  state.saved = structuredClone(saved);
  state.pending = structuredClone(saved);
  state.level = 'home';
  state.panel = 'open';

  // Seed editingTheme from the user's current theme preference so the
  // editor opens viewing the palette they're actually in. Falls back
  // to 'light' when the attribute is absent (e.g., SSR bootstrap).
  if (browser) {
    const docTheme = document.documentElement.getAttribute('data-theme');
    state.editingTheme = docTheme === 'dark' ? 'dark' : 'light';
    // Apply the scoped preview attribute so the dark palette renders
    // on .org-layout without touching <html data-theme> (Codex-9u8wg).
    setThemePreview(state.editingTheme);
  }

  try {
    return recover(orgId, server, saved);
  } catch (error) {
    // Not expected: the row is parsed and checked first. The saved brand
    // stands, and the log says why.
    return unusable(errorName(error));
  }
}

/** An error's name, for a log: a storage DOMException is not always an Error. */
function errorName(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'name' in error) {
    return typeof error.name === 'string' ? error.name : 'unknown';
  }
  return 'unknown';
}

/**
 * A row this editor cannot use. A row is written only while something is
 * unsaved (the previous release also wrote one on every open, so just after
 * a deploy this can fire once for a row with nothing in it), so it is
 * reported as discarded, and the page says so, rather than dropped without a
 * word. Logged, because a shape change between releases would otherwise turn
 * recovery off for everyone unseen.
 */
function unusable(reason: string): RecoveryOutcome {
  clearStorage();
  logger.warn('Brand editor draft could not be restored', { reason });
  return 'discarded';
}

/**
 * Restore the tab's unsaved draft of `orgId`'s brand, but only over the brand
 * it was edited from. A row written against a different saved brand is
 * DISCARDED: someone has saved since, and restoring the draft would let one
 * Save write the older brand over the newer one. A restored draft was edited
 * from exactly this brand, so nothing of the server's is merged into it.
 *
 * The draft never brings its logo. The logo control commits on pick, so the
 * server's logo is current, and Save never sends one.
 */
function recover(
  orgId: string,
  server: BrandEditorState,
  saved: BrandEditorState
): RecoveryOutcome {
  if (!browser) return 'none';
  const raw = storedRow();
  if (!raw) return 'none';
  let row: unknown;
  try {
    row = JSON.parse(raw);
  } catch {
    return unusable('not JSON');
  }
  if (!isRecoveryRow(row)) return unusable('not a brand draft');
  if (row.orgId !== orgId) return 'none';
  const baseline = fingerprint(saved);
  // A draft kept before each preset had its own keys may still hold the
  // shared shader keys.
  // A draft kept before the Front's settings existed holds none of them: it
  // keeps the saved ones, so a Save never clears what it never showed.
  const draft = withPresetFx({
    ...row.pending,
    logoUrl: saved.logoUrl,
    front: row.pending.front ?? saved.front,
  });
  // Nothing in it that the saved brand does not already say.
  if (fingerprint(draft) === baseline) return 'none';
  if (!editedFrom(row.baseline, baseline, server)) {
    clearStorage();
    return 'discarded';
  }
  state.pending = draft;
  // A level id the editor no longer has falls back to home.
  state.level = isLevelId(row.level) ? row.level : 'home';
  return 'restored';
}

/**
 * Whether a recovery row was written against the brand the editor opened:
 * its `baseline` (the folded brand's print), or the print of `server`, the
 * brand as the server sent it. A row kept before each preset had its own
 * keys printed the brand unfolded. The same brand, so its draft is safe to restore: matching the
 * folded print alone would discard it with a false "brand has changed".
 */
function editedFrom(
  rowBaseline: string | undefined,
  baseline: string,
  server: BrandEditorState
): boolean {
  return rowBaseline === baseline || rowBaseline === fingerprint(server);
}

function close(): void {
  // Scoped preview lived on .org-layout[data-editing-theme] — drop it
  // on close so the layout falls back cleanly to the user's global theme
  // preference (Codex-z91af: no more stale originalTheme restore).
  if (browser) {
    document
      .querySelector('.org-layout')
      ?.removeAttribute('data-editing-theme');
  }
  // An editor that never opened previewed nothing, so it strips nothing. The
  // brand page closes on destroy even when it left before its query let it
  // open, and clearBrandVars would then strip the org layout's own brand with
  // `isClosed` unchanged, so nothing writes it back (Codex-q01h8).
  if (state.panel !== 'closed') clearBrandVars();
  // The row is kept. A draft the admin never saw (the read failed, so the
  // editor never opened) or never chose to throw away (a teardown with no
  // prompt) comes back on the next open, and only over the brand it was
  // edited from. Save, Reset all, an editor with nothing unsaved, and the
  // page's confirmed "Discard?" clear it.
  state.panel = 'closed';
  state.pending = null;
  state.saved = null;
  state.orgId = null;
  state.level = 'home';
  state.editingTheme = 'light';
}

function minimize(): void {
  state.panel = 'minimized';
}

function expand(): void {
  state.panel = 'open';
}

function navigateTo(level: LevelId): void {
  state.level = level;
}

function navigateBack(): void {
  const parent = LEVELS[state.level].parent;
  if (parent) state.level = parent;
}

function updateField<K extends keyof BrandEditorState>(
  field: K,
  value: BrandEditorState[K]
): void {
  if (!state.pending) return;
  state.pending[field] = value;
}

function applyPreset(preset: BrandPreset): void {
  if (!state.pending) return;
  const { values } = preset;

  // Base values (existing behaviour)
  state.pending.primaryColor = values.primaryColor;
  state.pending.secondaryColor = values.secondaryColor;
  state.pending.accentColor = values.accentColor;
  state.pending.backgroundColor = values.backgroundColor;
  state.pending.fontBody = values.fontBody;
  state.pending.fontHeading = values.fontHeading;
  state.pending.radius = values.radius;
  state.pending.density = values.density;

  // Dark overrides (presets can bundle dark theme colours)
  state.pending.darkOverrides = values.darkOverrides ?? null;

  // Token overrides: MERGE preset keys over existing user fine-tunes.
  // Preset keys win on conflict (the preset author chose that value).
  // Keys the preset doesn't touch (e.g. shadow-scale, body-weight)
  // are preserved so fine-tune configuration survives preset browsing
  // (fix for Codex-oqv3r — previously wholesale-replaced, wiping ~30 keys).
  state.pending.tokenOverrides = {
    ...(state.pending.tokenOverrides ?? {}),
    ...(preset.tokenOverrides ?? {}),
  };

  // Codex-wwedk: same merge pattern for darkTokenOverrides. Presets can
  // bundle a parallel dark map so a single click sets both light and dark
  // token values without clobbering keys the preset doesn't touch.
  if (preset.darkTokenOverrides) {
    state.pending.darkTokenOverrides = {
      ...(state.pending.darkTokenOverrides ?? {}),
      ...preset.darkTokenOverrides,
    };
  }
}

function setThemePreview(theme: 'light' | 'dark'): void {
  if (!browser) return;
  // Scope preview to .org-layout, NOT <html>. Writing to the global
  // data-theme attribute would leak into the user's persisted theme
  // preference via localStorage/cookie round-trips (see Codex-9u8wg).
  // CSS consumers in org-brand.css match [data-editing-theme='dark']
  // [data-org-brand] alongside the existing [data-theme='dark'] rule.
  document
    .querySelector('.org-layout')
    ?.setAttribute('data-editing-theme', theme);
}

function setEditingTheme(theme: 'light' | 'dark'): void {
  state.editingTheme = theme;
  setThemePreview(theme);
}

/** Get the effective color for a theme field, respecting the current editing theme. */
function getThemeColor(field: ThemeColorField): string | null {
  if (!state.pending) return null;
  if (
    state.editingTheme === 'dark' &&
    state.pending.darkOverrides?.[field] !== undefined
  ) {
    return state.pending.darkOverrides[field] ?? null;
  }
  return state.pending[field];
}

/** Set a color field, routing to darkOverrides when editing dark theme. */
function setThemeColor(field: ThemeColorField, value: string | null): void {
  if (!state.pending) return;
  if (state.editingTheme === 'dark') {
    const overrides = { ...(state.pending.darkOverrides ?? {}) };
    if (value === null || value === state.pending[field]) {
      // Same as light value or null → remove override (auto-derive)
      delete overrides[field];
    } else {
      overrides[field] = value;
    }
    state.pending.darkOverrides =
      Object.keys(overrides).length > 0 ? overrides : null;
  } else {
    state.pending[field] = value as BrandEditorState[ThemeColorField];
  }
}

/**
 * Codex-wwedk: get the effective token-override value, respecting the
 * editing theme. Falls back to the light value when the dark map has no
 * entry for the key — matches the CSS fallback chain so the editor preview
 * mirrors what visitors see.
 */
function getThemeTokenOverride(key: string): string | null | undefined {
  if (!state.pending) return undefined;
  if (state.editingTheme === 'dark') {
    const dark = state.pending.darkTokenOverrides?.[key];
    if (dark !== undefined) return dark;
  }
  return state.pending.tokenOverrides?.[key];
}

/**
 * Codex-wwedk: set a token-override value, routing to darkTokenOverrides
 * when editing the dark theme. When editing light, writes to tokenOverrides.
 *
 * Setting `value === null` or a value equal to the light value while editing
 * dark removes the dark override (lets the CSS fallback inherit from light).
 */
function setThemeTokenOverride(key: string, value: string | null): void {
  if (!state.pending) return;
  if (state.editingTheme === 'dark') {
    const overrides = { ...(state.pending.darkTokenOverrides ?? {}) };
    const lightValue = state.pending.tokenOverrides?.[key] ?? null;
    if (value === null || value === lightValue) {
      delete overrides[key];
    } else {
      overrides[key] = value;
    }
    state.pending.darkTokenOverrides =
      Object.keys(overrides).length > 0 ? overrides : null;
  } else {
    const overrides = { ...(state.pending.tokenOverrides ?? {}) };
    if (value === null) {
      delete overrides[key];
    } else {
      overrides[key] = value;
    }
    state.pending.tokenOverrides = overrides;
  }
}

/**
 * Per-theme FONT accessor. Fonts are single-valued for light (the
 * `fontBody`/`fontHeading` fields) but gain an optional DARK variant stored in
 * `darkTokenOverrides['font-body'|'font-heading']` — mirroring the color/token
 * dark model so a font chosen in one theme no longer overwrites the other.
 * Dark falls back to the light font when unset (matches the CSS fallback).
 */
function getThemeFont(which: 'body' | 'heading'): string | null {
  if (!state.pending) return null;
  const lightValue =
    (which === 'body' ? state.pending.fontBody : state.pending.fontHeading) ??
    null;
  if (state.editingTheme === 'dark') {
    const key = which === 'body' ? 'font-body' : 'font-heading';
    const dark = state.pending.darkTokenOverrides?.[key];
    if (dark != null) return dark;
  }
  return lightValue;
}

/**
 * Set a font, routing to `darkTokenOverrides` when editing dark. A dark value
 * equal to the light font (or null) clears the dark override so dark inherits
 * light via the CSS fallback chain. Editing light writes the base field.
 */
function setThemeFont(which: 'body' | 'heading', value: string | null): void {
  if (!state.pending) return;
  if (state.editingTheme === 'dark') {
    const key = which === 'body' ? 'font-body' : 'font-heading';
    const lightValue =
      (which === 'body' ? state.pending.fontBody : state.pending.fontHeading) ??
      null;
    const overrides = { ...(state.pending.darkTokenOverrides ?? {}) };
    if (value === null || value === lightValue) {
      delete overrides[key];
    } else {
      overrides[key] = value;
    }
    state.pending.darkTokenOverrides =
      Object.keys(overrides).length > 0 ? overrides : null;
  } else if (which === 'body') {
    state.pending.fontBody = value;
  } else {
    state.pending.fontHeading = value;
  }
  if (value && browser) loadGoogleFont(value);
}

/**
 * Codex-cijzb · WP-1.4 — apply an inbound preview snapshot inside the framed
 * public page (driven by the postMessage bridge, `brand-preview-bridge.ts`).
 *
 * Drives the WP-1.1 injection seam directly:
 *   - sets `pending` so the injection $effect (initEffects) re-runs
 *     `injectBrandVars(pending)`, emitting `--brand-*` onto `.org-layout`;
 *   - opens the panel so the layout's `isOpen ? pending : server` bindings
 *     (logo, hero-layout, hero-visibility toggles, shader gate) read `pending`.
 * No reload is needed for any field.
 *
 * Deliberately does NOT set `orgId`: the sessionStorage crash-recovery $effect
 * is guarded on `orgId`, so a preview frame never pollutes a real editor
 * session's storage (both share this origin's sessionStorage). This is a pure
 * applier — it never posts a message, so it cannot echo back to the sender.
 */
function applyPreviewVars(vars: BrandEditorState): void {
  initEffects();
  state.pending = vars;
  state.panel = 'open';
}

function discard(): void {
  if (!state.saved) return;
  state.pending = $state.snapshot(state.saved) as BrandEditorState;
  clearStorage();
}

/**
 * Codex-cijzb · WP-1.5 — revert a SINGLE field to its saved value, leaving
 * every other pending edit intact. Powers the control-rail change-ledger's
 * per-field Reset. Reuses the same `saved`/`pending` spine as `discard`, but
 * scoped to one key. `$state.snapshot` deep-clones object-valued fields
 * (`tokenOverrides`, `darkOverrides`, `darkTokenOverrides`) so the restored
 * value can never alias the saved reference and drift later.
 *
 * No-op when there is nothing to reset (closed editor) or the field already
 * equals its saved value.
 */
function resetField<K extends keyof BrandEditorState>(field: K): void {
  if (!state.pending || !state.saved) return;
  state.pending[field] = $state.snapshot(
    state.saved[field]
  ) as BrandEditorState[K];
}

/**
 * Put some of the override map's keys back to what is saved, leaving the rest
 * of the draft as it is: the map holds whole choices beside the fine-tunes, and
 * undoing one of them must not undo the others.
 */
function resetOverrides(keys: readonly string[]): void {
  if (!state.pending || !state.saved) return;
  const saved = state.saved.tokenOverrides ?? {};
  const next = { ...(state.pending.tokenOverrides ?? {}) };
  for (const key of keys) {
    if (key in saved) next[key] = saved[key] ?? null;
    else delete next[key];
  }
  state.pending.tokenOverrides = next;
}

function getSavePayload(): BrandEditorState | null {
  return state.pending
    ? ($state.snapshot(state.pending) as BrandEditorState)
    : null;
}

/**
 * The save landed: `saved` becomes `sent`, the payload the save read
 * (`getSavePayload`). An edit made while the save was in flight is not in it,
 * so it stays unsaved, rather than being counted saved and never sent.
 *
 * `look` is the one the server kept (`lookKept`). A save that did not change
 * the look keeps whatever was stored, so when another tab chose one since, this
 * tab takes it rather than go on showing the old. A look picked here while the
 * save was in flight is an unsaved edit like any other, and stands.
 */
function markSaved(sent: BrandEditorState, look?: Look): void {
  if (!state.pending) return;
  state.saved = $state.snapshot(sent) as BrandEditorState;
  if (look !== undefined) {
    const picked =
      state.pending.tokenOverrides[LOOK_KEY] !== sent.tokenOverrides[LOOK_KEY];
    state.saved.tokenOverrides = withLook(state.saved.tokenOverrides, look);
    if (!picked) {
      state.pending.tokenOverrides = withLook(
        state.pending.tokenOverrides,
        look
      );
    }
  }
  clearStorage();
}

/** The tab's row as stored; null when there is none or storage is blocked. */
function storedRow(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    // Blocked storage holds no draft, so there is nothing to offer.
    return null;
  }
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

export const brandEditor = {
  // Reactive getters (read via property access in templates/effects)
  get panel() {
    return state.panel;
  },
  get isOpen() {
    return isOpen;
  },
  get isMinimized() {
    return isMinimized;
  },
  get isClosed() {
    return isClosed;
  },
  get isDirty() {
    return isDirty;
  },
  get orgId() {
    return state.orgId;
  },
  get saved() {
    return state.saved;
  },
  get pending() {
    return state.pending;
  },
  get level() {
    return state.level;
  },
  get currentLevel() {
    return currentLevel;
  },
  get breadcrumbs() {
    return breadcrumbs;
  },
  get editingTheme() {
    return state.editingTheme;
  },

  // Actions
  open,
  close,
  minimize,
  expand,
  navigateTo,
  navigateBack,
  updateField,
  applyPreset,
  setThemePreview,
  setEditingTheme,
  getThemeColor,
  setThemeColor,
  // Codex-wwedk: per-theme tokenOverride routing (parallel to setThemeColor).
  getThemeTokenOverride,
  setThemeTokenOverride,
  // Per-theme fonts (dark variant via darkTokenOverrides).
  getThemeFont,
  setThemeFont,
  // Codex-cijzb · WP-1.4: apply an inbound live-preview snapshot in the iframe.
  applyPreviewVars,
  discard,
  // Codex-cijzb · WP-1.5: per-field revert for the control-rail change-ledger.
  resetField,
  resetOverrides,
  getSavePayload,
  markSaved,
};
