/**
 * The desk: one portal while its creator works on it.
 *
 * It holds the draft, and everything that happens to a draft: a change, an
 * undo, a save one second after typing stops, and a copy in this browser until
 * the server has it, so a lost connection never loses a line.
 *
 * ONE WAY TO CHANGE IT. `edit()` is the only door, and it always records a
 * step. An undo puts the whole draft back, so a change made round the side
 * would be taken back silently by an undo aimed at something else. The old
 * builder had that fault.
 *
 * A SAVE NEVER GOES LIVE. Visitors read what was last published, so the desk
 * saves by itself whether the portal is live or not. That is why the autosave
 * is told `isPublished: () => false`: its other half, holding back edits to a
 * live page, belongs to the old builder, where a save was a publish.
 *
 * It knows nothing about what a portal is made of. The document's type belongs
 * to the shared package, and is only passed through.
 */
import type { PortalChangedElsewhere } from '@codex/shared-types';
import {
  type AutosaveController,
  createAutosave,
} from '$lib/page-builder/autosave.svelte';
import { same } from './same';

export type SendResult =
  | { ok: true; rev: number }
  /** Somebody saved this portal since this copy was read. */
  | { ok: false; stale: PortalChangedElsewhere }
  | { ok: false; message?: string };

/** What became of the revision: a new one, somebody else's, or it is as it was. */
export type Alone = { rev: number } | { stale: PortalChangedElsewhere } | null;

export interface KeptDraft<D> {
  rev: number;
  doc: D;
}

/** Where the unsent draft waits in this browser. */
export interface Keep<D> {
  read(): KeptDraft<D> | null;
  write(kept: KeptDraft<D>): void;
  clear(): void;
  /** A version that lost to another one. It waits until its creator lets it go. */
  readAside(): D | null;
  setAside(doc: D | null): void;
}

export interface DeskOptions<D> {
  doc: D;
  rev: number;
  /** Save the whole draft, against the revision it was made from. */
  send(rev: number, doc: D): Promise<SendResult>;
  /**
   * What the server has now. Asked only when a save is refused after one that
   * was never answered: it may have been kept.
   */
  read?(): Promise<KeptDraft<D> | null>;
  keep?: Keep<D>;
  /** From the last change to the save. */
  waitMs?: number;
}

export interface Desk<D> {
  readonly doc: D;
  readonly rev: number;
  readonly saving: AutosaveController;
  /**
   * Something here isn't on the server. A save that failed stays "failed" until
   * the next one, also when the other version was taken and nothing waits.
   */
  readonly unsent: boolean;
  /** How often it was changed. What is said of a draft is over with the next. */
  readonly made: number;
  readonly stale: PortalChangedElsewhere | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** This browser held changes the server never got, and they are back. */
  readonly recovered: boolean;
  /**
   * A version of the creator's own that lost to another: unsent changes made on
   * an older draft, or theirs when they took somebody else's. Shown, never
   * mixed in, and never thrown away but by `letGo()`.
   */
  readonly leftBehind: D | null;
  letGo(): void;
  /**
   * Change the draft. `typing` names the box being typed in: letters that
   * follow each other in one box are one step, so an undo takes back a
   * sentence and not a letter.
   */
  edit(change: (doc: D) => void, typing?: string): void;
  /**
   * Something became known about what is there already: a cover's drawings are
   * ready. It is no change of the creator's, so it is no step, and an undo must
   * not lose it: every version that this holds is told.
   */
  learn(fact: (doc: D) => void): void;
  undo(): void;
  redo(): void;
  /** Send what waits, now. On leaving, and before a copy is made. */
  flush(): ReturnType<AutosaveController['flush']>;
  /**
   * Do something on the server with exactly what it has, such as a publish:
   * what waits is sent first, and nothing is while it is at work. What is typed
   * meanwhile stays here, and is sent after it, against the revision that
   * `work` gives back. False when what waited could not be sent: then nothing
   * was done.
   *
   * When `work` throws nobody knows what the server did. Nothing is sent until
   * the next try has an answer, for it could be refused as somebody else's.
   */
  alone(work: (rev: number) => Promise<Alone>): Promise<boolean>;
  /** After "changed somewhere else": take the other version. This one is put aside. */
  takeTheirs(theirs: KeptDraft<D>): void;
  /** After "changed somewhere else": save this one over it. */
  keepMine(): void;
  dispose(): void;
}

