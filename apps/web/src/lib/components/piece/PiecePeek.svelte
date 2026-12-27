<!--
  @component PiecePeek

  A phone's peek of a piece's page (Codex-4mxee.9.1; prototype H, round 7:
  kit/piece.css `.pc`, kit/app.js `applySnap` and the drag). The card's page
  rises from the foot as a sheet, down to the end of its actions: its
  picture, title and what you can do. Pull it up (or tap it, or scroll) into
  the whole page; one pull down from the top brings it back; a pull down on
  the peek, a tap above it, Escape or Back puts it away. A playing page
  pulled down goes away: it plays on, small.

  - Back closes it: it is a history step (`page.state.frame === 'piece'`).
  - Reduce Motion: it opens and closes with no movement (a fade), and a pull
    moves nothing until it lets go.
  - Focus moves into it (its first action, or Play) and back to the card;
    what it covers is inert meanwhile (`coverFrame`), the phone's bars too.
  - The frame stays under its scrim; pulled up, the sheet covers it.
-->
<script lang="ts">
  import { onMount, tick, type Snippet } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { coverFrame } from '$lib/components/layout/cover-frame';
  import { player } from '$lib/components/player/global-player.svelte';
  import { FADE_MS, SPRINGS, springEasing } from '$lib/motion/springs';
  import { peekHeight, type Snap, snapAfterDrag } from '$lib/piece/peek';
  import { type OpenPeek, setPeekControls } from '$lib/piece/peek-state.svelte';
  import * as m from '$paraglide/messages';

  interface Props {
    open: OpenPeek;
    /** Put it away (its own controls: the history step goes Back). */
    onclose: () => void;
    children: Snippet;
  }

  const { open, onclose, children }: Props = $props();

  const reduce = new MediaQuery('(prefers-reduced-motion: reduce)');
  let el = $state<HTMLElement | null>(null);
  let inner = $state<HTMLElement | null>(null);
  let snap = $state<Snap>('peek');
  /** Drawn below the screen first, so its rise from the foot is a transition. */
  let risen = $state(false);
  let peekPx = $state(0);
  /** Where a pull holds the sheet (px from the top), while a finger has it. */
  let dragY = $state<number | null>(null);

  setPeekControls({
    get snap() {
      return snap;
    },
    toPeek: () => setSnap('peek'),
    toFull: () => setSnap('full'),
    close: onclose,
  });

  /** This peek's piece is the one playing: a pull down closes it, and it plays on small. */
  const pieceId = $derived((open.data as { content?: { id?: string } }).content?.id ?? null);
  const live = $derived(!!pieceId && player.piece?.id === pieceId && player.started);

  /** What you can do with it, the last thing the peek shows: today's page, and a look's. */
  const ACTIONS = ['.piece-actions', '.pc-do'] as const;
  const inActions = (what: string) => ACTIONS.map((one) => `${one}${what}`).join(', ');

  function measure() {
    if (!el || snap !== 'peek') return;
    const actions = el.querySelector(inActions(''));
    const top = el.getBoundingClientRect().top;
    const bottom = actions
      ? actions.getBoundingClientRect().bottom - top + el.scrollTop
      : innerHeight * 0.6;
    peekPx = peekHeight(bottom, innerHeight);
  }

  function focusIn() {
    const target =
      snap === 'full'
        ? el?.querySelector<HTMLElement>('#pcTitle')
        : el?.querySelector<HTMLElement>(`${inActions(' button')}, [data-pc="play"]`);
    target?.focus({ preventScroll: true });
  }

  function setSnap(next: Snap) {
    snap = next;
    if (next === 'peek' && el) el.scrollTop = 0;
    void tick().then(() => {
      measure();
      focusIn();
    });
  }

  onMount(() => {
    coverFrame('peek', true);
    document.documentElement.setAttribute('data-peek-open', '');
    measure();
    // Two frames: the sheet is drawn below the screen, then rises.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        risen = true;
        focusIn();
      })
    );
    // What streams in later (the maker, the access) moves the actions.
    const ro = new ResizeObserver(() => measure());
    if (inner) ro.observe(inner);
    return () => {
      ro.disconnect();
      coverFrame('peek', false);
      document.documentElement.removeAttribute('data-peek-open');
      if (open.from?.isConnected) open.from.focus({ preventScroll: true });
    };
  });

  // The page lands in the sheet (its read was under way): measure it again,
  // and move focus to its first action unless it is already inside.
  $effect(() => {
    if (!open.data) return;
    void tick().then(() => {
      measure();
      if (!el?.contains(document.activeElement)) focusIn();
    });
  });

  // ── The pull (H round 7): the whole peek is the handle; the page pulls from
  // its top. Touch events, as H found pointer events are cancelled the moment
  // the browser takes a vertical drag as a scroll. A mouse uses pointers.
  const CONTROLS =
    'input, select, textarea, [role="slider"], media-control-bar, .video-player-controls-container, .audio-player__waveform';
  let drag: {
    x0: number;
    y0: number;
    from: Snap;
    on: boolean;
    v: number;
    ly: number;
    lt: number;
    anchor: number | null;
    axis: 'x' | 'y' | null;
    base: number;
  } | null = null;
  let swallowUntil = 0;

  function start(x: number, y: number, target: EventTarget | null, ts: number) {
    drag = null;
    if (!el || (target instanceof Element && target.closest(CONTROLS))) return;
    drag = {
      x0: x,
      y0: y,
      from: snap,
      on: false,
      v: 0,
      ly: y,
      lt: ts,
      anchor: snap === 'peek' || el.scrollTop <= 0 ? y : null,
      axis: null,
      base: snap === 'peek' ? innerHeight - peekPx : 0,
    };
  }

  /** True: this move is the sheet's (the caller stops the page scrolling under it). */
  function move(x: number, y: number, ts: number): boolean {
    if (!drag || !el) return false;
    const dx = x - drag.x0;
    const dy0 = y - drag.y0;
    const dt = Math.max(1, ts - drag.lt);
    drag.v = drag.v * 0.5 + ((y - drag.ly) / dt) * 0.5;
    drag.ly = y;
    drag.lt = ts;
    const held = drag.from === 'peek';
    if (!drag.axis) {
      if (Math.abs(dy0) < 6 && Math.abs(dx) < 6) return held;
      drag.axis = Math.abs(dx) > Math.abs(dy0) ? 'x' : 'y';
    }
    if (drag.axis === 'x') {
      drag = null;
      return false;
    }
    if (!held && !drag.on) {
      if (el.scrollTop > 0) {
        drag.anchor = null;
        return false;
      }
      if (drag.anchor === null || y < drag.anchor) drag.anchor = y;
      if (y - drag.anchor < 6) return false;
    }
    if (drag.anchor === null) return false;
    const off = y - drag.anchor;
    if (!held && drag.on && off <= 0) {
      // Pulled back above where it began: the page again, scrolling.
      drag.on = false;
      dragY = null;
      drag.anchor = y;
      return true;
    }
    drag.on = true;
    getSelection()?.removeAllRanges();
    if (!reduce.current) dragY = Math.max(0, drag.base + off);
    return true;
  }

  function end(): boolean {
    const d = drag;
    drag = null;
    if (!d?.on) return false;
    dragY = null;
    swallowUntil = performance.now() + 400;
    const to = snapAfterDrag({
      from: d.from,
      dy: d.ly - (d.anchor ?? d.y0),
      v: d.v,
      height: innerHeight,
      live,
    });
    if (to === 'closed') onclose();
    else setSnap(to);
    return true;
  }

  $effect(() => {
    const node = el;
    if (!node) return;
    const ts = (e: Event) => e.timeStamp;
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (e.touches.length !== 1 || !t) {
        drag = null;
        return;
      }
      start(t.clientX, t.clientY, e.target, ts(e));
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t && move(t.clientX, t.clientY, ts(e)) && e.cancelable) e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (end() && e.cancelable) e.preventDefault();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      start(e.clientX, e.clientY, e.target, ts(e));
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !drag) return;
      if (move(e.clientX, e.clientY, ts(e)) && drag?.on) {
        try {
          node.setPointerCapture(e.pointerId);
        } catch {
          // The pointer went; its up ends the pull anyway.
        }
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') end();
    };
    // A scroll at the peek means "show me more": it opens the page (H).
    const onWheel = (e: WheelEvent) => {
      if (snap === 'peek' && e.deltaY > 4) {
        e.preventDefault();
        setSnap('full');
      }
    };
    // A tap on the peek, not on a control, opens it; a click a pull ended is swallowed.
    const onClick = (e: MouseEvent) => {
      if (performance.now() < swallowUntil) {
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      const t = e.target instanceof Element ? e.target : null;
      if (snap === 'peek' && t && !t.closest('a, button, input, label, select, textarea')) setSnap('full');
    };
    node.addEventListener('touchstart', onTouchStart, { passive: true });
    node.addEventListener('touchmove', onTouchMove, { passive: false });
    node.addEventListener('touchend', onTouchEnd);
    node.addEventListener('touchcancel', onTouchEnd);
    node.addEventListener('pointerdown', onPointerDown);
    node.addEventListener('pointermove', onPointerMove);
    node.addEventListener('pointerup', onPointerUp);
    node.addEventListener('pointercancel', onPointerUp);
    node.addEventListener('wheel', onWheel, { passive: false });
    node.addEventListener('click', onClick, true);
    // A link or a picture dragged by the mouse would start the browser's own
    // drag, and cancel the pull (H stops it on its sheet too).
    const onDragStart = (e: DragEvent) => e.preventDefault();
    node.addEventListener('dragstart', onDragStart);
    return () => {
      node.removeEventListener('touchstart', onTouchStart);
      node.removeEventListener('touchmove', onTouchMove);
      node.removeEventListener('touchend', onTouchEnd);
      node.removeEventListener('touchcancel', onTouchEnd);
      node.removeEventListener('pointerdown', onPointerDown);
      node.removeEventListener('pointermove', onPointerMove);
      node.removeEventListener('pointerup', onPointerUp);
      node.removeEventListener('pointercancel', onPointerUp);
      node.removeEventListener('wheel', onWheel);
      node.removeEventListener('click', onClick, true);
      node.removeEventListener('dragstart', onDragStart);
    };
  });

  /** The hero grows with the sheet: 0 at the peek, 1 the whole page. */
  const grown = $derived(
    dragY === null ? null : Math.max(0, Math.min(1, 1 - dragY / Math.max(1, innerHeight - peekPx)))
  );

  /** Going, it sinks back to the foot from wherever it is (Reduce Motion: it fades). */
  function sink(node: HTMLElement) {
    if (reduce.current) return { duration: FADE_MS, css: (t: number) => `opacity: ${t}` };
    const from = node.getBoundingClientRect().top;
    const to = innerHeight;
    return {
      duration: SPRINGS.settle.duration,
      easing: springEasing(SPRINGS.settle),
      css: (t: number) => `translate: 0 ${to - (to - from) * t}px`,
    };
  }

  function fadeScrim(_node: HTMLElement) {
    return { duration: reduce.current ? 0 : FADE_MS, css: (t: number) => `opacity: ${t}` };
  }
