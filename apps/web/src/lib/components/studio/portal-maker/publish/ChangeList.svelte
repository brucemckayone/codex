<!--
  @component ChangeList

  What was changed since the last publish: what visitors have, what they will
  have, and what it means for people inside. Each can be put back by itself.

  @prop changes    The changes, said
  @prop onputback  Undo one of them in the draft
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { SaidChange } from '$lib/portal-maker/change-words';
  import type { PortalChange } from '$lib/portal-maker/changes';
  import * as m from '$paraglide/messages';

  type Change = PortalChange & SaidChange;
  interface Props {
    changes: readonly Change[];
    onputback: (change: Change) => void;
  }
  const { changes, onputback }: Props = $props();

  let list: HTMLOListElement | undefined = $state();
  let said = $state('');

  /** The button that was pressed goes with its row: the next one has the cursor. */
  async function putBack(change: Change, i: number): Promise<void> {
    onputback(change);
    said = m.portal_maker_out_put_back_done({ title: change.title });
    await tick();
    const left = list?.querySelectorAll<HTMLElement>('button') ?? [];
    left[Math.min(i, left.length - 1)]?.focus();
  }
</script>

<ol bind:this={list} class="changes">
  {#each changes as change, i (change.what)}
    <li>
      <div>
        <h3>{change.title}</h3>
        {#each change.was as text, k (k)}
          <p class="changes__was"><span class="changes__say">{m.portal_maker_out_was({ text })}</span><s aria-hidden="true">{text}</s></p>
        {/each}
        {#each change.now as text, k (k)}<p class="changes__now">{text}</p>{/each}
        {#if change.note}
          {#each change.note.split('\n') as line, k (k)}<p>{line}</p>{/each}
        {/if}
      </div>
      <button
        type="button"
        aria-label={m.portal_maker_out_put_back_what({ title: change.title })}
        onclick={() => void putBack(change, i)}
      >
        {m.portal_maker_out_put_back()}
      </button>
    </li>
  {/each}
</ol>
<p class="changes__say" role="status">{said}</p>

<style>
  .changes {
    margin: 0;
    padding: 0;
    border-top: var(--border-width) var(--border-style) var(--color-border);
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
    gap: var(--space-2) var(--space-4);
    padding-block: var(--space-4);
    border-bottom: var(--border-width) var(--border-style) var(--color-border);
  }

  li > div {
    display: grid;
    gap: var(--space-1);
  }

  /* With their class: the brand has a rule for headings as strong as `h3` alone. */
  .changes h3 {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    color: var(--color-text);
  }

  p {
    margin: 0;
    max-width: 62ch;
    color: var(--color-text-secondary);
  }

  .changes__was,
  .changes__now {
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    line-height: var(--leading-snug);
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .changes__now {
    color: var(--color-text);
  }

  .changes__say {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  button {
    min-height: var(--space-11);
    padding-inline: var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font: inherit;
    text-decoration: underline;
    text-underline-offset: 0.2em;
    cursor: pointer;
  }

  button:hover {
    background-color: var(--color-surface-secondary);
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  @media (--below-sm) {
    li {
      grid-template-columns: minmax(0, 1fr);
    }

    button {
      justify-self: start;
      margin-inline-start: calc(-1 * var(--space-3));
    }
  }
</style>
