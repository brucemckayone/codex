<!--
  @component WriteName

  Writing a portal's name on the page itself, as large as the page says it.

  THE PAGE DRAWS THE LETTERS, AND THIS TAKES THEM. A page sets a name in its
  own way: in rows, in pieces, twice over in two inks. Typing straight into
  those pieces would pull them from under the component that drew them. So the
  letters go into a text box nobody sees, the page draws the name again at each
  one, as it will look, and the cursor is put where the page has the letter
  (`title-ink.ts`). It is a real text box: a phone's keyboard, a screen reader,
  paste, and the arrow keys all know it.

  The whole page is the place to press. On a phone nothing takes the cursor by
  itself: its keyboard only opens for a press.

  @prop title    The name so far
  @prop asks     What is asked while there is none; the page shows it too
  @prop ontype   After each letter
  @prop ondone   Enter
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { hushAround } from '$lib/portal-maker/hush';
  import { LIMIT, roomFor } from '$lib/portal-maker/limits';
  import {
    type Caret,
    caretAt,
    chosenIn,
    indexNear,
  } from '$lib/portal-maker/title-ink';

  interface Props {
    title: string;
    asks: string;
    ontype: (title: string) => void;
    ondone: () => void;
  }
  const { title, asks, ontype, ondone }: Props = $props();

  let box: HTMLTextAreaElement | undefined = $state();
  let caret = $state.raw<(Caret & { colour: string }) | null>(null);
  let chosen = $state.raw<ReturnType<typeof chosenIn>>([]);
  let around = $state.raw({ x: 0, y: 0, width: 0, height: 0 });

  const nameOnPage = () => document.querySelector('h1');
  const seen = $derived(title || asks);

  /** Of the letters' own size: from the top of a tall one to just under the line. */
  const TALL = 0.94;

  /**
   * The cursor as the letters there have it: their colour (some pages shine
   * theirs through clear ones), and their height. A letter's own box is as tall
   * as its line may ever need, which beside words this large is far too tall.
   */
  function dressed(spot: Caret): Caret & { colour: string } {
    const { color, fontSize } = getComputedStyle(spot.ink ?? document.body);
    const clear = /^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(color);
    const height = Math.min(spot.height, Number.parseFloat(fontSize) * TALL || spot.height);
    return {
      ...spot,
      height,
      y: spot.y + (spot.height - height) / 2,
      colour: clear ? 'currentColor' : color,
    };
  }

  function place(): void {
    const name = nameOnPage();
    if (!name || !box) return;
    const { selectionStart: from, selectionEnd: to, selectionDirection } = box;
    const at = title ? (selectionDirection === 'backward' ? from : to) : 0;
    const spot = caretAt(name, seen, at);
    caret = spot && dressed(spot);
    chosen = title ? chosenIn(name, title, from, to) : [];
    around = name.getBoundingClientRect();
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
  function follow(): void {
    until = performance.now() + FOLLOW_MS;
    due ||= requestAnimationFrame(step);
  }

  $effect(() => {
    // The page has drawn it by now: it is given the same words in this flush.
    void seen;
    document.documentElement.toggleAttribute('data-name-asked', !title);
    // Only what the maker said itself comes in here; a letter is here already.
    if (box && box.value !== title) box.value = title;
    follow();
  });

  onMount(() => {
    const html = document.documentElement;
    html.setAttribute('data-naming', '');
    const hush = () => {
      const name = nameOnPage();
      if (name) hushAround(document.body, name);
      follow();
    };
    hush();
    const changes = new MutationObserver(hush);
    changes.observe(document.body, { childList: true, subtree: true, characterData: true });
    addEventListener('resize', follow);
    document.addEventListener('selectionchange', place);
    void document.fonts?.ready.then(follow);
    return () => {
      changes.disconnect();
      cancelAnimationFrame(due);
      removeEventListener('resize', follow);
      document.removeEventListener('selectionchange', place);
      html.removeAttribute('data-naming');
      html.removeAttribute('data-name-asked');
      for (const word of document.querySelectorAll('[data-hush]')) word.removeAttribute('data-hush');
    };
  });

  /** Put the cursor in it. */
  export function write(): void {
    if (matchMedia('(hover: none)').matches) return;
    box?.focus({ preventScroll: true });
    box?.setSelectionRange(box.value.length, box.value.length);
  }

  const near = (event: MouseEvent): number => {
    const name = nameOnPage();
    return name && title ? indexNear(name, title, event.clientX, event.clientY) : 0;
  };

  /** A press puts the cursor at the letter that is under it, and a drag chooses. */
  function press(event: MouseEvent): void {
    if (event.button !== 0 || !box) return;
    // The browser would put it where its own unseen letters are.
    event.preventDefault();
    const field = box;
    field.focus({ preventScroll: true });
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
  function pressTwice(event: MouseEvent): void {
    const at = near(event);
    const from = title.slice(0, at).search(/\S+$/);
    const rest = title.slice(at).search(/\s/);
    box?.setSelectionRange(from < 0 ? at : from, rest < 0 ? title.length : at + rest);
    place();
  }

  function onkeydown(event: KeyboardEvent): void {
    // Enter also ends a word in a keyboard that composes them: that one is its own.
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    ondone();
  }

  function oninput(): void {
    if (!box) return;
    // One line, whatever was pasted.
    if (/[\r\n]/.test(box.value)) box.value = box.value.replace(/\s*[\r\n]+\s*/g, ' ');
    ontype(box.value);
  }
</script>

<!-- The text box inside is the control. A press anywhere is a press on it. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="name" onmousedown={press} ondblclick={pressTwice}>
  <textarea
    bind:this={box}
    rows="1"
    aria-label={asks}
    maxlength={roomFor(LIMIT.title, title)}
    enterkeyhint="go"
    autocapitalize="sentences"
    autocomplete="off"
    spellcheck="false"
    style:left="{around.x}px"
    style:top="{around.y}px"
    style:width="{around.width}px"
    style:height="{around.height}px"
    {onkeydown}
    {oninput}
  ></textarea>
  {#each chosen as row, i (i)}
    <i
      class="name__chosen"
      style:left="{row.x}px"
      style:top="{row.y}px"
      style:width="{row.width}px"
      style:height="{row.height}px"
    ></i>
  {/each}
  {#if caret && !chosen.length}
    <i
      class="name__caret"
      style:left="{caret.x}px"
      style:top="{caret.y}px"
      style:height="{caret.height}px"
      style:background-color={caret.colour}
    ></i>
  {/if}
</div>

<style>
  .name {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    cursor: text;
  }

  .name textarea {
    position: absolute;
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
    cursor: text;
  }

  /* The cursor says where the hand is. A ring round it would be drawn round
     nothing: the box is not seen. */
  .name textarea:is(:focus, :focus-visible) {
    outline: none;
    box-shadow: none;
  }

  .name textarea::selection {
    background-color: transparent;
  }

  .name__caret,
  .name__chosen {
    position: absolute;
    pointer-events: none;
  }

  /* Before anybody has pressed, it stands there and asks. */
  .name__caret {
    width: max(var(--border-width-thick), 0.04em);
    margin-left: calc(-1 * var(--border-width));
    animation: name-caret 1.1s step-end infinite;
  }

  .name__chosen {
    background-color: Highlight;
    opacity: 0.45;
  }

  @keyframes name-caret {
    50% {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .name__caret {
      animation: none;
    }
  }

  :global(html[data-naming]),
  :global(html[data-naming] .pp-scroll) {
    overflow: hidden !important;
  }

  :global(html[data-naming] [data-hush]),
  :global(html[data-naming] :is(a, button, nav, summary, .pp-segs)) {
    visibility: hidden !important;
  }

  /* What is asked for is there to be written over: the page says it, fainter. */
  :global(html[data-name-asked] h1),
  :global(html[data-name-asked] h1 + [aria-hidden='true']) {
    opacity: 0.6;
  }
</style>
