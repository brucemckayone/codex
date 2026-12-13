<!--
  @component ForYouCardMenu

  Continue's "···" (Org Home epic 5, Codex-4mxee.5.2; prototype H round Y2,
  `cmenu=card`, decided 2026-11-30): plain dots in the card's own corner, in
  its own ink. Pressed, the card becomes its own menu: a dark sheet comes
  over the whole card, inside its box and corners, its words go, and the
  three actions come in their place. The dots turn into the close.

  Drawn as the card's `overlay` (ContentCard / StyledCard), so it takes each
  card style's corners. Closed, the sheet is `inert`: not there for a pointer,
  the keyboard or a reader. Esc, the close and an action all close it; Esc and
  the close hand the focus back to the dots.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { MoreHorizontalIcon, XIcon } from '$lib/components/ui/Icon';
  import * as m from '$paraglide/messages';

  interface Props {
    /** The card's title, for the menu's names. */
    title: string;
    /** The piece's own page. */
    detailsHref: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onRemove: () => void;
    onFinish: () => void;
  }

  const { title, detailsHref, open, onOpenChange, onRemove, onFinish }: Props =
    $props();

  const menuId = $props.id();
  let dotsEl: HTMLButtonElement | undefined = $state();
  let firstEl: HTMLAnchorElement | undefined = $state();

  async function toggle() {
    const next = !open;
    onOpenChange(next);
    if (next) {
      await tick();
      firstEl?.focus();
    }
  }

  function close() {
    onOpenChange(false);
    dotsEl?.focus();
  }

  function act(run: () => void) {
    onOpenChange(false);
    run();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    close();
  }
</script>

<div class="fy-cm" data-open={open ? '' : undefined} {onkeydown} role="presentation">
  <div class="fy-cm__sheet" id={menuId} role="group" aria-label={title} inert={!open}>
    <a class="fy-cm__act" href={detailsHref} bind:this={firstEl}>
      {m.for_you_card_details()}
    </a>
    <button class="fy-cm__act" type="button" onclick={() => act(onRemove)}>
      {m.for_you_card_remove()}
    </button>
    <button class="fy-cm__act" type="button" onclick={() => act(onFinish)}>
      {m.for_you_card_finished()}
    </button>
  </div>
  <button
    class="fy-cm__dots"
    type="button"
    bind:this={dotsEl}
    aria-expanded={open}
    aria-controls={menuId}
    aria-label={open ? m.for_you_card_close({ title }) : m.for_you_card_more({ title })}
    onclick={() => (open ? close() : toggle())}
  >
    <span class="fy-cm__glyph" data-glyph="dots"><MoreHorizontalIcon size={20} /></span>
    <span class="fy-cm__glyph" data-glyph="close"><XIcon size={20} /></span>
  </button>
</div>

<style>
  /* Over the whole card (its `article` is the box), above its link and any
     style's chrome. Closed, only the dots take a pointer. */
  .fy-cm {
    position: absolute;
    inset: 0;
    z-index: 4;
    border-radius: inherit;
    pointer-events: none;
  }

  .fy-cm__dots {
    position: absolute;
    inset-block-start: 0;
    inset-inline-end: 0;
    z-index: 2;
    display: grid;
    place-items: center;
    inline-size: var(--space-11);
    block-size: var(--space-11);
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--card-ink, currentColor);
    cursor: pointer;
    pointer-events: auto;
  }

  /* The dots carry a soft shadow of their own, so they hold over a picture. */
  .fy-cm__glyph {
    grid-area: 1 / 1;
    display: grid;
    filter: drop-shadow(0 0 var(--space-0-5) color-mix(in srgb, black 60%, transparent));
    transition: opacity var(--duration-fade) var(--ease-fade);
  }

  .fy-cm__glyph[data-glyph='close'],
  .fy-cm[data-open] .fy-cm__glyph[data-glyph='dots'] {
    opacity: 0;
  }

  .fy-cm[data-open] .fy-cm__glyph[data-glyph='close'] {
    opacity: 1;
  }

  .fy-cm__dots:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--space-2));
  }

  /* The card's own dark sheet, over the whole card. Its ink is the light one
     whatever the theme: the sheet is dark in both. */
  .fy-cm__sheet {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;
    gap: var(--space-0-5);
    padding: var(--space-2) var(--space-11) var(--space-2) var(--space-3);
    border-radius: inherit;
    background: color-mix(in oklab, var(--media-scrim) calc(var(--opacity-90) * 100%), transparent);
    color: var(--color-neutral-50);
    color-scheme: dark;
    opacity: 0;
    transition: opacity var(--duration-quick) var(--ease-quick);
  }

  .fy-cm[data-open] .fy-cm__sheet {
    opacity: 1;
    pointer-events: auto;
  }

  .fy-cm[data-open] .fy-cm__dots {
    color: var(--color-neutral-50);
  }

  .fy-cm__act {
    display: inline-flex;
    align-items: center;
    min-block-size: var(--space-9);
    padding-inline: var(--space-3);
    margin-inline-start: calc(-1 * var(--space-2));
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: inherit;
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    text-align: start;
    text-decoration: none;
    cursor: pointer;
    transition: background-color var(--duration-fade) var(--ease-fade);
  }

  .fy-cm__act:hover {
    background: color-mix(in oklab, currentColor 12%, transparent);
  }

  .fy-cm__act:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--border-width-thick));
  }
</style>
