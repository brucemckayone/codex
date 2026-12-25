<!--
  @component BrandEditorLook

  Which look an org's pages wear: today's, or a drawn one. Which pages have a
  drawn version is `$lib/look/pages`' to say, and the line under the title
  names them, so it changes when that list does. The rail
  offers it only where the space may choose (`mayChooseLook`), and the choice
  goes to the draft through `withLook`, so it previews like any other edit and
  Today's is simply the absence of the key.

  A drawn look brings its own colours and fonts, and the brand's stand aside
  for it. That is said here while it is on, because every other control in the
  rail would otherwise seem broken on those pages.
-->
<script lang="ts">
  import { LOOKS, type Look } from '@codex/validation/pure';
  import { brandEditor } from '$lib/brand-editor';
  import { withLook } from '$lib/brand-editor/look-choice';
  import { lookIn } from '$lib/look/look';
  import { LOOK_WORDS } from './look-words';

  interface Props {
    /** The org's slug: what its look is depends on whether it may have one. */
    slug: string;
  }

  const { slug }: Props = $props();

  const uid = $props.id();

  const overrides = $derived(brandEditor.pending?.tokenOverrides ?? {});
  const look = $derived(lookIn(slug, overrides));

  function choose(next: Look): void {
    brandEditor.updateField('tokenOverrides', withLook(overrides, next));
  }
</script>

<div class="look">
  <fieldset class="look__group">
    <legend class="look__legend">How your pages look</legend>
    <p class="look__help" id="{uid}-help">
      Changes the pages people see once they are inside, and each portal’s own page. Your
      words, pictures and prices stay as they are.
    </p>
    <div class="look__opts">
      {#each LOOKS as value (value)}
        <label class="look__opt">
          <input
            type="radio"
            name="{uid}-look"
            {value}
            checked={look === value}
            aria-describedby="{uid}-help"
            onchange={() => choose(value)}
          />
          <span><b>{LOOK_WORDS[value].label}</b><i>{LOOK_WORDS[value].says}</i></span>
        </label>
      {/each}
    </div>
  </fieldset>

  <!-- Always here, so a screen reader hears it when Drawn is chosen. -->
  <p class="look__note" aria-live="polite">
    {#if look !== 'today'}
      Drawn has its own colours and fonts, so your colour and font settings change nothing
      on those pages while it is on. They are kept for when you switch back.
    {/if}
  </p>
</div>

<style>
  .look {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .look__group {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }

  .look__legend {
    padding: 0;
    margin-block-end: var(--space-1);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    color: var(--color-text-muted);
    text-transform: uppercase;
    letter-spacing: var(--tracking-wider);
  }

  .look__help,
  .look__note {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .look__note {
    color: var(--color-text);
  }

  .look__opts {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .look__opt {
    display: flex;
    gap: var(--space-2);
    padding: var(--space-2);
    border: var(--border-width) var(--border-style) var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    cursor: pointer;
    transition: var(--transition-colors);
  }

  /* The whole choice is ringed, below, so the button inside it is not. */
  .look__opt input {
    flex: none;
    align-self: flex-start;
    margin: var(--space-0-5) 0 0;
  }

  /* base.css gives every input a text box's glow on focus, a radio too. */
  .look__opt input:focus {
    outline: none;
    box-shadow: none;
  }

  .look__opt:has(input:checked) {
    border-color: var(--color-interactive);
    background: var(--color-interactive-subtle);
  }

  .look__opt:has(input:focus-visible) {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }

  .look__opt span {
    display: flex;
    flex-direction: column;
    gap: var(--space-0-5);
    min-width: 0;
  }

  .look__opt b {
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  .look__opt i {
    font-size: var(--text-xs);
    font-style: normal;
    color: var(--color-text-secondary);
  }
</style>
