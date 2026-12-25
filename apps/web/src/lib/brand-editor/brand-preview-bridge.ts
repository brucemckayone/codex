/**
 * Brand preview bridge (Codex-cijzb · WP-1.4)
 *
 * The live edit → preview channel between the `/studio/brand` workspace (the
 * SENDER, running in the studio document) and the org's real public page loaded
 * same-origin inside the preview iframe (the APPLIER, running in the framed
 * document). While an admin drags a colour / picks a font / nudges radius, the
 * framed page reflects it INSTANTLY, with NO reload.
 *
 * Why the payload is the pending BRAND STATE, not a pre-derived CSS-var map:
 * the framed page's org layout (`_org/[slug]/+layout.svelte`) applies branding
 * through the WP-1.1 injection seam — the store's `injectBrandVars` $effect
 * emits the `--brand-*` custom properties onto `.org-layout`, and the layout's
 * own `brandEditor.isOpen ? pending : server` bindings drive the *structural*
 * bits (logo, shader-active gate). Feeding the iframe's store the full pending
 * state re-runs that exact machinery inside the frame, so colours / typography /
 * radius / density AND logo all go live with no reload — reusing the seam rather than fighting the
 * inline styles with fragile direct `setProperty` (which a layout re-render
 * would reset) or a separate injected `<style>` (which inline styles override).
 *
 * Security: same-origin only. The sender always targets an explicit origin
 * (never `'*'`); the applier is inert unless embedded and accepts a message only
 * when source + origin + type all match. Treat as a security boundary.
 *
 * Bundle boundary: this module lives under `$lib/brand-editor` (NOT
 * `$lib/components/brand-editor`) so the public org layout can import the
 * applier without tripping the WP-0.2 public-bundle guard. It reuses the store
 * + helpers already shipped to the public chunk; it adds no heavy editor code.
 */
import { browser } from '$app/environment';
import { page } from '$app/state';
import type { FrontFacts } from '$lib/front/front-editor';
import { logger } from '$lib/observability';
import { brandEditor } from './brand-editor-store.svelte';
import { followLook, tryLook } from './look-preview';
import type { BrandEditorState } from './types';

/** Versioned message type — bump the `:vN` suffix on any breaking payload change. */
export const BRAND_PREVIEW_MESSAGE_TYPE = 'codex:brand-preview:v1';

/**
 * Parent → iframe preview message.
 *
 * `vars` is the editor's *pending* {@link BrandEditorState} — the brand
 * variables being previewed. See the module header for why this is the state
 * and not a `--brand-*` property map.
 */
export interface BrandPreviewMessage {
  readonly type: typeof BRAND_PREVIEW_MESSAGE_TYPE;
  readonly vars: BrandEditorState;
}

/**
 * Shallow, runtime type-tag check for an inbound message. This is a trusted
 * same-origin admin channel (both ends are our own code on the same subdomain),
 * so we verify the discriminating tag + that `vars` is a non-null object rather
 * than deep-validating every {@link BrandEditorState} field.
 */
function isBrandPreviewMessage(data: unknown): data is BrandPreviewMessage {
  if (typeof data !== 'object' || data === null) return false;
  const msg = data as { type?: unknown; vars?: unknown };
  return (
    msg.type === BRAND_PREVIEW_MESSAGE_TYPE &&
    typeof msg.vars === 'object' &&
    msg.vars !== null
  );
}

/**
 * Iframe → parent: the framed page's applier is now listening. The studio
 * posts its snapshot at the frame's `load`, which can come BEFORE the framed
 * app hydrates and attaches the applier, so that post is lost and the frame
 * shows the saved brand (and the Front reports nothing) until the next edit.
 * The studio answers this with its latest. It carries nothing else.
 */
export const BRAND_PREVIEW_READY_TYPE = 'codex:brand-preview-ready:v1';

interface BrandPreviewReadyMessage {
  readonly type: typeof BRAND_PREVIEW_READY_TYPE;
}

function isReadyMessage(data: unknown): data is BrandPreviewReadyMessage {
  if (typeof data !== 'object' || data === null) return false;
  return (data as { type?: unknown }).type === BRAND_PREVIEW_READY_TYPE;
}

/** Versioned type of the framed Front's report of what the org has. */
export const FRONT_FACTS_TYPE = 'codex:front-preview-facts:v1';

/**
 * Iframe → parent: what the framed Front has to draw from (Codex-4mxee.12.3),
 * so "Your selling page" greys the choices that would break. `facts: null`
 * withdraws the last report, as the Front leaves the preview.
 */
interface FrontFactsMessage {
  readonly type: typeof FRONT_FACTS_TYPE;
  readonly facts: FrontFacts | null;
}

const FACT_FLAGS = [
  'film',
  'filmFrame',
  'picture',
  'free',
  'portal',
  'subjects',
  'person',
  'several',
] as const;
const PICTURE_FLAGS = ['work', 'portal', 'person'] as const;

