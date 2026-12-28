<!--
  @component InkBox

  Takes the letters of a text that the page draws.

  THE PAGE DRAWS THE LETTERS, AND THIS TAKES THEM. A page sets its words in its
  own way: in rows, in pieces, twice over in two inks. Typing straight into
  those pieces would pull them from under the component that drew them. So the
  letters go into a text box nobody sees, the page draws the words again at each
  one, as they will look, and the cursor is put where the page has the letter
  (`title-ink.ts`). It is a real text box: a phone's keyboard, a screen reader,
  paste, and the arrow keys all know it.

  IT IS THERE BEFORE IT IS NEEDED. A phone opens its keyboard only for a box
  that takes the cursor inside the press.

  @prop pieces  Where the page has the text, in order
  @prop text    The text, as it was last heard of
  @prop asks    What the page shows while there is none
  @prop label   What it is, read out. With none there is no text to write yet,
                and the box is out of the way of the Tab key and a screen reader
  @prop limit   How many letters it has room for
  @prop lines   Enter begins a new line
  @prop enter   What a phone writes on that key
  @prop ontype  After each letter
  @prop ondone  Enter, where it isn't a new line
  @prop onleave  The cursor went elsewhere
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { roomFor } from '$lib/portal-maker/limits';
  import {
    type Caret,
    caretAt,
    chosenIn,
    indexNear,
    inkAt,
    listed,
    type Pieces,
  } from '$lib/portal-maker/title-ink';

  interface Props {
    pieces: () => Pieces | null;
    text: string;
    asks: string;
    label: string;
    limit: number;
    lines?: boolean;
    enter?: 'go' | 'done';
    ontype: (text: string) => void;
    ondone: () => void;
    onleave?: () => void;
  }
  const {
    pieces,
    text,
    asks,
    label,
    limit,
    lines = false,
    enter = 'done',
    ontype,
    ondone,
    onleave,
  }: Props = $props();

  let box: HTMLTextAreaElement | undefined = $state();
  let caret = $state.raw<(Caret & { colour: string }) | null>(null);
  let chosen = $state.raw<ReturnType<typeof chosenIn>>([]);
  let around = $state.raw({ x: 0, y: 0, width: 0, height: 0 });
  /**
   * It was come to by the Tab key, or by whatever moves as that does. A press
   * shows where the hand is by the cursor; this one is shown the whole text,
   * for the cursor stands there before anybody has come.
   */
  let byKey = $state(false);
  let placed = false;
  /** Its window is behind another, and it is still the one that is written in. */
  let behind = false;
  function takeCursor(field: HTMLTextAreaElement): void {
    placed = true;
    byKey = false;
    field.focus({ preventScroll: true });
    placed = false;
  }
  function onfocus(): void {
    if (!placed && !behind) byKey = true;
    behind = false;
    follow();
  }
  /** Into this window from the one around it: only the end of that press is heard here. */
  function onkeyup(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    byKey = true;
    follow();
  }
  /** The hand is in it. The cursor of a window that is behind another waits there. */
  const held = () => document.activeElement === box && document.hasFocus();

  /** Of the letters' own size: from the top of a tall one to just under the line. */
  const TALL = 0.94;

  /**
   * The cursor as the letters there have it: their colour (some pages shine
   * theirs through clear ones), and their height. A letter's own box is as tall
   * as its line may ever need, which beside large words is far too tall.
   */
  function dressed(spot: Caret): Caret & { colour: string } {
    const { color, fontSize } = getComputedStyle(inkAt(spot) ?? document.body);
    const clear = /^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(color);
    const height = Math.min(spot.height, Number.parseFloat(fontSize) * TALL || spot.height);
    return {
      ...spot,
      height,
      y: spot.y + (spot.height - height) / 2,
      colour: clear ? getComputedStyle(box?.parentElement ?? document.body).color : color,
    };
  }

  const there = () => {
    const on = pieces();
    return on && listed(on).length ? on : null;
  };
  function place(): void {
    const on = there();
    if (!on || !box) {
      caret = null;
      chosen = [];
      return;
    }
    const { value, selectionStart: from, selectionEnd: to, selectionDirection } = box;
    const at = value ? (selectionDirection === 'backward' ? from : to) : 0;
    const spot = caretAt(on, value || asks, at);
    caret = spot && dressed(spot);
    chosen = value ? chosenIn(on, value, from, to) : [];
    const words = value || asks;
    const letters = byKey ? chosenIn(on, words, 0, words.length) : [];
    around = letters.length
      ? ringed(boxRound(letters))
      : boxRound(listed(on).map((piece) => piece.getBoundingClientRect()));
  }

  type Box = Record<'x' | 'y' | 'width' | 'height', number>;
  function boxRound(all: readonly Box[]): Box {
    const [x, y] = [Math.min(...all.map((one) => one.x)), Math.min(...all.map((one) => one.y))];
    return {
      x,
      y,
      width: Math.max(...all.map((one) => one.x + one.width)) - x,
      height: Math.max(...all.map((one) => one.y + one.height)) - y,
    };
  }

  /**
   * With room round the letters for a ring, and whole in the window. A page's
   * own box for its name can be as wide as the page: a ring round that would
   * be a line across it.
   */
  const ROOM = 8;
  const RING = 2;
  function ringed({ x, y, width, height }: Box): Box {
    const [left, top] = [Math.max(x - ROOM, RING), Math.max(y - ROOM, RING)];
    return {
      x: left,
      y: top,
      width: Math.min(x + width + ROOM, innerWidth - RING) - left,
      height: Math.min(y + height + ROOM, innerHeight - RING) - top,
    };
  }

  /* A page may measure its letters after it has drawn them, or let them
     arrive. So the cursor follows for a moment after anything has changed. */
  const FOLLOW_MS = 700;
  let until = 0;
  let due = 0;
  function step(): void {
    place();
    due = performance.now() < until ? requestAnimationFrame(step) : 0;
  }
  export function follow(): void {
    until = performance.now() + FOLLOW_MS;
    due ||= requestAnimationFrame(step);
  }

  $effect(() => {
    void asks;
    // Read before anything is asked: unread, its next change would go unheard.
    const heard = text;
    // Under the hand it is newer here than what is heard back of it.
    if (box && !held() && box.value !== heard) box.value = heard;
    follow();
  });

  onMount(() => {
    const changes = new MutationObserver(follow);
    changes.observe(document.body, { childList: true, subtree: true, characterData: true });
    addEventListener('resize', follow);
    // On its way down: a page may scroll in a box of its own.
    document.addEventListener('scroll', follow, { capture: true, passive: true });
    document.addEventListener('selectionchange', place);
    void document.fonts?.ready.then(follow);
    return () => {
      changes.disconnect();
      cancelAnimationFrame(due);
      removeEventListener('resize', follow);
      document.removeEventListener('scroll', follow, { capture: true });
      document.removeEventListener('selectionchange', place);
    };
  });

  /** Put the cursor in it, at the end. */
  export function write(): void {
    if (!box) return;
    takeCursor(box);
    box.setSelectionRange(box.value.length, box.value.length);
  }
  export function leave(): void {
    box?.blur();
  }

  const near = (event: MouseEvent): number => {
    const on = there();
    return on && box?.value ? indexNear(on, box.value, event.clientX, event.clientY) : 0;
  };

  /** A press puts the cursor at the letter that is under it, and a drag chooses. */
  export function press(event: MouseEvent): void {
    if (event.button !== 0 || !box) return;
    // The browser would put it where its own unseen letters are.
    event.preventDefault();
    const field = box;
    takeCursor(field);
    const here = near(event);
    const from = event.shiftKey ? field.selectionStart : here;
    const choose = (to: number) => {
      field.setSelectionRange(Math.min(from, to), Math.max(from, to), to < from ? 'backward' : 'forward');
      place();
    };
    choose(here);
    const drag = (move: MouseEvent) => {
      if (move.buttons & 1) choose(near(move));
      else stop();
    };
    const stop = () => removeEventListener('mousemove', drag);
    addEventListener('mousemove', drag);
    addEventListener('mouseup', stop, { once: true });
  }

  /** Twice: the word. */
  export function pressTwice(event: MouseEvent): void {
    const [at, all] = [near(event), box?.value ?? ''];
    const from = all.slice(0, at).search(/\S+$/);
    const rest = all.slice(at).search(/\s/);
    box?.setSelectionRange(from < 0 ? at : from, rest < 0 ? all.length : at + rest);
    place();
  }

  function onkeydown(event: KeyboardEvent): void {
    // Enter also ends a word in a keyboard that composes them: that one is its own.
    if (event.isComposing) return;
    if (event.key === 'Escape') box?.blur();
    if (event.key !== 'Enter' || lines) return;
    event.preventDefault();
    ondone();
  }

  function oninput(): void {
    if (!box) return;
    // One line, whatever was pasted.
    if (!lines && /[\r\n]/.test(box.value))
      box.value = box.value.replace(/\s*[\r\n]+\s*/g, ' ');
    ontype(box.value);
  }
  function onblur(): void {
    // Another window came to the front. Its cursor is still here.
    behind = document.activeElement === box;
    if (behind) return;
    byKey = false;
    follow();
    onleave?.();
  }
