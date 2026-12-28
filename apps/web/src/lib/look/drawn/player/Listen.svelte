<!--
  @component The listening room: a recording, and the mark it draws. The line
  winds out from the middle as it is heard, and it is the slider too: a press
  on it goes there, a press anywhere else in the room plays or pauses, so it
  works half asleep. A plain slider is there for the keyboard and a screen
  reader, and stands in its place where nothing can be drawn.

  On the whole screen the spiral has the middle, and the words and buttons
  leave after a few seconds; a touch, a key or the pointer brings them back,
  and that touch does nothing else.
-->
<script lang="ts">
  import { onMount, type Snippet, untrack } from 'svelte';
  import { type PlayablePiece, player } from '$lib/components/player/global-player.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import { peekHeight } from '$lib/piece/peek';
  import { getPeekControls } from '$lib/piece/peek-state.svelte';
  import { emphasise } from '$lib/pricing/emphasis';
  import { clock } from '$lib/utils/format';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import Ending from './Ending.svelte';
  import { SKIP, stepOf } from './far';
  import { isUnder } from './over';
  import { pull } from './pull';
  import { room } from './room.svelte';
  import { pathTo } from './spiral/line';
  import type { Spiral } from './spiral/spiral';
  import type { Start } from './start';
  import Tools from './Tools.svelte';

  interface Props {
    piece: PlayablePiece;
    start: Start;
    /** It is in the player, here. */
    here: boolean;
    /** Where they were in it, in seconds, before the player has it. */
    from: number;
    /** Whether it is theirs is still being asked: the room stands, and nothing in it is pressed yet. */
    asks?: boolean;
    /** What the mark is called as the page moves: a card's picture comes to it. */
    travels?: string;
    onplay: (from?: number) => void;
    onnext?: () => void;
    nextOpen?: boolean;
    /** The page leads on itself when it ends. */
    leads?: boolean;
    /** The page's own title and what goes with it: the room is its page. */
    head?: Snippet;
    slot: HTMLDivElement | null;
    box: HTMLElement | null;
  }

  let { piece, start, here, from, asks = false, travels, onplay, onnext, nextOpen, leads = false, head, slot = $bindable(), box = $bindable() }: Props = $props();

  const begun = $derived(here && player.started && !player.ended);
  // One that failed was playing as far as its element ever said.
  const on = $derived(begun && !player.paused && !player.face?.failed);
  const ended = $derived(here && player.ended);
  const waits = $derived(begun && !!player.face?.waiting);
  // The line under the button is for before; its row stays once it was there.
  let lined = $state(untrack(() => !begun));
  $effect(() => {
    if (!begun) lined = true;
  });
  const length = $derived((here && player.duration) || piece.durationSeconds || 0);
  const time = $derived(ended ? length : here ? player.time || (player.started ? 0 : from) : from);
  const far = $derived(length > 0 ? Math.min(1, time / length) : 0);
  const full = $derived(room.is === 'full');
  const said = $derived(m.drawn_player_of({ at: clock(time), length: clock(length) }));
  const saidIn = $derived(emphasise(m.drawn_player_of, { at: clock(time), length: clock(length) }, ['at']));

  // ── The drawing: it comes with the room, not with the page ──
  let canvas = $state<HTMLCanvasElement | null>(null);
  let spot = $state<HTMLElement | null>(null);
  let words = $state<HTMLElement | null>(null);
  let name = $state<HTMLElement | null>(null);
  let go = $state<HTMLElement | null>(null);
  let spiral = $state.raw<Spiral | null>(null);
  /** Nothing can be drawn here: the plain slider stands in the mark's place. Not said before it is known. */
  let plain = $state(false);
  onMount(() => {
    let gone = false;
    let made: Spiral | null = null;
    const onlost = () => {
      spiral = null;
      plain = true;
    };
    void import('./spiral/spiral')
      .then(({ drawSpiral }) => (canvas && !gone ? drawSpiral(canvas, { still: reducedMotion(), onlost }) : null))
      .then((one) => {
        if (gone) one?.end();
        else {
          spiral = made = one;
          plain = !one;
        }
      })
      .catch(onlost);
    return () => {
      gone = true;
      made?.end();
    };
  });

  // ── Where the mark stands. To the whole screen and back is one movement: it
  //    grows from where it is to where it will be, while the words change places. ──
  const GROW_MS = 950;
  /** What the sheet leaves under its last row, and the smallest mark that is still one. */
  const AIR = 20;
  const LEAST = 48;
  const ease = (k: number) => (k < 0.5 ? 8 * k ** 4 : 1 - (-2 * k + 2) ** 4 / 2);
  type Spot = [x: number, y: number, across: number];
  let last: Spot | null = null;
  let leaves: { from: Spot; at: number } | null = null;
  let moving = $state(false);
  let frame = 0;
  function place() {
    if (!spiral || !canvas || !spot) return;
    const a = canvas.getBoundingClientRect();
    const b = spot.getBoundingClientRect();
    const say = (full ? name : words)?.getBoundingClientRect();
    if (!a.width || !b.width) return;
    let to: Spot = [b.left + b.width / 2, b.top + b.height / 2, b.width];
    if (leaves) {
      const k = Math.min(1, (performance.now() - leaves.at) / GROW_MS);
      const { from } = leaves;
      to = to.map((n, i) => (from[i] ?? n) + (n - (from[i] ?? n)) * ease(k)) as Spot;
      if (k >= 1) leaves = null;
    }
    last = to;
    spiral.place({
      width: a.width,
      height: a.height,
      x: to[0] - a.left,
      y: to[1] - a.top,
      across: to[2],
      words: say ? [say.left - a.left + say.width / 2, say.top - a.top + say.height / 2, say.width / 2, say.height / 2] : null,
    });
  }
  function move() {
    cancelAnimationFrame(frame);
    place();
    if (leaves) frame = requestAnimationFrame(move);
    else moving = false;
  }
  onMount(() => () => cancelAnimationFrame(frame));

  $effect(() => {
    if (!spiral || !box || !words) return;
    const watch = new ResizeObserver(place);
    watch.observe(box);
    watch.observe(words);
    const seen = new IntersectionObserver(([entry]) => spiral?.see(entry?.isIntersecting ?? true));
    seen.observe(box);
    return () => {
      watch.disconnect();
      seen.disconnect();
    };
  });
  // On a phone a card brings the room up in a small sheet, as far as the end of
  // Play (`.pc-do` in player.css). Where the words are long or the phone is low
  // the mark gives way to them, and stays so: how far down they reach under it
  // is the same whatever its size.
  const inSheet = getPeekControls() !== undefined;
  $effect(() => {
    if (!inSheet || !go || !spot || !words) return;
    const [play, mark, under] = [go, spot, words];
    const give = () => {
      const foot = mark.getBoundingClientRect().bottom;
      const beside = under.getBoundingClientRect().top < foot;
      const most = peekHeight(Number.POSITIVE_INFINITY, innerHeight) - AIR - (play.getBoundingClientRect().bottom - foot);
      mark.style.setProperty('--mark', beside ? '100%' : `${Math.max(LEAST, Math.floor(most))}px`);
    };
    give();
    const watch = new ResizeObserver(give);
    watch.observe(under);
    return () => watch.disconnect();
  });
  /** On a phone the whole screen is pulled away: the mark goes on from where the finger left it. */
  const pulled = pull({
    whole: (from) => {
      const k = from.width / innerWidth;
      if (last) last = [from.left + last[0] * k, from.top + last[1] * k, last[2] * k];
      room.set(null);
    },
  });
  let wasFull = false;
  $effect(() => {
    const is = full;
    if (is === wasFull) return;
    wasFull = is;
    untrack(() => {
      if (last && spiral && !reducedMotion()) {
        leaves = { from: last, at: performance.now() };
        moving = true;
      }
      move();
      wake();
    });
  });
  $effect(() => {
    spiral?.set(far, on);
  });

  // ── The words leave on the whole screen, while it plays ──
  const REST_MS = 3600;
  let away = $state(false);
  let resting: ReturnType<typeof setTimeout> | undefined;
  function wake() {
    away = false;
    clearTimeout(resting);
    if (!full) return;
    resting = setTimeout(() => {
      const at = document.activeElement;
      const kept = (at !== box && at?.matches(':focus-visible') && box?.contains(at)) || isUnder(box);
      if (full && on && !kept) away = true;
    }, REST_MS);
  }
  $effect(() => {
    void on;
    untrack(wake);
  });
  onMount(() => () => clearTimeout(resting));
  // The touch that brings them back presses nothing under it.
  let woke = false;
  function onpointerdowncapture() {
    woke = away;
    wake();
  }
  function onclickcapture(event: MouseEvent) {
    if (!woke) return;
    woke = false;
    event.preventDefault();
    event.stopPropagation();
  }

  // ── A press on the line goes there; anywhere else in the room plays or pauses ──
  let touch = false;
  function lineAt(event: MouseEvent): number | null {
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    return spiral?.at(event.clientX - r.left, event.clientY - r.top, touch ? 20 : 12) ?? null;
  }
  function toggle() {
    if (begun) player.toggle();
    else onplay(start.fromStart || ended ? 0 : undefined);
  }
  function goTo(seconds: number) {
    if (here) player.seek(seconds);
    if (!begun) onplay(seconds);
  }
  function onpress(event: MouseEvent) {
    if (asks) return;
    const at = lineAt(event);
    if (at === null || !length) toggle();
    else goTo(at * length);
  }
  let pointed = $state<number | null>(null);
  function onpoint(event: PointerEvent) {
    touch = event.pointerType === 'touch';
    if (touch) return;
    pointed = lineAt(event);
    spiral?.hint(pointed);
  }
  function onleave() {
    pointed = null;
    spiral?.hint(null);
  }

  let held = $state<number | null>(null);
  function onkey(event: KeyboardEvent) {
    const by = stepOf(event.key);
    if (by === null) return;
    event.preventDefault();
    if (here) player.skip(by);
  }