/** Shallow tag-and-shape check: every fact a boolean. */
function isFactsMessage(data: unknown): data is FrontFactsMessage {
  if (typeof data !== 'object' || data === null) return false;
  const msg = data as { type?: unknown; facts?: unknown };
  if (msg.type !== FRONT_FACTS_TYPE) return false;
  if (msg.facts === null) return true;
  if (typeof msg.facts !== 'object' || msg.facts === undefined) return false;
  const facts = msg.facts as Record<string, unknown>;
  const pictures = facts.pictures as Record<string, unknown> | null | undefined;
  return (
    FACT_FLAGS.every((k) => typeof facts[k] === 'boolean') &&
    typeof pictures === 'object' &&
    pictures !== null &&
    PICTURE_FLAGS.every((k) => typeof pictures[k] === 'boolean')
  );
}

// ── Parent side: sender ─────────────────────────────────────────────────────

export interface BrandPreviewSender {
  /**
   * Track a preview frame and immediately sync it to the latest pending state.
   * Call from `onframeload` on every (re)load — a route change or reload swaps
   * the framed document, which must re-reflect in-progress edits at once. A
   * frame that loads before it listens is synced again when it says it is
   * listening (`BRAND_PREVIEW_READY_TYPE`).
   */
  register(element: HTMLIFrameElement, targetOrigin: string): void;
  /** Debounced broadcast of the latest pending state to every tracked frame. */
  send(vars: BrandEditorState): void;
  /**
   * Hear the framed Front's report of what the org has, or null when it
   * withdraws one, or when a tracked frame's new document starts listening
   * (it has reported nothing yet). Accepted only from a tracked frame's own
   * window, at the origin it was registered with, carrying the versioned
   * type. Returns a teardown.
   */
  onFrontFacts(listener: (facts: FrontFacts | null) => void): () => void;
  /** Stop the debounce timer, forget all tracked frames, drop listeners. */
  destroy(): void;
}

export interface BrandPreviewSenderOptions {
  /**
   * Debounce window (ms) for coalescing rapid edits (slider drags). Defaults to
   * ~50ms ≈ one animation frame.
   */
  readonly debounceMs?: number;
  /** The studio window reports arrive at. Injectable for tests. */
  readonly target?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

/**
 * Create a sender that broadcasts the editor's pending state to one or more
 * preview iframes over `postMessage`. Frames are keyed by element so a
 * route-change navigation (same element, new document) re-registers idempotently
 * and an unmounted split frame is pruned on next send.
 */
export function createBrandPreviewSender(
  options: BrandPreviewSenderOptions = {}
): BrandPreviewSender {
  const debounceMs = options.debounceMs ?? 50;
  const target = options.target ?? (browser ? globalThis.window : undefined);
  const frames = new Map<HTMLIFrameElement, string>();
  const teardowns = new Set<() => void>();
  let latest: BrandEditorState | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function postTo(
    element: HTMLIFrameElement,
    targetOrigin: string,
    vars: BrandEditorState
  ): void {
    // A detached (unmounted split) frame is dropped rather than posted to.
    if (!element.isConnected) {
      frames.delete(element);
      return;
    }
    const win = element.contentWindow;
    if (!win) return;
    const message: BrandPreviewMessage = {
      type: BRAND_PREVIEW_MESSAGE_TYPE,
      vars,
    };
    try {
      // Explicit targetOrigin — NEVER '*'. Studio and framed page are same-origin.
      win.postMessage(message, targetOrigin);
    } catch {
      // Frame detached / navigating mid-post — drop it; the next onframeload
      // re-registers a fresh handle.
      frames.delete(element);
    }
  }

  function broadcast(vars: BrandEditorState): void {
    for (const [element, targetOrigin] of frames) {
      postTo(element, targetOrigin, vars);
    }
  }

  function clearTimer(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  /**
   * Hear one kind of report from a tracked frame: only from a tracked frame's
   * own window, at the origin it was registered with, of the guarded type.
   */
  function hear<M>(
    guard: (data: unknown) => data is M,
    deliver: (message: M, element: HTMLIFrameElement, origin: string) => void
  ): () => void {
    if (!target) return () => {};
    function onMessage(event: MessageEvent): void {
      if (!guard(event.data)) return;
      for (const [element, origin] of frames) {
        if (event.source !== element.contentWindow) continue;
        if (event.origin !== origin) return; // our frame, wrong origin
        deliver(event.data, element, origin);
        return;
      }
    }
    target.addEventListener('message', onMessage);
    const teardown = () => {
      target.removeEventListener('message', onMessage);
      teardowns.delete(teardown);
    };
    teardowns.add(teardown);
    return teardown;
  }

  const factsListeners = new Set<(facts: FrontFacts | null) => void>();
  // A tracked frame now listening may have missed the snapshot posted at its
  // load: it is sent the latest again. It is a new document, so whatever its
  // last one reported is withdrawn until this one reports afresh (in order, on
  // the same channel; a `load` handler clearing it could land after the report).
  hear(isReadyMessage, (_ready, element, origin) => {
    for (const listener of factsListeners) listener(null);
    if (latest) postTo(element, origin, latest);
  });

  return {
    register(element, targetOrigin) {
      frames.set(element, targetOrigin);
      // A freshly (re)loaded frame must reflect in-progress edits immediately —
      // otherwise a route change / reload would show the un-previewed page until
      // the next edit fires a broadcast.
      if (latest) postTo(element, targetOrigin, latest);
    },
    send(vars) {
      latest = vars;
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        if (latest) broadcast(latest);
      }, debounceMs);
    },
    onFrontFacts(listener) {
      factsListeners.add(listener);
      const stop = hear(isFactsMessage, (m) => listener(m.facts));
      return () => {
        factsListeners.delete(listener);
        stop();
      };
    },
    destroy() {
      clearTimer();
      frames.clear();
      latest = null;
      factsListeners.clear();
      for (const teardown of [...teardowns]) teardown();
    },
  };
}

