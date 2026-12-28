<!--
  @component WordBox

  A box for some of a portal's words. It grows with them, it is one line of
  thought (Enter leaves it, or goes on to the next box), and it says how much
  room is left only once that matters. One that takes `lines` keeps them.

  A line that came across longer than the page has room for is kept whole. It
  can only get shorter.

  @prop label  What the words are; read out, and shown unless `quiet`
  @prop ask    What stands in it while it is empty
  @prop value  The words
  @prop limit  How many letters the page has room for
  @prop size   How large they are written
  @prop ours   They are our own starter words
  @prop lines  Enter begins a new line
  @prop onenter  Where Enter goes from here
-->
<script lang="ts">
  import { roomFor } from '$lib/portal-maker/limits';
  import * as m from '$paraglide/messages';

  interface Props {
    label: string;
    ask?: string;
    value: string;
    limit: number;
    size?: 'name' | 'line' | 'plain' | 'stage' | 'gloss' | 'about';
    quiet?: boolean;
    ours?: boolean;
    help?: string;
    lines?: boolean;
    onwrite: (words: string) => void;
    onenter?: () => void;
    /** Our words are taken off. */
    onclear?: () => void;
  }
  const {
    label,
    ask = '',
    value,
    limit,
    size = 'plain',
    quiet = false,
    ours = false,
    help,
    lines = false,
    onwrite,
    onenter,
    onclear,
  }: Props = $props();

  const id = $props.id();
  let box: HTMLTextAreaElement | undefined = $state();

  const over = $derived(value.length - limit);
  /** Said for the last fifth of the room, and not before. */
  const left = $derived(over <= 0 && -over <= limit / 5 ? -over : null);
  const said = $derived(
    over > 0
      ? m.portal_maker_words_over({ count: over })
      : left === null
        ? ''
        : m.portal_maker_words_left({ count: left })
  );

  function oninput(): void {
    if (!box) return;
    if (!lines && /[\r\n]/.test(box.value)) box.value = box.value.replace(/\s*[\r\n]+\s*/g, ' ');
    onwrite(box.value);
  }
  function onkeydown(event: KeyboardEvent): void {
    if (lines || event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    if (onenter) onenter();
    else box?.blur();
  }

  export function focus(): void {
    box?.focus();
  }
</script>

<div class="words" data-size={size}>
  <label for={id} class:quiet>{label}</label>
  <textarea
    {id}
    bind:this={box}
    rows="1"
    placeholder={ask}
    {value}
    maxlength={roomFor(limit, value)}
    aria-describedby="{id}-said{help ? ` ${id}-help` : ''}"
    {oninput}
    {onkeydown}
  ></textarea>
  {#if help}<p class="words__help" id="{id}-help">{help}</p>{/if}
  <p class="words__said" id="{id}-said" data-over={over > 0 ? '' : undefined}>{said}</p>
  {#if ours}
    <p class="words__ours">
      {m.portal_maker_words_ours()}
      <button type="button" onclick={onclear}>{m.portal_maker_words_ours_off()}</button>
    </p>
  {/if}
</div>

<style>
  .words {
    display: grid;
    gap: var(--space-1);
  }

  label {
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  /* The question in the box says it to the eye. */
  label.quiet {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  textarea {
    width: 100%;
    padding: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background-color: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    line-height: var(--leading-snug);
    /* A browser without it shows one row and scrolls. */
    field-sizing: content;
    resize: none;
  }

  /* Written as it will be read, with no box round it. */
  .words:not([data-size='plain']) textarea {
    padding: var(--space-2) 0;
    border-color: transparent;
    border-radius: 0;
    background: none;
  }

  [data-size='name'] textarea {
    font-family: var(--font-heading);
    font-size: var(--text-3xl);
    font-weight: var(--font-semibold);
    line-height: var(--leading-tight);
  }

  [data-size='line'] textarea {
    font-size: var(--text-xl);
  }

  .words[data-size='about'] textarea {
    padding-block: var(--space-1);
  }

  .words[data-size='stage'] textarea {
    padding-block: var(--space-1) 0;
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    font-weight: var(--font-semibold);
    line-height: var(--leading-tight);
  }

  .words[data-size='gloss'] textarea {
    padding-block: 0 var(--space-1);
  }

  [data-size='gloss'] textarea:not(:focus) {
    color: var(--color-text-secondary);
  }

  .words:not([data-size='plain']) textarea:hover {
    border-bottom-color: var(--color-border);
  }

  textarea::placeholder {
    color: var(--color-text-secondary);
    opacity: 1;
  }

  /* Over what comes next, which would cover the ring's lower edge. */
  textarea:focus-visible {
    position: relative;
    z-index: 1;
  }

  textarea:focus-visible,
  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  p {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .words__said:empty {
    display: none;
  }

  .words__said[data-over] {
    color: var(--color-text);
  }

  .words__ours button {
    min-height: var(--space-8);
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
