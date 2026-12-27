<!--
  @component WriteWords

  Writing on the page: a press on any of the creator's own words puts the cursor
  there. The page draws the letters and `InkBox` takes them. What is no word of
  theirs does what it does.

  The same words have boxes beside the page. They are how somebody without a
  mouse or a finger writes, for on the page only a press leads into a text.

  @prop words      All that may be written, by the page's marks
  @prop onwriting  A text took the cursor, or none has it any more
  @prop onwrote    A text, after a letter
-->
<script lang="ts">
  import { flushSync, onMount } from 'svelte';
  import { type PageWords, piecesOf, wordUnder } from '$lib/portal-maker/page-writing';
  import InkBox from './InkBox.svelte';

  interface Props {
    words: PageWords;
    onwriting: (key: string | null, on: Element | null) => void;
    onwrote: (key: string, text: string) => void;
  }
  const { words, onwriting, onwrote }: Props = $props();

  let key = $state<string | null>(null);
  /** The maker beside it, or another window, has the keyboard. */
  let away = $state(false);
  let ink: ReturnType<typeof InkBox> | undefined = $state();
  const word = $derived(key === null ? null : (words[key] ?? null));

  function onmousedowncapture(event: MouseEvent): void {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const next = wordUnder(event.target, words);
    if (!next) return;
    if (next !== key) {
      // Its own text has to be in the box before the cursor is.
      if (key !== null) ink?.leave();
      key = next;
      flushSync();
      onwriting(next, event.target);
    }
    ink?.press(event);
  }
  function ondblclickcapture(event: MouseEvent): void {
    if (key !== null && event.target instanceof Element && wordUnder(event.target, words) === key)
      ink?.pressTwice(event);
  }
  function left(): void {
    if (key === null) return;
    key = null;
    onwriting(null, null);
  }

  onMount(() => {
    // Another page started here: what was written on the one before is done.
    onwriting(null, null);
    const html = document.documentElement;
    html.setAttribute('data-writes', '');
    return () => html.removeAttribute('data-writes');
  });
</script>

<svelte:window onblur={() => (away = true)} onfocus={() => (away = false)} />
<svelte:document {onmousedowncapture} {ondblclickcapture} />

<div class="words" class:words--away={away}>
  <InkBox
    bind:this={ink}
    pieces={() => (key === null ? null : piecesOf(document, key))}
    text={word?.text ?? ''}
    asks={word?.ask ?? ''}
    label={word?.label ?? ''}
    limit={word?.limit ?? 0}
    lines={word?.lines}
    ontype={(text) => key !== null && onwrote(key, text)}
    ondone={() => ink?.leave()}
    onleave={left}
  />
</div>

<style>
  .words {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    pointer-events: none;
  }

  /* Not the box: hidden, it would lose its place. */
  .words--away :global(:is(.caret, .chosen)) {
    visibility: hidden;
  }

  :global(html[data-writes] :is([data-word], h1)) {
    cursor: text;
  }

  @media (hover: hover) {
    :global(html[data-writes] :is([data-word], h1):hover) {
      outline: var(--border-width) dashed currentColor;
      outline-offset: var(--space-1);
    }
  }
</style>