</script>

<svelte:window onkeydown={() => full && wake()} />

<!-- These only bring the words back; everything it does has a button. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="listen in-dark"
  role="group"
  tabindex="-1"
  aria-label={m.drawn_player_recording({ title: piece.title })}
  data-drawn={spiral ? '' : undefined}
  data-plain={plain ? '' : undefined}
  data-moving={moving ? '' : undefined}
  data-away={away ? '' : undefined}
  data-head={head ? '' : undefined}
  aria-busy={asks}
  bind:this={box}
  {@attach pulled}
  onpointermove={wake}
  onfocusin={wake}
  {onpointerdowncapture}
  {onclickcapture}
>
  <canvas
    class="listen__c"
    aria-hidden="true"
    title={pointed !== null && length ? clock(pointed * length) : undefined}
    data-on={pointed !== null ? '' : undefined}
    bind:this={canvas}
    onpointermove={onpoint}
    onpointerdown={(event) => (touch = event.pointerType === 'touch')}
    onpointerleave={onleave}
    onclick={onpress}
  ></canvas>
  <div class="listen__mark" data-travels={travels} bind:this={spot}>
    <svg class="listen__still" viewBox="0 0 100 100" aria-hidden="true"><path d={pathTo(1)} /><path class="on" d={pathTo(spiral ? 0 : far)} /></svg>
  </div>
  <div class="listen__words" bind:this={words}>
    {#if head}<div class="listen__head">{@render head()}</div>{/if}
    {#if full}<p class="listen__name" bind:this={name}>{piece.title}</p>{/if}
    <div class="listen__go" bind:this={go}>
      <button type="button" class="film__j" disabled={!here} aria-label={m.drawn_player_back()} title={m.drawn_player_back()} onclick={() => player.skip(-SKIP)}><Icon name="back" /><span>{SKIP}</span></button>
      {#if asks}<Skeleton class="listen__play" width={null} height={null} />{:else}
      <button type="button" class="listen__play" aria-label={on ? m.drawn_player_pause() : begun ? m.drawn_step_play() : `${start.words}: ${piece.title}`} data-waits={waits ? '' : undefined} onclick={toggle}><Icon name={on ? 'pause' : 'play'} /></button>
      {/if}
      <button type="button" class="film__j" disabled={!here} aria-label={m.drawn_player_on()} title={m.drawn_player_on()} onclick={() => player.skip(SKIP)}><Icon name="on" /><span>{SKIP}</span></button>
      {#if length && !asks}<p class="listen__t">{#each saidIn as part, i (i)}{#if part.strong}<b>{part.text}</b>{:else}{part.text}{/if}{/each}</p>{/if}
    </div>
    {#if waits}<p class="hid" role="status">{m.drawn_player_loading()}</p>{/if}
    {#if ended}
      <Ending after={start.after} {leads} onagain={() => onplay(0)} />
    {:else if asks}
      <p class="listen__l" aria-hidden="true"><Skeleton words={30} order={1} /></p>
    {:else if !begun || lined}
      <p class="listen__l" data-gone={begun ? '' : undefined} inert={begun}>
        <span class="listen__said"><b>{start.words}.</b> {start.line}</span>
        {#if start.again}<button type="button" class="ink-under" onclick={() => onplay(0)}>{start.again}</button>
        {:else if start.after}<a class="ink-under" href={start.after.href}>{start.after.words}</a>{/if}
      </p>
    {/if}
    <div class="tl" inert={asks}><Tools kind="audio" {onnext} {nextOpen} /></div>
  </div>
  <input
    class="listen__s"
    type="range"
    min="0"
    max={Math.max(1, length)}
    step="any"
    value={held ?? time}
    style:--at={length ? (held ?? time) / length : 0}
    disabled={!length || asks}
    aria-label={m.drawn_player_far_recording()}
    aria-valuetext={said}
    oninput={(event) => (held = event.currentTarget.valueAsNumber)}
    onchange={(event) => {
      goTo(event.currentTarget.valueAsNumber);
      held = null;
    }}
    onkeydown={onkey}
  />
  <!-- The sound itself: nothing to be seen. -->
  <div hidden bind:this={slot}></div>
</div>
