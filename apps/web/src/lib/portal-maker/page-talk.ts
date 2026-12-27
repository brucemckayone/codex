/**
 * What the portal maker and the page beside it say to each other.
 *
 * The page is the one visitors get, in a frame, at an address of its own
 * (`(space)/brand-preview/portal`). The maker sends it the whole portal at
 * each change and never touches it: a page may show one sentence at a time, or
 * go sideways, so it is ASKED to go to a part and never scrolled from outside.
 *
 * A BOUNDARY, as the brand's preview is (`brand-preview-bridge.ts`). Both ends
 * are this app at one address. Each hears only the other's own window, at this
 * origin, with this type, and always names the origin it sends to. A page
 * opened on its own, by anybody, listens to nothing.
 */
import type { SalesInput } from '$lib/portals/sales/chapters';
import type { PageWords } from './page-writing';

const TYPE = 'codex:portal-page:v1';

/** The address the page beside is shown at. */
export const PORTAL_PREVIEW = '/brand-preview/portal';

/** `start`, `stage-1` and on, `why`, `after`, `guide`, `voices`, `faq`, `price`. */
export type PagePart = string;

/** All that is drawn from. */
export interface ShownPortal {
  input: SalesInput;
  /** Which page draws it, by its id. */
  page: string;
  /** The light it was given, or '' for a page's own. */
  world: string;
  /** The guide's photograph, by its address. */
  guidePicture: string | null;
  /**
   * Only the name is being asked for, in these words. It is written on the
   * page itself, and every other word on it waits.
   */
  asks: string | null;
  /** What may be written on the page, while it is the page that is worked on. */
  words?: PageWords | null;
}

export type ToPage =
  | { say: 'show'; portal: ShownPortal }
  | { say: 'go'; part: PagePart }
  /** Put the cursor in the name. */
  | { say: 'write' };

export type ToMaker =
  /** It listens now. */
  | { say: 'ready' }
  /** Somebody pressed this part of it. */
  | { say: 'pressed'; part: PagePart }
  /** This part is in view now. */
  | { say: 'at'; part: PagePart }
  /** The cursor is in this text, which stands in this part; or in none. */
  | { say: 'writing'; key: string | null; part: PagePart | null }
  /** A text, as it stands after a letter. */
  | { say: 'wrote'; key: string; text: string }
  /** The name, as it stands after a letter. */
  | { say: 'typed'; title: string }
  /** Enter, in the name. */
  | { say: 'done' };

const TO_PAGE: ReadonlySet<string> = new Set<ToPage['say']>([
  'show',
  'go',
  'write',
]);
const TO_MAKER: ReadonlySet<string> = new Set<ToMaker['say']>([
  'ready',
  'pressed',
  'at',
  'writing',
  'wrote',
  'typed',
  'done',
]);

function heard<M>(event: MessageEvent, known: ReadonlySet<string>): M | null {
  const data: unknown = event.data;
  if (typeof data !== 'object' || data === null) return null;
  const { type, say } = data as { type?: unknown; say?: unknown };
  if (type !== TYPE || typeof say !== 'string' || !known.has(say)) return null;
  return data as M;
}

// ── The maker's end ──────────────────────────────────────────────────────────

export interface PageLine {
  /** The portal as it is now. What the page had not drawn yet is passed over. */
  show(portal: ShownPortal): void;
  go(part: PagePart): void;
  write(): void;
  /** The frame has a new document: it knows nothing until it says it listens. */
  lost(): void;
  stop(): void;
}

/**
 * Talk to the page in `frame()`. It is told once it listens, and what was said
 * before that is kept: the newest portal, and the last place asked for.
 */
export function talkToPage(
  frame: () => HTMLIFrameElement | null | undefined,
  hear: (message: ToMaker) => void,
  target: Window = window
): PageLine {
  let ready = false;
  let portal: ShownPortal | null = null;
  /** The page has the newest one. */
  let told = false;
  let then: ToPage | null = null;
  let due = 0;

  const post = (message: ToPage) =>
    frame()?.contentWindow?.postMessage(
      { type: TYPE, ...message },
      target.location.origin
    );

  function send(): void {
    target.cancelAnimationFrame(due);
    due = 0;
    if (!ready || !portal) return;
    if (!told) post({ say: 'show', portal });
    told = true;
    if (then) post(then);
    then = null;
  }
  const after = (message: ToPage) => {
    then = message;
    // Never ahead of the portal it is about.
    if (ready && portal && !due) send();
  };

  function onMessage(event: MessageEvent): void {
    if (event.origin !== target.location.origin) return;
    const view = frame()?.contentWindow;
    if (!view || event.source !== view) return;
    const message = heard<ToMaker>(event, TO_MAKER);
    if (!message) return;
    if (message.say === 'ready') {
      ready = true;
      told = false;
      send();
    }
    hear(message);
  }
  target.addEventListener('message', onMessage);

  return {
    show(next) {
      portal = next;
      told = false;
      // Several changes in one frame are one drawing.
      if (ready) due ||= target.requestAnimationFrame(send);
    },
    go: (part) => after({ say: 'go', part }),
    write: () => after({ say: 'write' }),
    lost() {
      ready = false;
    },
    stop() {
      target.cancelAnimationFrame(due);
      target.removeEventListener('message', onMessage);
    },
  };
}

// ── The page's end ───────────────────────────────────────────────────────────

export interface MakerLine {
  tell(message: ToMaker): void;
  stop(): void;
}

/** Listen to the maker round this page; null when there is none. */
export function talkToMaker(
  hear: (message: ToPage) => void,
  target: Window = window
): MakerLine | null {
  const maker = target.parent;
  if (maker === target) return null;
  const { origin } = target.location;

  function onMessage(event: MessageEvent): void {
    if (event.source !== maker || event.origin !== origin) return;
    const message = heard<ToPage>(event, TO_PAGE);
    if (message) hear(message);
  }
  target.addEventListener('message', onMessage);

  return {
    tell: (message) => maker.postMessage({ type: TYPE, ...message }, origin),
    stop: () => target.removeEventListener('message', onMessage),
  };
}
