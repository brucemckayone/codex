<!--
  @component OldWords

  Every word of a portal's old page that has no place in the maker, by the part
  it stood in. Nobody but its creator is ever sent them. They are here to be
  read and copied, and nothing has to be done about them.

  @prop doc  The portal
-->
<script lang="ts">
  import type { PortalDoc } from '@codex/shared-types';
  import { oldWordsBy } from '$lib/portal-maker/old-page-words';
  import * as m from '$paraglide/messages';

  interface Props {
    doc: Pick<PortalDoc, 'oldWords'>;
  }
  const { doc }: Props = $props();
  const parts = $derived(oldWordsBy(doc));

  let fold: HTMLDetailsElement | undefined = $state();
  export function show(): void {
    if (!fold) return;
    fold.open = true;
    fold.scrollIntoView({ block: 'start' });
    fold.querySelector('summary')?.focus({ preventScroll: true });
  }
</script>

{#if parts.length}
  <details bind:this={fold} class="old">
    <summary>{m.portal_maker_old_words()}</summary>
    <!-- What is folded can't be a grid itself. -->
    <div class="old__in">
      <p>{m.portal_maker_old_words_help()}</p>
      {#each parts as { name, words } (name)}
        <section>
          <h3>{name}</h3>
          {#each words as { text, title }, i (i)}
            <p class="old__text">{title ? m.portal_maker_old_words_title({ text }) : text}</p>
          {/each}
        </section>
      {/each}
    </div>
  </details>
{/if}

<style>
  .old {
    scroll-margin-top: calc(var(--maker-top, 0px) + var(--space-4));
    border-top: var(--border-width) var(--border-style) var(--color-border);
  }

  summary {
    display: flex;
    align-items: center;
    min-height: var(--space-12);
    color: var(--color-text);
    cursor: pointer;
  }

  summary:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .old__in {
    display: grid;
    gap: var(--space-5);
    padding-bottom: var(--space-4);
  }

  section {
    display: grid;
    gap: var(--space-1);
  }

  .old h3 {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    color: var(--color-text);
  }

  p {
    margin: 0;
    max-width: 62ch;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .old__text {
    color: var(--color-text);
    white-space: pre-line;
    overflow-wrap: anywhere;
    user-select: text;
  }
</style>