</script>

<textarea
  bind:this={box}
  class:by-key={byKey}
  rows="1"
  aria-label={label || undefined}
  aria-hidden={label ? undefined : 'true'}
  tabindex={label ? undefined : -1}
  maxlength={roomFor(limit, text)}
  enterkeyhint={lines ? undefined : enter}
  autocapitalize="sentences"
  autocomplete="off"
  spellcheck="false"
  style:left="{around.x}px"
  style:top="{around.y}px"
  style:width="{around.width}px"
  style:height="{around.height}px"
  style:--ink={caret?.colour}
  {onfocus}
  {onkeydown}
  {onkeyup}
  {oninput}
  {onblur}
></textarea>
{#each chosen as row, i (i)}
  <i
    class="chosen"
    style:left="{row.x}px"
    style:top="{row.y}px"
    style:width="{row.width}px"
    style:height="{row.height}px"
  ></i>
{/each}
{#if caret && !chosen.length}
  <i
    class="caret"
    style:left="{caret.x}px"
    style:top="{caret.y}px"
    style:height="{caret.height}px"
    style:background-color={caret.colour}
  ></i>
{/if}

<style>
  textarea {
    position: fixed;
    padding: 0;
    border: 0;
    outline: 0;
    background: none;
    /* Under 16px a phone enlarges the whole page as the keyboard opens. */
    font-size: var(--text-base);
    color: transparent;
    caret-color: transparent;
    resize: none;
    overflow: hidden;
    /* What is pressed is the page. */
    pointer-events: none;
  }

  /* The cursor says where the hand is, once it has pressed. */
  textarea:is(:focus, :focus-visible) {
    outline: none;
    box-shadow: none;
  }

  /* Round the words, in their own colour: it is seen wherever they are read. */
  textarea.by-key:focus {
    outline: var(--border-width-thick) solid var(--ink, var(--color-focus));
  }

  textarea::selection {
    background-color: transparent;
  }

  .caret,
  .chosen {
    position: fixed;
    pointer-events: none;
  }

  /* Before anybody has pressed, it stands there and asks. */
  .caret {
    width: max(var(--border-width-thick), 0.04em);
    margin-left: calc(-1 * var(--border-width));
    animation: ink-caret 1.1s step-end infinite;
  }

  .chosen {
    background-color: Highlight;
    opacity: 0.45;
  }

  @keyframes ink-caret {
    50% {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .caret {
      animation: none;
    }
  }
</style>
