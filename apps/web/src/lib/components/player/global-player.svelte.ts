/**
 * THE ONE PLAYER (Codex-4mxee.8.1; prototype H, kit/player.js and
 * kit/morph.js, pbar=float). One video or recording plays at a time across
 * the whole org space, and carries on as you move about: it lives in the org
 * layout (`GlobalPlayer.svelte`), not in the piece's page.
 *
 * ONE ELEMENT, TWO SIZES. The layout holds the player's media (the app's own
 * `VideoPlayer` or `AudioPlayer`). The piece's page draws a STAGE
 * (`PlayerStage.svelte`) and presents it here; the layout then MOVES the
 * media box into the stage, so the page shows the same player in place, not
 * a second copy. Leave the page and the stage's teardown moves it back,
 * small, in the same task: a media element removed and re-inserted inside
 * one task never pauses (the spec pauses it only "after a stable state" if
 * it is still out of the document; Chromium's removed-from-document timer
 * and WebKit's pause-after-detached task both check that). Where the browser
 * has `moveBefore()`, the move is atomic and nothing is even disconnected.
 *
 * iOS. A video plays `playsinline` (VideoPlayer), and a play with sound needs
 * a tap: WebKit lifts an element's gesture restriction the first time it is
 * played inside one, for good. So a press calls `start()` synchronously,
 * which mounts the player at once (`flushSync`) and blesses its element in
 * the same tap (`bless`), before any stream read. The element then stays the
 * same for every piece of its kind (the players swap pieces on one element,
 * Codex-1g5lh.12), so Up next plays on by itself after it.
 *
 * Written only in the browser (handlers and effects), so this module-level
 * state stays at its defaults during SSR and is never shared between
 * requests, as the banner slot's registry (`dock-banner.svelte.ts`).
 */
import { flushSync, getContext, setContext } from 'svelte';
import {
  loadPlayerPreferences,
  savePlayerPreferences,
} from '$lib/components/VideoPlayer/preferences';
import {
  getPlaybackProgress,
  getStreamingUrl,
} from '$lib/remote/library.remote';
import type { Face } from './face';
import { claim, release } from './now-playing.svelte';
import { type Frame, type PlaySpot, pipFit, pipStart } from './pip';
import { type Refusal, refusalOf, type Takes } from './refusal';

export type PlayKind = 'video' | 'audio';

/** What the player needs to show a piece, before its stream is read. */
export interface PlayablePiece {
  id: string;
  kind: PlayKind;
  title: string;
  /** The piece's own page: a tap on the small player opens it. */
  href: string;
  /** A still, as stored (the small player draws its own size). */
  poster: string | null;
  durationSeconds: number | null;
  /** The second line ("Video, 14 min"). */
  line: string;
  /**
   * What it takes where it is not open, for a refused play's words: a card
   * shows Watch only when it is open, so this is the fallback when that
   * changed (a lapsed membership, a signed-out session).
   */
  takes?: Takes;
}

export interface CaptionTrack {
  src: string;
  srclang: string;
  label: string;
  default?: boolean;
}

/** The signed stream, from the page's access load or a stream read. */
export interface PieceStream {
  src: string;
  waveformUrl: string | null;
  readyVariants: string[] | null;
  expiresAt: string | null;
  captions: CaptionTrack[];
  initialProgress: number;
  shaderPreset: string | null;
  /** The poster at the size the big player draws. */
  poster: string | null;
}

/** The piece's page, drawing the player in place. */
export interface Stage {
  piece: PlayablePiece;
  stream: PieceStream;
  el: HTMLElement;
  cinema?: boolean;
  oncinemachange?: (cinema: boolean) => void;
  /**
   * The page leads on itself when it ends (a portal's inside has its own
   * finish): on it, nothing in Up next begins by itself.
   */
  leads?: boolean;
  /**
   * Up next where the page knows it (a portal's practice page: its next
   * practices, not its readings). Taken when the page's piece is loaded here.
   */
  queue?: PlayablePiece[];
  from?: string;
}

export type Sleep = 'off' | '15' | '30' | 'end';

/** How long the next one waits to begin, where the wait is drawn. */
export const NEXT_MS = 7000;

/** A host's hooks: what the layout's component does for the store. */
interface Host {
  /** The playing element, if mounted. */
  media(): HTMLMediaElement | null;
  /** Move the media box home (small), now, in this task. */
  home(): void;
  /**
   * Open the recording's immersive view (Codex-4mxee.10.6), from a press:
   * the player's own AudioPlayer opens it. False where it cannot.
   */
  immersive?(opener: HTMLElement): boolean;
}

