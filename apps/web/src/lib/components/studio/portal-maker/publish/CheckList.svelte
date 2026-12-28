<!--
  @component CheckList

  What a portal has, and what it still wants, each with the one press that puts
  it right: here, or on the step where it is written.

  @prop fine    What is there already
  @prop checks  What is missing, or worth a look
  @prop doing   What is being done here now, by its key
  @prop onfix   Put one right
-->
<script lang="ts">
  import { AlertTriangleIcon, CheckIcon } from '$lib/components/ui/Icon';
  import type { Check } from '$lib/portal-maker/checks';
  import * as m from '$paraglide/messages';

  interface Props {
    fine?: readonly string[];
    checks: readonly Check[];
    doing?: (check: Check) => boolean;
    onfix: (check: Check) => void;
  }
  const { fine = [], checks, doing, onfix }: Props = $props();
  const uid = $props.id();
</script>

<ul class="checks">
  {#each fine as text (text)}
    <li class="checks__fine"><CheckIcon size={18} /><span>{text}</span></li>
  {/each}
  {#each checks as check, i (check.key)}
    {@const busy = !!doing?.(check)}
    <li>
      <AlertTriangleIcon size={18} />
      <span id="{uid}-{i}">{check.text}</span>
      {#if check.act}
        <!-- "Publish it" is said of a practice here, and of the portal below. -->
        <button
          type="button"
          aria-describedby="{uid}-{i}"
          aria-disabled={busy}
          onclick={() => busy || onfix(check)}
        >
          {busy ? m.portal_maker_check_publishing_it() : check.act}
        </button>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .checks {
    margin: 0;
    padding: 0;
    border-top: var(--border-width) var(--border-style) var(--color-border);
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    min-height: var(--space-14);
    padding-block: var(--space-2);
    border-bottom: var(--border-width) var(--border-style) var(--color-border);
    color: var(--color-text);
    overflow-wrap: anywhere;
  }

  li > :global(svg) {
    color: var(--color-warning);
  }

  .checks__fine,
  .checks__fine > :global(svg) {
    color: var(--color-text-secondary);
  }

  button {
    min-height: var(--space-11);
    padding-inline: var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  button:hover:not([aria-disabled='true']) {
    background-color: var(--color-surface-secondary);
  }

  button[aria-disabled='true'] {
    color: var(--color-text-secondary);
    cursor: default;
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  @media (--below-sm) {
    li {
      grid-template-columns: max-content minmax(0, 1fr);
    }

    button {
      grid-column: 2;
      justify-self: start;
    }
  }
</style>
