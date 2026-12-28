<!--
  @component NextStage

  Where the next stage is named: one box at the end of the path. Enter adds the
  stage, and the same box is ready for the one after it.

  IT IS NEVER TAKEN AWAY OR MADE AGAIN. A phone shuts its keyboard when the box
  that is being typed in goes, even for another just like it. And it stays in
  sight: once it has come to the foot of what can be seen, which on a phone is
  above the keyboard, the path moves up behind it.

  A list from somewhere else, pasted here, is a stage for each of its lines.

  A name half written is kept in this browser and never sent: it is no stage
  until its creator says so.

  @prop portal  The portal's id
  @prop count   How many stages there are
  @prop onadd   Add stages by these names
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { Button } from '$lib/components/ui';
  import { romanOf } from '$lib/for-you/portal-path';
  import { reducedMotion } from '$lib/motion/view-transition';
  import { LIMIT } from '$lib/portal-maker/limits';
  import { namesIn } from '$lib/portal-maker/path';
  import * as m from '$paraglide/messages';

  interface Props {
    portal: string;
    count: number;
    onadd: (names: string[]) => void;
  }
  const { portal, count, onadd }: Props = $props();

  const kept = $derived(`portal-stage:${portal}`);
  function read(): string {
    try {
      return localStorage.getItem(kept) ?? '';
    } catch {
      return '';
    }
  }
  function keep(words: string): void {
    try {
      if (words) localStorage.setItem(kept, words);
      else localStorage.removeItem(kept);
    } catch {
      // A private window, or a full one: it is still in the box.
    }
  }

  let words = $state(read());
  let box: HTMLInputElement | undefined = $state();
  let row: HTMLElement | undefined = $state();
  /** What a short path lacks below it, for the box to stay where it is. */
  let room = $state(0);

  const ask = $derived(count ? m.portal_maker_path_next() : m.portal_maker_path_first());

  async function add(names: string[]): Promise<void> {
    const from = row?.getBoundingClientRect().top ?? 0;
    words = '';
    keep('');
    onadd(names);
    // In the same press: a phone opens its keyboard for nothing later.
    box?.focus({ preventScroll: true });
    await tick();
    await stay(from);
  }
  async function stay(from: number): Promise<void> {
    if (!row) return;
    const seen = window.visualViewport;
    const foot = (seen ? seen.offsetTop + seen.height : innerHeight) - 20;
    // Where it stands, and not where it is drawn: it may be on its way there.
    const gliding = row.getAnimations?.() ?? [];
    for (const move of gliding) move.cancel();
    const now = row.getBoundingClientRect();
    if (now.bottom <= foot) {
      for (const move of gliding) move.play();
      return;
    }
    const by = Math.round(now.top - Math.min(from, foot - now.height));
    const below = document.documentElement.scrollHeight - scrollY - innerHeight;
    if (by > below) {
      room += by - below;
      await tick();
    }
    scrollBy({ top: by, behavior: 'instant' });
    if (reducedMotion()) return;
    row.previousElementSibling?.animate?.(
      [{ transform: `translateY(${by}px)` }, { transform: 'none' }],
      { duration: 240, easing: 'cubic-bezier(.2, .8, .2, 1)' }
    );
  }
  /** Naming is over: only as much stays below as is looked at now. */
  function onblur(): void {
    if (!room) return;
    const below = document.documentElement.scrollHeight - scrollY - innerHeight;
    room = Math.max(0, room - Math.max(0, below));
  }

  function onsubmit(event: SubmitEvent): void {
    event.preventDefault();
    if (words.trim()) void add([words]);
    else box?.focus();
  }
  function onkeydown(event: KeyboardEvent): void {
    // Enter ends a word in some languages. That is not this one.
    if (event.key === 'Enter' && event.isComposing) event.preventDefault();
  }
  function onpaste(event: ClipboardEvent): void {
    const names = namesIn(event.clipboardData?.getData('text') ?? '');
    if (names.length < 2) return;
    event.preventDefault();
    void add(names);
  }
</script>

<form
  class="next"
  class:first={!count}
  bind:this={row}
  data-glide="next"
  data-g="next"
  {onsubmit}
>
  <span class="next__n" aria-hidden="true">{romanOf(count + 1)}</span>
  <input
    bind:this={box}
    bind:value={words}
    type="text"
    maxlength={LIMIT.stage}
    autocomplete="off"
    enterkeyhint="next"
    placeholder={ask}
    aria-label={m.portal_maker_path_next_label({ ask })}
    oninput={() => keep(words)}
    {onkeydown}
    {onpaste}
    {onblur}
  />
  <span class="next__add" data-on={words.trim() || !count ? '' : undefined}>
    <Button variant="secondary" size="sm" class="path-press" type="submit">{m.portal_maker_path_add()}</Button>
  </span>
</form>
<div style:height="{room}px"></div>

<style>
  .next {
    display: grid;
    grid-template-columns: var(--space-9) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-2);
    padding-block: var(--space-4);
    background-color: var(--color-background);
  }

  .next__n {
    display: grid;
    place-items: center;
    height: var(--space-11);
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
    color: var(--color-text-secondary);
  }

  input {
    width: 100%;
    min-height: var(--space-12);
    padding-inline: 0;
    border-color: transparent;
    border-radius: 0;
    background: none;
    color: var(--color-text);
    font-family: var(--font-heading);
    font-size: var(--text-xl);
    font-weight: var(--font-semibold);
  }

  input:hover {
    border-bottom-color: var(--color-border);
  }

  /* With no path yet it is the one thing to do, so it is seen to be a box. */
  .first input {
    padding-inline: var(--space-3);
    border-color: var(--color-border-strong);
    border-radius: var(--radius-md);
    background-color: var(--color-surface);
  }

  .first .next__n {
    color: var(--color-text);
  }

  input::placeholder {
    color: var(--color-text-secondary);
    opacity: 1;
  }

  input:focus-visible {
    border-radius: var(--radius-sm);
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-1);
    box-shadow: none;
  }

  /* There from the first letter on. The keyboard's own key does the same. */
  .next__add:not([data-on]):not(:focus-within) {
    opacity: 0;
    pointer-events: none;
  }

  @container path (min-width: 34rem) {
    .next {
      grid-template-columns: var(--space-11) minmax(0, 1fr) auto;
      gap: var(--space-3);
    }
  }
</style>