class GlobalPlayer {
  /** What is in the player (playing, paused or loading). */
  piece = $state.raw<PlayablePiece | null>(null);
  stream = $state.raw<PieceStream | null>(null);
  /** The stream read for a press is under way. */
  loading = $state(false);
  /**
   * Whose film the element still has while the next one's address is read. It
   * stands still by then, and its place is kept under its own name.
   */
  held = $state.raw<PlayablePiece | null>(null);
  refusal = $state<Refusal | null>(null);
  /** It has played since it was loaded: leaving its page keeps it, small. */
  started = $state(false);
  paused = $state(true);
  /** Seconds, from the element's own events (timeupdate), never polled. */
  time = $state(0);
  duration = $state(0);
  /** The page drawing it in place, if any. */
  stage = $state.raw<Stage | null>(null);
  /** Where the small player was put: one place, or one for each kind (`frame.corners`). */
  #put = $state<Record<PlayKind | 'any', PlaySpot | null>>({
    video: null,
    audio: null,
    any: null,
  });
  /** Up next: what came after it where you pressed play. */
  queue = $state.raw<PlayablePiece[]>([]);
  /** Where Up next came from ("Watch", a row's name, a portal's). */
  from = $state('');
  rate = $state(1);
  sleep = $state<Sleep>('off');
  /** Up next is open. */
  upNext = $state(false);
  /** How loud, 0 to 1, and whether it is silent: from the element's own events. */
  volume = $state(1);
  muted = $state(false);
  /** It has been played to its end, and not begun again. */
  ended = $state(false);
  /** The sleep timer stopped it: after its minutes, or at the end of one. */
  slept = $state<'time' | 'end' | null>(null);
  /** The next in Up next, while it waits to begin by itself (`drawn`). */
  coming = $state.raw<PlayablePiece | null>(null);
  /** What the player says of itself where a look draws it (`bare`). */
  face = $state.raw<Face | null>(null);
  /**
   * A look draws the player (GlobalPlayer says). The next one then waits
   * NEXT_MS, with a way to stay, and Up next stands open beside what plays
   * until it is put away. Off, both are as they always have been.
   */
  drawn = false;
  /** There is a page of this app to go back to (GlobalPlayer notes it). */
  inApp = false;
  /** The frame it sits in (GlobalPlayer keeps it): a phone's, a dock to join. */
  frame = $state<Frame>({ narrow: true, docks: false });

  /**
   * A press asked for it, and nothing has closed it since. Its stream's
   * address read (`loading` over), the film itself still loads, or fails to:
   * the small player stays through both, and says so, rather than going.
   */
  #asked = $state(false);

  /**
   * The stages that stand, in the order they came. There can be two: on a
   * phone a card's piece rises in a sheet over another piece's page.
   */
  readonly #stages: HTMLElement[] = [];

  #host: Host | null = null;
  /** Play as soon as the element can (a press, or Up next playing on). */
  #wantPlay = false;
  /** Bumped per start, so a late stream read for an older press is dropped. */
  #ticket = 0;
  #sleepTimer: ReturnType<typeof setTimeout> | null = null;
  #comingTimer: ReturnType<typeof setTimeout> | null = null;
  #faceOf: PlayKind | null = null;

  /** The layout's player registers its hooks while mounted. */
  attach(host: Host): () => void {
    this.#host = host;
    return () => {
      if (this.#host === host) this.#host = null;
    };
  }

  /** The page shows the playing piece in place. */
  get big(): boolean {
    return (
      !!this.stage && !!this.piece && this.stage.piece.id === this.piece.id
    );
  }

  /** Something is in the player and not on its own page. */
  get small(): boolean {
    return (
      !!this.piece &&
      !this.big &&
      (this.#asked || this.started || this.loading || !!this.refusal)
    );
  }

  /** Where the small player sits on this screen (a kept spot, or its start). */
  get at(): PlaySpot | null {
    if (!this.piece) return null;
    return (
      pipFit(this.spot, this.frame) ?? pipStart(this.piece.kind, this.frame)
    );
  }

  /** Where the small player was put; null until it is moved. */
  get spot(): PlaySpot | null {
    return this.#put[this.#putFor];
  }
  set spot(at: PlaySpot | null) {
    this.#put[this.#putFor] = at;
  }

  /** Small, and in the dock: the frame draws it (NowPlaying). */
  get docked(): boolean {
    return this.small && this.at === 'dock' && this.frame.docks;
  }

  /**
   * Start a piece from a press (a card's Watch or Listen, a stage's Play, Up
   * next). MUST be called inside the tap, with no await before it: it mounts
   * the player and blesses its element there (iOS's play-after-a-tap rule).
   * `at` plays from that second instead of where it was left (the piece
   * page's Start again, Codex-4mxee.9.2).
   */
  start(
    piece: PlayablePiece,
    opts: {
      stream?: PieceStream;
      queue?: PlayablePiece[];
      from?: string;
      at?: number;
    } = {}
  ): void {
    const ticket = ++this.#ticket;
    const has = this.held ?? this.piece;
    const same = has?.id === piece.id && !!this.stream;
    if (opts.queue) {
      this.queue = opts.queue.filter((p) => p.id !== piece.id);
      this.from = opts.from ?? '';
    }
    this.refusal = null;
    if (!this.drawn) this.upNext = false;
    this.slept = null;
    this.ended = false;
    this.stay();
    this.#asked = true;
    if (same) {
      // Already loaded: play it, in the tap.
      this.#wantPlay = false;
      const el = this.#host?.media();
      if (this.held) {
        // Asked for again before the other one was there.
        this.piece = piece;
        this.held = null;
        this.loading = false;
        this.time = el?.currentTime ?? 0;
        this.duration = el?.duration || (piece.durationSeconds ?? 0);
      }
      if (el && opts.at !== undefined) el.currentTime = opts.at;
      void el?.play().catch(() => {});
      return;
    }
    this.#clearSleep(true);
    this.piece = piece;
    this.started = false;
    this.time = 0;
    this.duration = piece.durationSeconds ?? 0;
    this.#wantPlay = true;
    if (opts.stream) {
      this.stream =
        opts.at === undefined
          ? opts.stream
          : { ...opts.stream, initialProgress: opts.at };
      this.held = null;
      this.loading = false;
      flushSync();
      this.#bless();
      return;
    }
    // Keep the element mounted (same kind) while the stream is read, so its
    // blessing carries over; a new kind mounts its player now, in the tap.
    this.loading = true;
    if (this.stream?.src && this.#kindMounted(piece.kind)) {
      this.held = has;
      const el = this.#host?.media();
      // One that plays has its blessing, and is not heard under this one's name.
      if (el && !el.paused) el.pause();
      else this.#bless();
    } else {
      this.held = null;
      this.stream = null;
      flushSync();
      this.#bless();
    }
    void this.#read(piece, ticket);
  }

  /** The page's stage, presented (mounted, or its stream re-signed). */
  present(stage: Stage): void {
    if (!this.#stages.includes(stage.el)) this.#stages.push(stage.el);
    // The one in front has an idle player: a sheet's, whichever came first,
    // else the newest. The other waits, and presents again as that one goes.
    // Each would take the player from the other, and wake it with that, for ever.
    const front =
      this.#stages.filter((el) => el.closest('[data-piece-peek]')).at(-1) ??
      this.#stages.at(-1);
    if (front !== stage.el && this.piece?.id !== stage.piece.id) return;
    const holds =
      this.piece &&
      this.piece.id !== stage.piece.id &&
      (this.started || this.loading || (this.#asked && !this.refusal));
    if (holds) {
      // Another piece holds the player: it carries on small, and the page
      // offers its own Play (PlayerStage), never a second player.
      if (this.stage?.el === stage.el) this.stage = null;
      return;
    }
    if (this.piece?.id !== stage.piece.id) {
      // Nothing playing: the page's piece loads into the player, paused,
      // and the player stands on the page as the page's own did.
      this.#clearSleep(true);
      this.stay();
      this.slept = null;
      this.ended = false;
      this.piece = stage.piece;
      this.#asked = false;
      this.started = false;
      this.paused = true;
      this.time = 0;
      this.duration = stage.piece.durationSeconds ?? 0;
      this.queue = stage.queue ?? [];
      this.from = stage.from ?? '';
      this.#wantPlay = false;
      this.refusal = null;
    }
    // The same piece: a re-signed stream replaces the old (the players leave
    // a live stream alone and only rebuild an errored one).
    if (this.stream?.src !== stage.stream.src || !this.stream)
      this.stream = stage.stream;
    // Played on to a practice whose page knows what follows: its next ones.
    if (stage.queue && this.queue.length === 0) {
      this.queue = stage.queue;
      this.from = stage.from ?? this.from;
    }
    this.held = null;
    this.loading = false;
    this.stage = stage;
  }

  /**
   * The page's stage is going (its teardown, so its element may already be
   * out of the document). Move the media home in this same task, so it never
   * pauses; then a piece that never started goes with its page.
   */
  withdraw(el: HTMLElement): void {
    const at = this.#stages.indexOf(el);
    if (at >= 0) this.#stages.splice(at, 1);
    if (this.stage?.el !== el) return;
    this.#host?.home();
    this.stage = null;
    if (!this.started && !this.loading) this.close();
  }

  /** Stop: the player goes, and stays gone until the next press. */
  close(): void {
    this.#ticket++;
    const el = this.#host?.media();
    if (el) {
      el.pause();
      release(el);
    }
    this.#clearSleep(true);
    this.piece = null;
    this.stream = null;
    this.held = null;
    // A page still showing it presents itself again (PlayerStage's effect).
    this.stage = null;
    this.loading = false;
    this.refusal = null;
    this.#asked = false;
    this.started = false;
    this.paused = true;
    this.time = 0;
    this.duration = 0;
    this.queue = [];
    this.from = '';
    this.upNext = false;
    this.slept = null;
    this.ended = false;
    this.stay();
    this.#wantPlay = false;
  }

  toggle(): void {
    const el = this.#mine();
    if (!el) return;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  }

  /**
   * The recording playing opens its immersive view, full screen (prototype
   * H, kit/piece.js `data-pc="immersive"`; Codex-4mxee.10.6). Called inside
   * the press, so the page may go full screen. False where it cannot.
   */
  immersive(opener: HTMLElement): boolean {
    if (this.piece?.kind !== 'audio') return false;
    return this.#host?.immersive?.(opener) ?? false;
  }

  /** Back or forward, in seconds (15, as H's player). */
  skip(by: number): void {
    const el = this.#mine();
    if (!el) return;
    const end = Number.isFinite(el.duration)
      ? el.duration
      : Number.POSITIVE_INFINITY;
    el.currentTime = Math.max(0, Math.min(end, el.currentTime + by));
  }

  /** To a second of it, playing or not. */
  seek(to: number): void {
    const el = this.#mine();
    if (!el || !Number.isFinite(to)) return;
    const end = Number.isFinite(el.duration) ? el.duration : to;
    el.currentTime = Math.max(0, Math.min(end, to));
    // Shown at once: paused, the element says so only when it has the frame.
    this.time = el.currentTime;
  }

  /** How loud, 0 to 1. Asked for, it is heard: silence ends. */
  setVolume(volume: number): void {
    const el = this.#host?.media();
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = this.volume === 0;
    if (el) {
      el.volume = this.volume;
      el.muted = this.muted;
    }
    savePlayerPreferences({ volume: this.volume, muted: this.muted });
  }

  /** Silent, and back to what it was; from nothing, to half. */
  toggleSound(): void {
    if (this.volume === 0) {
      this.setVolume(0.5);
      return;
    }
    const el = this.#host?.media();
    this.muted = !this.muted;
    if (el) el.muted = this.muted;
    savePlayerPreferences({ muted: this.muted });
  }

  setRate(rate: number): void {
    const el = this.#host?.media();
    this.rate = rate;
    // The players save it as the preference on the element's ratechange.
    if (el) el.playbackRate = rate;
  }

  /** The sleep timer: one timeout, cleared on pause and on close. */
  setSleep(sleep: Sleep): void {
    this.#clearSleep(false);
    this.sleep = sleep;
    this.#armSleep();
  }

  /**
   * Play next, from a piece's page (Codex-4mxee.9.2; prototype H): with
   * another piece playing, this one goes to the front of Up next, once. With
   * nothing playing it queues nothing and answers false: the page plays it.
   */
  queueNext(piece: PlayablePiece): boolean {
    const playing =
      !!this.piece &&
      this.piece.id !== piece.id &&
      (this.started || this.loading);
    if (!playing) return false;
    this.queue = [piece, ...this.queue.filter((p) => p.id !== piece.id)];
    return true;
  }

  /** What is left of its 15 or 30 minutes, in seconds; null without them. */
  get sleepLeft(): number | null {
    if (this.sleep !== '15' && this.sleep !== '30') return null;
    // It goes down as the piece plays, so it is read again with its time.
    void this.time;
    const all = this.#sleepLeft || Number(this.sleep) * 60_000;
    const gone = this.#sleepTimer ? Date.now() - this.#sleepAt : 0;
    return Math.max(0, all - gone) / 1000;
  }

  /**
   * Jump to a piece in Up next: it plays, and what was before it goes. Drawn
   * by a look, a page showing what plays goes along, as when it plays on.
   */
  jump(id: string): void {
    const at = this.queue.findIndex((p) => p.id === id);
    if (at < 0) return;
    const next = this.queue[at];
    this.queue = this.queue.slice(at + 1);
    this.#play(next, this.drawn && this.big);
  }

  /** One up in Up next. */
  up(id: string): void {
    const at = this.queue.findIndex((p) => p.id === id);
    if (at < 1) return;
    const list = [...this.queue];
    [list[at - 1], list[at]] = [list[at], list[at - 1]];
    this.#requeue(list);
  }

  /**
   * Out of Up next. Returns how to put it back where it was: never twice,
   * and not once it plays.
   */
  take(id: string): () => void {
    const at = this.queue.findIndex((p) => p.id === id);
    if (at < 0) return () => {};
    const out = this.queue[at];
    this.#requeue(this.queue.filter((p) => p.id !== id));
    return () => {
      if (this.piece?.id === id || this.queue.some((p) => p.id === id)) return;
      const list = [...this.queue];
      list.splice(at, 0, out);
      this.#requeue(list);
    };
  }

  /** Stay here: the next one does not begin by itself. */
  stay(): void {
    if (this.#comingTimer) clearTimeout(this.#comingTimer);
    this.#comingTimer = null;
    this.coming = null;
  }

  /** The next in Up next, now. On its own page, the page goes with it. */
  goOn(): void {
    const next = this.queue[0];
    this.stay();
    if (!next) return;
    this.queue = this.queue.slice(1);
    // As YouTube's autoplay does.
    this.#play(next, this.big);
  }

  // ── The element's own events (GlobalPlayer listens in the capture phase) ──

  // While it has the last one's film (`held`), what the element says is of that one.
  onPlay(el: HTMLMediaElement): void {
    if (this.held) return;
    claim(el);
    this.stay();
    this.slept = null;
    this.ended = false;
    this.started = true;
    this.paused = false;
    this.#armSleep();
  }

  onPause(): void {
    if (this.held) return;
    this.paused = true;
    // A pause stops the clock; play arms it again with what is left.
    this.#pauseSleep();
  }

  onTime(el: HTMLMediaElement): void {
    if (this.held) return;
    this.time = el.currentTime;
    if (Number.isFinite(el.duration) && el.duration > 0)
      this.duration = el.duration;
  }

  onRate(el: HTMLMediaElement): void {
    this.rate = el.playbackRate;
  }

  onVolume(el: HTMLMediaElement): void {
    this.volume = el.volume;
    this.muted = el.muted;
  }

  /** A player drawn by a look came (what it says of itself), or went. */
  onFace(kind: PlayKind, face: Face | null): void {
    // One going after the other has come does not take its place.
    if (!face && this.#faceOf !== kind) return;
    this.#faceOf = face ? kind : null;
    this.face = face;
    if (!face) return;
    const { volume, muted } = loadPlayerPreferences();
    this.volume = volume;
    this.muted = muted;
  }

  /**
   * It can play now: a press that asked plays it. While its address is still
   * being read it is the one before that says so (its line was moved).
   */
  onReady(el: HTMLMediaElement): void {
    if (!this.#wantPlay || this.loading) return;
    this.#wantPlay = false;
    void el.play().catch(() => {
      // Refused (a tap that did not reach it): it waits, paused, for Play.
      this.paused = true;
    });
  }

  /** At the end: the next in Up next, unless the sleep timer says stop. */
  onEnded(): void {
    this.ended = true;
    if (this.sleep === 'end') {
      this.#clearSleep(true);
      this.slept = 'end';
      return;
    }
    if (this.big && this.stage?.leads) return;
    if (this.drawn) this.#come();
    else this.goOn();
  }

  // ── Inside ──

  get #putFor(): PlayKind | 'any' {
    return (this.frame.corners && this.piece?.kind) || 'any';
  }

  /** The next one plays; `along`, the page goes to its page. */
  #play(next: PlayablePiece, along: boolean): void {
    this.start(next);
    if (along && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('player:follow', { detail: next.href })
      );
    }
  }

  /** The first in Up next is about to begin, if there is one. */
  #come(): void {
    this.stay();
    const next = this.queue[0];
    if (!next) return;
    this.coming = next;
    this.#comingTimer = setTimeout(() => this.goOn(), NEXT_MS);
  }

  /** Up next, changed by hand: another first one has its own wait. */
  #requeue(list: PlayablePiece[]): void {
    this.queue = list;
    if (this.coming && this.coming.id !== list[0]?.id) this.#come();
  }

  /** The element, once it has the film of what is in the player. */
  #mine(): HTMLMediaElement | null {
    return this.held ? null : (this.#host?.media() ?? null);
  }

  #kindMounted(kind: PlayKind): boolean {
    const el = this.#host?.media();
    return (
      !!el &&
      (kind === 'video'
        ? el instanceof HTMLVideoElement
        : !(el instanceof HTMLVideoElement))
    );
  }

  /**
   * Inside the tap: play-and-pause the element, which lifts WebKit's
   * gesture restriction on it for good. The pending play is then superseded
   * by the stream's own (or rejected, harmlessly).
   *
   * One that ended has played, so it has that already, and `play()` would
   * take it back to its start: it was heard again under the next one's name.
   */
  #bless(): void {
    const el = this.#host?.media();
    if (!el || !el.paused || el.ended) return;
    const p = el.play();
    el.pause();
    p?.catch(() => {});
  }

  async #read(piece: PlayablePiece, ticket: number): Promise<void> {
    try {
      const [stream, progress] = await Promise.all([
        getStreamingUrl(piece.id),
        getPlaybackProgress(piece.id).catch(() => null),
      ]);
      if (ticket !== this.#ticket) return;
      if (!stream?.streamingUrl) throw new Error('no-stream');
      const at = progress && !progress.completed ? progress.positionSeconds : 0;
      this.stream = {
        src: stream.streamingUrl,
        waveformUrl: stream.waveformUrl ?? null,
        readyVariants:
          (stream as { readyVariants?: string[] | null }).readyVariants ?? null,
        expiresAt: stream.expiresAt ?? null,
        captions: [],
        initialProgress: at,
        shaderPreset: null,
        poster: piece.poster,
      };
      this.held = null;
      this.loading = false;
    } catch (err) {
      if (ticket !== this.#ticket) return;
      this.loading = false;
      this.#wantPlay = false;
      this.stream = null;
      this.held = null;
      this.refusal = refusalOf(err, piece.takes ?? null);
    }
  }

  #sleepLeft = 0;
  #sleepAt = 0;

  #armSleep(): void {
    if (this.sleep !== '15' && this.sleep !== '30') return;
    if (this.paused || this.#sleepTimer) return;
    if (!this.#sleepLeft) this.#sleepLeft = Number(this.sleep) * 60_000;
    this.#sleepAt = Date.now();
    this.#sleepTimer = setTimeout(() => {
      this.#sleepTimer = null;
      this.#sleepLeft = 0;
      this.sleep = 'off';
      this.slept = 'time';
      this.#host?.media()?.pause();
    }, this.#sleepLeft);
  }

  #pauseSleep(): void {
    if (!this.#sleepTimer) return;
    clearTimeout(this.#sleepTimer);
    this.#sleepTimer = null;
    this.#sleepLeft = Math.max(
      1000,
      this.#sleepLeft - (Date.now() - this.#sleepAt)
    );
  }

  #clearSleep(off: boolean): void {
    if (this.#sleepTimer) clearTimeout(this.#sleepTimer);
    this.#sleepTimer = null;
    this.#sleepLeft = 0;
    if (off) this.sleep = 'off';
  }
}

export const player = new GlobalPlayer();

const HOST = Symbol('player-host');

/**
 * The org layout hosts the one player; its pages present stages to it.
 * `active` is read when a page asks: the same layout also holds the studio,
 * whose previews play their own.
 */
export function setPlayerHost(active: () => boolean): void {
  setContext(HOST, active);
}

/** Whether a layout above hosts the one player (else a page plays its own). */
export function hasPlayerHost(): boolean {
  return getContext<(() => boolean) | undefined>(HOST)?.() === true;
}
