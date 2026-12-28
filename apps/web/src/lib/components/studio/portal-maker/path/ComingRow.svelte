<!--
  @component ComingRow

  A file on its way into a stage, before there is a piece for it.

  @prop coming   The file
  @prop onletgo  Take the row away, after it stopped
-->
<script lang="ts">
  import { AlertTriangleIcon } from '$lib/components/ui/Icon';
  import type { Coming } from '$lib/portal-maker/pieces.svelte';
  import * as m from '$paraglide/messages';
  import PieceThumb from './PieceThumb.svelte';

  interface Props {
    coming: Coming;
    onletgo: () => void;
  }
  const { coming, onletgo }: Props = $props();
</script>

<li class="coming">
  <span class="coming__pic"><PieceThumb picture={null} kind={coming.kind} waits /></span>
  <div>
    <b>{coming.title}</b>
    {#if coming.step === 'stopped'}
      <p class="coming__warn" role="alert">
        <AlertTriangleIcon size={15} />
        {coming.message ?? m.portal_maker_path_piece_stopped()}
      </p>
    {:else}
      <p>
        <progress max="100" value={coming.percent}></progress>
        {m.portal_maker_path_piece_sending({ percent: coming.percent })}
      </p>
    {/if}
  </div>
  {#if coming.step === 'stopped'}
    <button type="button" onclick={onletgo}>{m.portal_maker_path_piece_let_go()}</button>
  {/if}
</li>

<style>
  .coming {
    display: grid;
    grid-template-columns: var(--space-16) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-3);
    padding-block: var(--space-2);
    padding-inline-start: var(--space-9);
    border-top: var(--border-width) var(--border-style) var(--color-border);
  }

  .coming__pic {
    aspect-ratio: 3 / 2;
  }

  b {
    display: block;
    font-family: var(--font-heading);
    font-weight: var(--font-semibold);
    color: var(--color-text);
    overflow-wrap: anywhere;
  }

  p {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--space-3);
    margin: 0;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  .coming__warn {
    flex-wrap: nowrap;
    gap: var(--space-1);
    color: var(--color-text);
  }

  .coming__warn :global(svg) {
    flex: none;
    color: var(--color-warning);
  }

  progress {
    width: 8rem;
    height: var(--space-1);
    accent-color: var(--color-interactive);
  }

  button {
    min-height: var(--space-11);
    padding-inline: var(--space-2);
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    text-decoration: underline;
    cursor: pointer;
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