const STEPS = 80;
/** A pause this long in one box starts a new step. */
const PAUSE_MS = 1500;

export function createDesk<D extends object>(options: DeskOptions<D>): Desk<D> {
  const { send, keep } = options;
  const kept = keep?.read() ?? null;
  const mine = kept?.rev === options.rev ? kept.doc : null;

  const desk = $state<{
    doc: D;
    rev: number;
    stale: PortalChangedElsewhere | null;
    undo: number;
    redo: number;
  }>({
    doc: mine ?? options.doc,
    rev: options.rev,
    stale: null,
    undo: 0,
    redo: 0,
  });
  let leftBehind = $state.raw<D | null>(keep?.readAside() ?? null);

  function putAside(doc: D | null): void {
    leftBehind = doc;
    keep?.setAside(doc);
  }
  if (kept && !mine) {
    // The server has these very words: only its answer never came.
    if (!same(kept.doc, options.doc)) putAside(kept.doc);
    keep?.clear();
  }

  const past: D[] = [];
  const future: D[] = [];
  /** Changes made, and how many of them the server has. */
  let made = $state(mine ? 1 : 0);
  let sent = $state(0);
  let box: { name: string; at: number } | null = null;
  /** Something is done with what the server has, or nobody knows if it was. */
  let held = false;

  const copy = (): D => $state.snapshot(desk.doc) as D;

  /** Sent since the last answer, and none came: the server may have any of them. */
  let unanswered: { upTo: number; doc: D }[] = [];
  const MOST_UNANSWERED = 50;
  /**
   * Whether what "somebody saved" is one of those, word for word. Then nobody
   * has to choose between two alike. `unknown`: that could not be asked.
   */
  async function whoseIsIt({
    did,
    rev,
  }: PortalChangedElsewhere): Promise<{ upTo: number } | 'theirs' | 'unknown'> {
    if (did !== 'saved' || !unanswered.length || !options.read) return 'theirs';
    try {
      const there = await options.read();
      if (there?.rev !== rev) return 'theirs';
      return unanswered.find(({ doc }) => same(doc, there.doc)) ?? 'theirs';
    } catch {
      return 'unknown';
    }
  }
  const counts = () => {
    desk.undo = past.length;
    desk.redo = future.length;
  };

  const saving = createAutosave({
    isDirty: () => made !== sent,
    isPublished: () => false,
    debounceMs: options.waitMs ?? 1000,
    save,
  });

  async function save(): Promise<{ ok: boolean; message?: string }> {
    if (desk.stale) return { ok: false };
    const upTo = made;
    const doc = copy();
    // What is thrown is no answer, and its words are the browser's: "Failed to
    // fetch". That it isn't saved, and where the words are, is said already.
    const result = await send(desk.rev, doc).catch(() => ({
      ok: false as const,
      message: '',
    }));
    if (result.ok === false) {
      if (!('stale' in result)) {
        unanswered = [...unanswered, { upTo, doc }].slice(-MOST_UNANSWERED);
        return { ok: false, message: result.message };
      }
      const whose = await whoseIsIt(result.stale);
      if (whose === 'unknown') return { ok: false, message: '' };
      if (whose === 'theirs') {
        desk.stale = result.stale;
        saving.cancel();
        return { ok: false };
      }
      has(result.stale.rev, whose.upTo);
      // What was written since then is still to go.
      return made === sent ? { ok: true } : save();
    }
    has(result.rev, upTo);
    return { ok: true };
  }
  /** The server has what was made up to here, as this revision. */
  function has(rev: number, upTo: number): void {
    desk.rev = rev;
    sent = upTo;
    unanswered = [];
    // Letters typed while it was on its way wait on, against the new revision.
    if (made === sent) keep?.clear();
    else keep?.write({ rev, doc: copy() });
  }

  function changed(): void {
    made += 1;
    keep?.write({ rev: desk.rev, doc: copy() });
    // A stale copy is still kept here, letter by letter. It is only not sent.
    if (!desk.stale && !held) saving.notifyChange();
  }

  function edit(change: (doc: D) => void, typing?: string): void {
    const now = Date.now();
    const goesOn = !!typing && box?.name === typing && now - box.at < PAUSE_MS;
    if (!goesOn) {
      past.push(copy());
      if (past.length > STEPS) past.shift();
    }
    box = typing ? { name: typing, at: now } : null;
    future.length = 0;
    change(desk.doc);
    counts();
    changed();
  }

  function learn(fact: (doc: D) => void): void {
    for (const doc of [desk.doc, ...past, ...future]) fact(doc);
    changed();
  }

  function step(from: D[], to: D[]): void {
    const there = from.pop();
    if (!there) return;
    to.push(copy());
    desk.doc = there;
    box = null;
    counts();
    changed();
  }

  function settle(rev: number): void {
    desk.rev = rev;
    desk.stale = null;
    unanswered = [];
    box = null;
  }

  if (mine) saving.notifyChange();

  return {
    get doc() {
      return desk.doc;
    },
    get rev() {
      return desk.rev;
    },
    get stale() {
      return desk.stale;
    },
    get canUndo() {
      return desk.undo > 0;
    },
    get canRedo() {
      return desk.redo > 0;
    },
    get leftBehind() {
      return leftBehind;
    },
    recovered: mine !== null,
    saving,
    get unsent() {
      return made !== sent;
    },
    get made() {
      return made;
    },
    edit,
    learn,
    undo: () => step(past, future),
    redo: () => step(future, past),
    flush: () => {
      if (held) return Promise.resolve({ ok: false });
      return made === sent && !desk.stale
        ? Promise.resolve({ ok: true })
        : saving.flush();
    },
    async alone(work) {
      if (!held && made !== sent && !(await saving.flush()).ok) return false;
      if (desk.stale) return false;
      held = true;
      const answer = await work(desk.rev);
      held = false;
      if (answer) {
        if ('stale' in answer) desk.stale = answer.stale;
        else desk.rev = answer.rev;
      }
      if (made !== sent) {
        keep?.write({ rev: desk.rev, doc: copy() });
        if (!desk.stale) saving.notifyChange();
      }
      return true;
    },
    letGo: () => putAside(null),
    takeTheirs(theirs) {
      if (made !== sent) putAside(copy());
      past.length = 0;
      future.length = 0;
      desk.doc = theirs.doc;
      sent = made;
      settle(theirs.rev);
      counts();
      keep?.clear();
    },
    keepMine() {
      if (!desk.stale) return;
      settle(desk.stale.rev);
      changed();
    },
    dispose: () => saving.dispose(),
  };
}

/** The unsent draft, in this browser's own storage, by portal. */
export function keepInBrowser<D>(portalId: string): Keep<D> {
  const at = `portal-draft:${portalId}`;
  const aside = `${at}:aside`;
  const get = (key: string) => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  };
  const set = (key: string, value: unknown) => {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // A private window, or a full one. The server's copy is still a second away.
    }
  };
  return {
    read() {
      const kept = get(at);
      return typeof kept?.rev === 'number' && kept.doc ? kept : null;
    },
    write: (kept) => set(at, kept),
    clear: () => set(at, null),
    readAside: () => get(aside),
    setAside: (doc) => set(aside, doc),
  };
}
