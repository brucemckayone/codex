<!--
  @component GlobalPlayer

  The one player (Codex-4mxee.8.1, 8.2; prototype H, kit/player.js and
  kit/morph.js, pbar=float): mounted once in the org layout, so what plays
  carries on as you move about. See `global-player.svelte.ts` for the model.

  ONE MEDIA BOX. The app's own VideoPlayer or AudioPlayer sits in `box`. On
  the piece's page `box` is MOVED into the page's stage (PlayerStage), where
  the player shows whole, as it always has. Everywhere else it sits in
  `home`, inside the small player: a video is its picture, a recording a
  glass pill. One element plays; nothing is a copy.

  THE SMALL PLAYER (8.2) sits in a spot (`pip.ts`): a top corner, bottom
  right just above a phone's dock, or the dock itself, where it joins the
  frame (NowPlaying, drawn by the phone's dock and the desktop's action bar).
  Throw it and it flies to the spot the throw carries it to; the arrow keys
  move it; a tap on it opens the piece; let go over the stop mark and it
  stops. Reduced motion: it moves, it does not fly.

  A LOOK may draw it (`drawn.ts`): then what stands on it, the stop mark and
  Up next are the look's, in its own styles, and it can be drawn out of the
  dock and let go into it again. All that moves it is the same.

  Async mode: the players sit in an each of one keyed on the KIND, never an
  {#if}: a navigation can re-run an {#if} child with its value already null
  (prod froze, #724). Keyed on the kind, not the piece, so the same element
  carries every piece of its kind (its iOS gesture blessing with it) and the
  players swap pieces on it themselves (Codex-1g5lh.12).
-->
<script lang="ts">
  import { clock } from '$lib/utils/format';
  import { flushSync, onMount, tick } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
  import { page } from '$app/state';
  import { barShowsKinds } from '$lib/components/layout/ActionBar/action-bar';
  import { currentDockBanner, dockShowsBanner } from '$lib/components/layout/DockBanner';
  import { PauseIcon, PlayIcon, XIcon } from '$lib/components/ui/Icon';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { lessMotion } from '$lib/motion/less-motion.svelte';
  import { SPRINGS } from '$lib/motion/springs';
  import type { DrawnPlayer } from './drawn';
  import { player } from './global-player.svelte';
  import { refusalWord } from './refusal';
  import UpNextPanel from './UpNextPanel.svelte';
  import {
    nearestSpot,
    pipMove,
    pipSpots,
    project,
    spotWord,
    type Frame,
    type PlaySpot,
  } from './pip';

  interface Props {
    /** Someone inside the org: the frame's dock and action bar are there. */
    inside: boolean;
    /**
     * A piece's page lies over the frame (Codex-4mxee.9.1): a phone has no
     * dock to dock into, so the small player floats.
     */
    covered?: boolean;
    /**
     * A look draws the player: the film and the recording show no controls of
     * their own (`face.ts`). Fixed for the visit: changing it would stop what
     * plays.
     */
    bare?: boolean;
    /**
     * What the look draws of the small player and of what comes next. None on
     * a page the look does not draw: there today's stands round the same film.
     */
    drawn?: DrawnPlayer | null;
  }

  const { inside, covered = false, bare = false, drawn = null }: Props = $props();

  type VideoModule = typeof import('$lib/components/VideoPlayer/VideoPlayer.svelte').default;
  type AudioModule = typeof import('$lib/components/AudioPlayer').AudioPlayer;
  let Video = $state.raw<VideoModule | null>(null);
  let Audio = $state.raw<AudioModule | null>(null);
  /** The recording's player, for its immersive view (Codex-4mxee.10.6). */
  let audioPlayer = $state<{ openImmersive: (opener: HTMLElement | null) => boolean }>();

  /** The players are heavy; loaded once, before the first press needs one. */
  function loadPlayers(): void {
    if (!Video) {
      void import('$lib/components/VideoPlayer/VideoPlayer.svelte').then((mod) => {
        Video = mod.default;
      });
    }
    if (!Audio) {
      void import('$lib/components/AudioPlayer').then((mod) => {
        Audio = mod.AudioPlayer;
      });
    }
  }

  let home = $state<HTMLDivElement | null>(null);
  let box = $state<HTMLDivElement | null>(null);
  let shell = $state<HTMLDivElement | null>(null);

  const wide = new MediaQuery('(min-width: 64rem)');
  const reduce = new MediaQuery('(prefers-reduced-motion: reduce)');
  /** Asked for on the device, or here (`lessMotion`). */
  const still = $derived(reduce.current || lessMotion.on);
  const frame = $derived<Frame>({
    narrow: !wide.current,
    docks: inside && !(covered && !wide.current),
    corners: !!drawn,
  });

  /**
   * What the players draw: a snapshot, kept by each item until it goes. A film
   * and its own piece, never the next one's: a place is kept by its name.
   */
  const current = $derived.by(() => {
    const piece = player.held ?? player.piece;
    return piece && player.stream ? { kind: piece.kind, piece, stream: player.stream } : null;
  });

  // The store reads the frame for where the small player sits (and whether
  // the dock or the action bar draws it instead).
  $effect(() => {
    player.frame = frame;
  });
  $effect(() => {
    player.drawn = !!drawn;
  });

  /** Where the small player sits now. */
  const spot = $derived<PlaySpot | null>(player.at);
  const docked = $derived(player.docked);
  /** The small player floats (not on its page, not in the dock). */
  const floating = $derived(player.small && !docked);
  const pct = $derived(
    player.duration > 0 ? Math.min(100, (player.time / player.duration) * 100) : 0
  );
  const art = $derived(player.piece?.poster ?? null);

  // ── Moving the one media box ──────────────────────────────────────────────

  /** The box's box before a move, for the move's animation. */
  let leaving: DOMRect | null = null;

  /**
   * Move `box` into `target` in this task: never out of the document across
   * a frame, so a playing element keeps playing. `moveBefore()` (Chromium)
   * moves it without disconnecting it at all; elsewhere, or once the old
   * parent has already left the document, a plain append.
   */
  function moveInto(target: HTMLElement): void {
    if (!box || box.parentElement === target) return;
    const from = leaving ?? (box.isConnected ? box.getBoundingClientRect() : null);
    leaving = null;
    const atomic = 'moveBefore' in target && box.isConnected && target.isConnected;
    if (atomic) {
      try {
        (target as HTMLElement & { moveBefore(n: Node, c: Node | null): void }).moveBefore(box, null);
      } catch {
        target.appendChild(box);
      }
    } else target.appendChild(box);
    if (from && from.width > 0) flyFrom(box, from);
  }

  /**
   * Grow or shrink into the new place: the travel spring, or no move at all.
   * `whole`: into a place of another shape, it keeps its own.
   */
  function flyFrom(el: Element, from: DOMRect, whole = false): void {
    if (still || typeof el.animate !== 'function') return;
    const to = el.getBoundingClientRect();
    if (!to.width || !to.height) return;
    const sx = from.width / to.width;
    const sy = whole ? sx : from.height / to.height;
    const dx = from.left - to.left;
    const dy = from.top + from.height / 2 - to.top - (to.height * sy) / 2;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01) return;
    el.animate(
      [
        { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      { duration: SPRINGS.travel.duration, easing: `linear(${SPRINGS.travel.points.join(', ')})` }
    );
  }

  // The stage shows it big; everywhere else it is home (small, or hidden).
  $effect(() => {
    const stage = player.big ? player.stage : null;
    if (!box || !home) return;
    moveInto(stage ? stage.el : home);
  });

  // A page pulled down goes back, when there is a page of this app to go to.
  afterNavigate((nav) => {
    if (nav.from) player.inApp = true;
  });

  // Leaving the playing piece's page: where it was, so it shrinks from there.
  beforeNavigate(() => {
    if (player.big && box?.isConnected) leaving = box.getBoundingClientRect();
  });

  // ── The element's own events, caught on the way down to it ───────────────

  onMount(() => {
    const detach = player.attach({
      media: () => box?.querySelector<HTMLMediaElement>('video, audio') ?? null,
      immersive: (opener) => audioPlayer?.openImmersive(opener) ?? false,
      home: () => {
        if (home) moveInto(home);
      },
    });
    const media = (e: Event) => e.target instanceof HTMLMediaElement ? e.target : null;
    const on: Record<string, (el: HTMLMediaElement) => void> = {
      play: (el) => player.onPlay(el),
      pause: () => player.onPause(),
      timeupdate: (el) => player.onTime(el),
      durationchange: (el) => player.onTime(el),
      ratechange: (el) => player.onRate(el),
      volumechange: (el) => player.onVolume(el),
      canplay: (el) => player.onReady(el),
      ended: () => player.onEnded(),
    };
    const handlers = Object.entries(on).map(([type, fn]) => {
      const h = (e: Event) => {
        const el = media(e);
        if (el) fn(el);
      };
      // Media events do not bubble, but every event crosses the capture phase.
      box?.addEventListener(type, h, true);
      return [type, h] as const;
    });
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500));
    idle(() => loadPlayers());
    // Up next on its own page: the page goes with it.
    const follow = (e: Event) => {
      const href = (e as CustomEvent<string>).detail;
      if (href) void goto(href, { replaceState: true, noScroll: false });
    };
    window.addEventListener('player:follow', follow);
    return () => {
      detach();
      for (const [type, h] of handlers) box?.removeEventListener(type, h, true);
      window.removeEventListener('player:follow', follow);
    };
  });

  /* A phone's dock slot holds Watch, Listen and Read (a kind view) or a
     banner: bottom right, just above the dock, sits above that slot too
     (prototype H, kit/morph.css's `[data-acc]` rule). */
  const slotTaken = $derived(
    inside &&
      frame.narrow &&
      (barShowsKinds(page.url.pathname) || (dockShowsBanner() && !!currentDockBanner()))
  );

  // Up next opens from the action bar's Now playing: only while it is there.
  // Drawn by a look, from wherever what plays is.
  const upNextOpen = $derived(!drawn && player.upNext && docked && !frame.narrow);
  $effect(() => {
    if (!drawn && player.upNext && !(docked && !frame.narrow)) player.upNext = false;
  });

  // A press needs its player now, not after an idle callback.
  $effect(() => {
    if (player.piece) loadPlayers();
  });

  // ── Throwing it about (8.2) ───────────────────────────────────────────────

  let drag = $state<{ id: number; x0: number; y0: number; moved: boolean } | null>(null);
  let dx = $state(0);
  let dy = $state(0);
  let overBin = $state(false);
  let bin = $state<HTMLElement | null>(null);
  /** Letting go here puts it in the dock (drawn by a look; else a throw does). */
  let overDock = $state(false);
  let dock: DOMRect | null = null;
  let swallowClick = 0;
  const samples: { x: number; y: number; t: number }[] = [];

  function velocity(now: number): { x: number; y: number } {
    const recent = samples.filter((s) => now - s.t < 100);
    if (recent.length < 2) return { x: 0, y: 0 };
    const a = recent[0];
    const b = recent[recent.length - 1];
    const dt = Math.max(1, b.t - a.t) / 1000;
    return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
  }

  /** In the dock the frame draws it: held there, it comes out (`comeOut`). */
  const inDock = (e: Event) =>
    !!drawn && docked && e.target instanceof Element && !!e.target.closest('[data-now-playing]');

  function onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as Element).closest('[data-pl-ctl]')) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
    samples.length = 0;
    samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  }

  /** Out of the dock: the small player is under the finger from here on. */
  function comeOut(e: PointerEvent) {
    if (!drag || !shell) return;
    player.spot = 'br';
    flushSync();
    const at = shell.getBoundingClientRect();
    drag.x0 = at.left + at.width / 2;
    drag.y0 = at.top + at.height / 2;
    if (!still) shell.animate?.([{ scale: 0.4 }, { scale: 1 }], { duration: 180, easing: 'ease-out' });
  }

  function onPointerMove(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return;
      drag.moved = true;
      try {
        // Before the dock's row goes: what a finger holds must not leave the page.
        shell?.setPointerCapture(e.pointerId);
      } catch {
        // The pointer went; pointerup ends the drag anyway.
      }
      dock = drawn && frame.docks ? drawn.dock() : null;
      if (docked) comeOut(e);
    }
    const mx = e.clientX - drag.x0;
    const my = e.clientY - drag.y0;
    e.preventDefault();
    samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (samples.length > 12) samples.shift();
    dx = mx;
    dy = my;
    if (bin) {
      const r = bin.getBoundingClientRect();
      overBin = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width / 2 + 20;
    }
    // A little above it counts too; wherever it is let go under that is in it.
    overDock =
      !!dock && !overBin && e.clientX > dock.left - 12 && e.clientX < dock.right + 12 && e.clientY > dock.top - 14;
  }

  /** Let go over the mark: it goes into it, and stops. */
  async function stopIt() {
    if (!drawn) return player.close();
    if (shell && bin && !still && shell.animate) {
      const from = shell.getBoundingClientRect();
      const to = bin.getBoundingClientRect();
      const x = dx + to.left + to.width / 2 - from.left - from.width / 2;
      const y = dy + to.top + to.height / 2 - from.top - from.height / 2;
      await shell
        .animate([{}, { translate: `${x}px ${y}px`, scale: 0.1, opacity: 0 }], { duration: 200, easing: 'ease-in', fill: 'forwards' })
        .finished.then((all) => all.cancel())
        .catch(() => {});
    }
    drawn.stop();
  }

  async function onPointerUp(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    const was = drag;
    if (was.moved) swallowClick = performance.now() + 450;
    if (was.moved && overBin && e.type === 'pointerup') {
      // It stays where it was let go until the mark has it; no finger holds it.
      was.id = -1;
      await stopIt();
      if (drag === was) drag = null;
      overBin = false;
      dx = dy = 0;
      return;
    }
    drag = null;
    if (!was.moved) return;
    const into = overDock && e.type === 'pointerup';
    overBin = overDock = false;
    const from = shell?.getBoundingClientRect();
    const v = velocity(e.timeStamp);
    const spots = pipSpots(frame);
    const next = into
      ? 'dock'
      : from
      ? nearestSpot(
          from.left + from.width / 2 + project(v.x),
          from.top + from.height / 2 + project(v.y),
          window.innerWidth,
          window.innerHeight,
          spots
        )
      : (spot ?? 'br');
    dx = dy = 0;
    player.spot = next;
    await tick();
    if (from) settle(next, from);
  }

  /** From where it was let go, or stood, to its new place. */
  function settle(next: PlaySpot, from: DOMRect) {
    if (next !== 'dock' || !frame.docks) {
      if (shell) flyFrom(shell, from);
      return;
    }
    // Into the dock's own picture of it.
    const there = drawn && document.querySelector('[data-now-playing] [data-pl-pic]');
    if (there) flyFrom(there, from, true);
  }

  function swallow(e: MouseEvent) {
    if (performance.now() < swallowClick) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  /** The arrow keys move it between the spots; the words say where. */
  let said = $state('');
  async function onKey(e: KeyboardEvent) {
    if (!/^Arrow(Up|Down|Left|Right)$/.test(e.key) || !spot) return;
    const next = pipMove(spot, e.key, pipSpots(frame));
    if (next === spot) return;
    e.preventDefault();
    const from = shell?.getBoundingClientRect();
    player.spot = next;
    said = `Moved ${spotWord(next)}.`;
    await tick();
    if (next === 'dock' && frame.docks) {
      document.querySelector<HTMLElement>('[data-now-playing] [data-pl="open"]')?.focus();
    }
    if (from) settle(next, from);
  }

  function open() {
    if (!player.piece) return;
    void goto(player.piece.href);
  }

  const title = $derived(player.piece?.title ?? '');
</script>

<!-- A press on the small player is followed on the window: the first move
     of a quick throw can leave it before the drag has begun (capturing the
     pointer at the press would take a tap's click away from its button). -->
<svelte:window
  onpointerdown={(e) => inDock(e) && onPointerDown(e)}
  onclickcapture={(e) => inDock(e) && swallow(e)}
  onpointermove={onPointerMove}
  onpointerup={onPointerUp}
  onpointercancel={onPointerUp}
/>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={shell}
  class={drawn ? 'small-player in-dark' : 'gp'}
  role="region"
  aria-label="Now playing"
  data-player
  data-show={floating ? '' : undefined}
  data-docked={docked ? '' : undefined}
  data-kind={player.piece?.kind}
  data-spot={spot ?? undefined}
  data-drag={drag?.moved ? '' : undefined}
  data-narrow={frame.narrow ? '' : undefined}
  data-slot={slotTaken ? '' : undefined}
  data-inside={inside ? '' : undefined}
  data-over={drag?.moved ? (overBin ? 'bin' : overDock ? 'dock' : undefined) : undefined}
  style:translate={drag?.moved ? `${dx}px ${dy}px` : undefined}
  onpointerdown={onPointerDown}
  onclickcapture={swallow}
  onkeydown={onKey}
>
  <!-- The media's home while small: the picture of a video. -->
  <div class={drawn ? 'small__home ink-edge' : 'gp__home'} bind:this={home}>
    <div class="gp__media" bind:this={box}>
      {#each current ? [current] : [] as cur (cur.kind)}
        {#if cur.kind === 'video' && Video}
          <Video
            src={cur.stream.src}
            contentId={cur.piece.id}
            contentTitle={cur.piece.title}
            initialProgress={cur.stream.initialProgress}
            poster={cur.stream.poster ?? undefined}
            captions={cur.stream.captions}
            expiresAt={cur.stream.expiresAt}
            readyVariants={cur.stream.readyVariants}
            cinemaMode={player.stage?.cinema ?? false}
            oncinemachange={(v) => player.stage?.oncinemachange?.(v)}
            {bare}
            onface={(face) => player.onFace('video', face)}
          />
        {:else if cur.kind === 'audio' && Audio}
          <Audio
            bind:this={audioPlayer}
            src={cur.stream.src}
            contentId={cur.piece.id}
            initialProgress={cur.stream.initialProgress}
            waveformUrl={cur.stream.waveformUrl}
            poster={cur.stream.poster}
            title={cur.piece.title}
            shaderPreset={cur.stream.shaderPreset}
            expiresAt={cur.stream.expiresAt}
            mini={false}
            immersiveButton={false}
            {bare}
            onface={(face) => player.onFace('audio', face)}
          />
        {/if}
      {/each}
    </div>
  </div>

  {#each player.piece ? [player.piece] : [] as piece (piece.id)}
    {#if drawn}
      <drawn.Tile {piece} />
    {:else}
      {#if piece.kind === 'video'}
        <button
          type="button"
          class="gp__open gp__open--pic"
          aria-label="Open {piece.title}. Arrow keys move it."
          onclick={open}
        ></button>
      {:else}
        {#if art}
          <img class="gp__art" src={getThumbnailUrl(art, 'sm')} alt="" />
        {:else}
          <span class="gp__art" data-blank></span>
        {/if}
      {/if}
      <button
        type="button"
        class="gp__words"
        aria-label={piece.kind === 'video' ? undefined : `Open ${piece.title}. Arrow keys move it.`}
        aria-hidden={piece.kind === 'video' ? 'true' : undefined}
        tabindex={piece.kind === 'video' ? -1 : undefined}
        onclick={open}
      >
        <b>{title}</b>
        <span>
          {#if player.refusal}{refusalWord(player.refusal)}{:else if player.loading}Loading…{:else}{piece.line}{/if}
        </span>
      </button>
      <span class="gp__time" aria-hidden="true">{clock(Math.round(player.time))} of {clock(Math.round(player.duration))}</span>
      <button
        type="button"
        class="gp__btn gp__toggle"
        data-pl-ctl
        data-pl="toggle"
        aria-label={player.paused ? 'Play' : 'Pause'}
        onclick={() => player.toggle()}
      >
        {#if player.paused}<PlayIcon fill="currentColor" />{:else}<PauseIcon fill="currentColor" />{/if}
      </button>
      <button
        type="button"
        class="gp__btn gp__stop"
        data-pl-ctl
        data-pl="stop"
        aria-label="Stop"
        onclick={() => player.close()}
      >
        <XIcon />
      </button>
      <i class="gp__line" aria-hidden="true"><b style:inline-size="{pct}%"></b></i>
    {/if}
  {/each}
  {#if drawn && overDock}<p class="small__let">{drawn.letIn()}</p>{/if}
  <p class="gp__said" aria-live="polite">{said}</p>
</div>

{#if upNextOpen}
  <UpNextPanel />
{/if}
{#if drawn}<drawn.Next />{/if}

<!-- The stop mark, while you hold it. -->
{#if drawn}
  {#if drag?.moved}<drawn.Bin hot={overBin} bind:el={bin} />{/if}
{:else}
  <div class="gp-bin" hidden={!drag?.moved} data-hot={overBin ? '' : undefined} aria-hidden="true">
    <span bind:this={bin}><XIcon /></span>
    <b>Let go to stop</b>
  </div>
{/if}

<style>
  /* Hidden until it has something to show small; the home stays in the
     document so the media box can always come back to it. */
  .gp {
    --gp-dock: calc(var(--space-5) + var(--space-14) + env(safe-area-inset-bottom, 0px));
    position: fixed;
    z-index: var(--z-fixed);
    inset-inline: auto var(--space-4);
    inset-block: auto calc(var(--gp-dock) + var(--space-2));
    inline-size: 0;
    block-size: 0;
    overflow: clip;
    visibility: hidden;
    pointer-events: none;
  }

  .gp[data-show] {
    display: grid;
    align-items: center;
    gap: var(--space-2);
    grid-template-columns: var(--space-10) minmax(0, 1fr) auto auto;
    inline-size: min(17rem, calc(100% - 2 * var(--space-4)));
    block-size: auto;
    padding: var(--space-1);
    border-radius: var(--radius-full);
    visibility: visible;
    pointer-events: auto;
    touch-action: none;
    cursor: grab;
    /* The frame's glass (tokens/materials.css .frame-glass), the dock's 88%. */
    --_g: color-mix(
      in oklab,
      var(--color-background) 72%,
      oklch(from var(--color-background) clamp(0, (l - 0.6) * 1000, 1) 0 0)
    );
    background:
      linear-gradient(to bottom, oklch(from var(--_g) calc(l + 0.25) c h / 0.16), transparent 55%),
      color-mix(in oklab, var(--_g) 88%, transparent);
    backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    -webkit-backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    box-shadow:
      0 0 0 var(--border-width) color-mix(in oklab, var(--color-text) 12%, transparent),
      inset 0 var(--border-width) 0 oklch(from var(--_g) calc(l + 0.35) calc(c * 0.5) h / 0.55),
      var(--shadow-lg);
  }

  .gp[data-drag] {
    cursor: grabbing;
    scale: 1.04;
    z-index: calc(var(--z-fixed) + 3);
  }

  .gp[data-spot='br'][data-slot] {
    inset-block-end: calc(var(--gp-dock) + var(--space-2) + var(--space-12) + var(--space-2));
  }

  /* The spots: a phone's, under its top bar and above its dock. */
  .gp[data-spot='tl'],
  .gp[data-spot='tr'] {
    inset-block: calc(var(--frame-top-h, var(--space-14)) + var(--space-2) + env(safe-area-inset-top, 0px)) auto;
  }

  .gp[data-spot='tl'],
  .gp[data-spot='bl'] {
    inset-inline: var(--space-4) auto;
  }

  /* The media's home: a recording's element has nothing to show. */
  .gp__home {
    display: none;
  }

  /* A video small: its picture, with play, stop and a line along its foot.
     A phone's is the picture alone (no glass round it). */
  .gp[data-show][data-kind='video'] {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
    inline-size: 11rem;
    padding: 0;
    border-radius: var(--radius-lg);
    background: none;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    box-shadow: var(--shadow-lg);
  }

  .gp[data-show][data-kind='video'] .gp__home {
    display: block;
    grid-area: 1 / 1;
    aspect-ratio: 16 / 9;
    overflow: clip;
    pointer-events: none;
  }

  /* Small, the player's own chrome steps away: the picture alone. */
  .gp__home :global(.video-player-wrapper) {
    block-size: 100%;
    border-radius: 0;
  }

  .gp__home :global(:is(.video-player-controls-container, .video-player-play-overlay, .video-player-tap-zone, .video-player-loading)) {
    display: none;
  }

  .gp__home :global(video) {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .gp__open--pic {
    grid-area: 1 / 1;
    align-self: stretch;
    padding: 0;
    border: 0;
    background: linear-gradient(to top, color-mix(in oklab, black 55%, transparent), transparent 55%);
    cursor: inherit;
  }

  .gp[data-kind='video'] .gp__toggle,
  .gp[data-kind='video'] .gp__stop {
    grid-area: 1 / 1;
    z-index: 1;
    color: white;
    background: color-mix(in oklab, black 35%, transparent);
  }

  .gp[data-kind='video'] .gp__toggle {
    align-self: end;
    justify-self: start;
    margin: var(--space-2);
  }

  .gp[data-kind='video'] .gp__stop {
    align-self: start;
    justify-self: end;
    margin: var(--space-2);
  }

  .gp[data-kind='video'] .gp__words,
  .gp[data-kind='video'] .gp__time {
    display: none;
  }

  .gp__art {
    display: block;
    inline-size: var(--space-10);
    block-size: var(--space-10);
    border-radius: var(--radius-full);
    object-fit: cover;
    background: var(--color-surface-secondary);
  }

  .gp__words {
    display: grid;
    min-inline-size: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    text-align: start;
    line-height: var(--leading-tight);
    cursor: inherit;
  }

  .gp__words b,
  .gp__words span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .gp__words b {
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
  }

  .gp__words span {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .gp__time {
    display: none;
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .gp__btn {
    display: grid;
    place-items: center;
    inline-size: var(--space-10);
    block-size: var(--space-10);
    padding: 0;
    border: 0;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text);
    cursor: pointer;
  }

  .gp__btn :global(svg) {
    inline-size: var(--space-5);
    block-size: var(--space-5);
  }

  .gp__line {
    position: absolute;
    inset-inline: var(--space-6);
    inset-block-end: 0;
    block-size: 2px;
    background: color-mix(in oklab, var(--color-text) 14%, transparent);
  }

  .gp[data-kind='video'] .gp__line {
    position: relative;
    grid-area: 1 / 1;
    align-self: end;
    inset: auto;
    z-index: 1;
  }

  .gp__line b {
    display: block;
    block-size: 100%;
    background: var(--color-interactive);
  }

  :is(.gp__btn, .gp__words, .gp__open):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: 2px;
  }

  .gp__open--pic:focus-visible {
    outline-offset: -3px;
  }

  .gp__said {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    margin: 0;
  }

  /* ── 1024 and up: the corners of the page column ── */
  @media (--breakpoint-lg) {
    .gp {
      inset-block-end: var(--space-6);
      inset-inline-end: var(--space-6);
    }

    .gp[data-show] {
      inline-size: 22rem;
      grid-template-columns: var(--space-10) minmax(0, 1fr) auto auto auto;
      padding: var(--space-2);
      border-radius: var(--radius-lg);
    }

    .gp[data-show] .gp__time {
      display: block;
    }

    /* A desktop's video keeps the glass, its words under the picture. */
    .gp[data-show][data-kind='video'] {
      inline-size: 22rem;
      background:
        linear-gradient(to bottom, oklch(from var(--_g) calc(l + 0.25) c h / 0.16), transparent 55%),
        color-mix(in oklab, var(--_g) 88%, transparent);
      backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
      -webkit-backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    }

    .gp[data-show][data-kind='video'] .gp__words {
      display: grid;
      padding: var(--space-2) var(--space-3);
    }

    .gp[data-show][data-kind='video'] .gp__time {
      display: none;
    }

    .gp[data-spot='tl'],
    .gp[data-spot='tr'] {
      inset-block: var(--space-6) auto;
    }

    .gp[data-spot='tl'],
    .gp[data-spot='bl'] {
      inset-inline: calc(var(--frame-sidebar, 0px) + var(--space-6)) auto;
    }
  }

  /* The stop mark. */
  .gp-bin {
    position: fixed;
    z-index: calc(var(--z-fixed) + 2);
    inset-inline: 0;
    margin-inline: auto;
    inline-size: max-content;
    inset-block-end: calc(var(--gp-dock, var(--space-20)) + var(--space-12) + var(--space-6));
    display: grid;
    justify-items: center;
    gap: var(--space-1);
    pointer-events: none;
    color: var(--color-text);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
  }

  .gp-bin[hidden] {
    display: none;
  }

  .gp-bin span {
    display: grid;
    place-items: center;
    inline-size: var(--space-14);
    block-size: var(--space-14);
    border-radius: var(--radius-full);
    background: color-mix(in oklab, var(--color-background) 86%, transparent);
    backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    -webkit-backdrop-filter: blur(var(--blur-xl)) saturate(1.8);
    box-shadow: var(--shadow-lg);
    transition:
      scale var(--duration-fast) var(--ease-out),
      background var(--duration-fast) var(--ease-out);
  }

  .gp-bin[data-hot] span {
    scale: 1.18;
    background: var(--color-error);
    color: var(--color-text-inverse, white);
  }

  @media (--breakpoint-lg) {
    .gp-bin {
      inset-block-end: var(--space-8);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .gp-bin span {
      transition: none;
    }
  }
</style>