// ── Iframe side: applier / listener ──────────────────────────────────────────

/**
 * Attach the preview applier inside a framed public page.
 *
 * INERT unless embedded — on a standalone visit (`window.parent === window`,
 * i.e. a normal visitor) it adds NO listener and returns a no-op teardown, so
 * this ships harmlessly in the public bundle.
 *
 * When embedded, it accepts a message only when ALL hold: the message comes
 * from the direct parent frame (the studio document), it is same-origin as this
 * document, and it carries the versioned preview type. Anything else is ignored.
 * An accepted message drives the store's pending state (see module header) — no
 * reload. The applier never answers a message, so it cannot bounce an echo
 * back to the sender. It posts one message of its own, once, as it starts
 * listening (`BRAND_PREVIEW_READY_TYPE`, to its parent at its own origin, with
 * nothing in it); the only other message a framed page sends is the Front's
 * report (`reportFrontFacts`). The sender re-broadcasts neither.
 *
 * @param target Window to bind to; defaults to the ambient window. Injectable for tests.
 * @returns teardown that removes the listener (no-op when not embedded).
 */
export function initBrandPreviewBridge(
  target: Window = globalThis.window
): () => void {
  if (!browser || !target) return () => {};

  const parentWindow = target.parent;
  // Not embedded → a real visitor's own top window. Do nothing, attach nothing.
  if (parentWindow === target) return () => {};

  const expectedOrigin = target.location.origin;

  function onMessage(event: MessageEvent): void {
    if (event.source !== parentWindow) return; // only our parent studio frame
    if (event.origin !== expectedOrigin) return; // same-origin only
    if (!isBrandPreviewMessage(event.data)) return; // only our versioned type
    const { vars } = event.data;
    brandEditor.applyPreviewVars(vars);
    // The look is the one choice no custom property carries.
    tryLook(page.data.org, vars.tokenOverrides).catch((error: unknown) => {
      logger.error('Brand preview: the look could not be tried on', {
        reason: error instanceof Error ? error.message : 'unknown',
      });
    });
  }

  target.addEventListener('message', onMessage);
  const unfollow = followLook();
  // Listening now: say so, so the studio sends its latest. Its post at this
  // frame's `load` can come before the app hydrates and attaches this listener.
  parentWindow.postMessage({ type: BRAND_PREVIEW_READY_TYPE }, expectedOrigin);
  return () => {
    unfollow();
    target.removeEventListener('message', onMessage);
  };
}

/** The last facts each window posted, so a repeat is not sent again. */
const factsSent = new WeakMap<Window, string>();

/**
 * From the framed Front, tell the studio what the org has to draw from. INERT
 * unless this page is the studio's live preview: embedded, and showing
 * pending edits (the applier has opened the store). It posts only to the
 * direct parent, at this document's own origin (never `'*'`), so a page
 * embedded anywhere else reaches no one, and a repeat is dropped (the Front
 * re-reads on every edit). Null withdraws it.
 *
 * @param target Window to post from; defaults to the ambient window. Injectable for tests.
 */
export function reportFrontFacts(
  facts: FrontFacts | null,
  target: Window = globalThis.window
): void {
  if (!browser || !target || target.parent === target) return;
  if (!brandEditor.isOpen) return;
  const message: FrontFactsMessage = {
    type: FRONT_FACTS_TYPE,
    facts: facts && { ...facts, pictures: { ...facts.pictures } },
  };
  const key = JSON.stringify(message.facts);
  if (factsSent.get(target) === key) return;
  factsSent.set(target, key);
  target.parent.postMessage(message, target.location.origin);
}