</script>

<svelte:window
  onkeydown={(e) => {
    // A dialog over it took the key: that one goes, and this stays.
    if (e.key === 'Escape' && !e.defaultPrevented) onclose();
  }}
/>

<!-- A tap above the peek puts it away (Escape and Close are its keys). -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="piece-peek__scrim" aria-hidden="true" onclick={onclose} transition:fadeScrim></div>
<div
  class="piece-peek"
  bind:this={el}
  role="dialog"
  aria-modal="true"
  aria-labelledby="pcTitle"
  data-piece-peek
  data-snap={risen ? snap : 'closed'}
  data-drag={dragY !== null ? '' : undefined}
  style:--pc-peek="{peekPx}px"
  style:--pc-p={grown === null ? undefined : String(grown)}
  style:translate={dragY !== null ? `0 ${dragY}px` : undefined}
  out:sink
>
  <!-- For a keyboard: shown only when focused; a tap, a pull and Escape do the rest. -->
  {#if snap === 'peek'}
    <button type="button" class="piece-peek__key" data-pc="expand" onclick={() => setSnap('full')}>
      {m.piece_peek_open()}
    </button>
  {/if}
  <button type="button" class="piece-peek__key" data-pc="close" onclick={onclose}>
    {m.piece_peek_close()}
  </button>
  <div class="piece-peek__in" bind:this={inner}>
    {@render children()}
  </div>
</div>

<style>
  /* --pc-p: how far the sheet has grown, 0 at the peek, 1 the whole page; the
     recording's cover grows with it (PlayerStage). Registered so it moves. */
  @property --pc-p {
    syntax: '<number>';
    inherits: true;
    initial-value: 1;
  }

  :global(html[data-peek-open]) {
    overflow: hidden;
  }

  .piece-peek__scrim {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-fixed) + 1);
    background: color-mix(in oklab, black 42%, transparent);
  }

  .piece-peek {
    --pc-p: 1;
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-fixed) + 1);
    overflow-y: auto;
    overscroll-behavior: none;
    background: var(--color-background);
    color: var(--color-text);
    transition:
      translate var(--duration-settle) var(--ease-settle),
      border-radius var(--duration-settle) var(--ease-settle),
      --pc-p var(--duration-settle) var(--ease-settle);
  }

  .piece-peek[data-snap='closed'] {
    --pc-p: 0;
    translate: 0 100%;
  }

  /* The peek: down to the end of its actions, its top corners rounded. */
  .piece-peek[data-snap='peek'] {
    --pc-p: 0;
    translate: 0 calc(100% - var(--pc-peek, 60vh));
    overflow: hidden;
    border-start-start-radius: max(var(--radius-xl), var(--space-5));
    border-start-end-radius: max(var(--radius-xl), var(--space-5));
    box-shadow: var(--shadow-xl);
  }

  .piece-peek[data-drag] {
    transition: none;
    user-select: none;
    -webkit-user-select: none;
  }

  /* The peek has no bar above its picture: the piece's top shows once it is the page. */
  .piece-peek:not([data-snap='full']) :global(.piece-top) {
    display: none;
  }

  /* Its picture meets its rounded top. */
  .piece-peek[data-snap='peek'] :global(.pc-col > .content-detail__player) {
    overflow: clip;
  }

  .piece-peek__key {
    position: absolute;
    inset-block-start: var(--space-2);
    inset-inline-end: var(--space-2);
    z-index: 4;
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-full);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-weight: var(--font-semibold);
  }

  .piece-peek__key[data-pc='expand'] {
    inset-inline-end: calc(var(--space-4) + var(--space-24));
  }

  .piece-peek__key:not(:focus-visible) {
    inline-size: 1px;
    block-size: 1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .piece-peek__key:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  @media (prefers-reduced-motion: reduce) {
    .piece-peek {
      transition: none;
    }
  }
</style>
