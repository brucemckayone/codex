<!--
  @component WayIn

  One way into a portal: what it is, and whether it is on. What belongs to it is
  only there while it is.

  @prop title     What it is called
  @prop sub       What it means for the one who pays
  @prop on        It is on
  @prop onswitch  Turn it on, or off. Without it there is nothing to turn
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Switch } from '$lib/components/ui';

  interface Props {
    title: string;
    sub: string;
    on: boolean;
    onswitch?: (on: boolean) => void;
    children: Snippet;
  }
  const { title, sub, on, onswitch, children }: Props = $props();
  const id = $props.id();
</script>

<section class="way" aria-labelledby={id}>
  <div class="way__head">
    <div>
      <h2 {id}>{title}</h2>
      <p>{sub}</p>
    </div>
    {#if onswitch}
      <Switch checked={on} aria-labelledby={id} onCheckedChange={onswitch} />
    {/if}
  </div>
  {#if on || !onswitch}
    <div class="way__body">{@render children()}</div>
  {/if}
</section>

<style>
  .way {
    display: grid;
    gap: var(--space-4);
    padding-block: var(--space-6);
    border-top: var(--border-width) var(--border-style) var(--color-border);
  }

  .way__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-5);
  }

  /* A finger needs more room than the switch takes up. */
  .way__head :global(.switch)::after {
    position: absolute;
    inset: calc(-1 * var(--space-3));
    content: '';
  }

  /* With its class: the brand has a rule for headings as strong as `h2` alone. */
  .way h2 {
    margin: 0;
    font-size: var(--text-lg);
    color: var(--color-text);
  }

  p {
    margin: 0;
    max-width: 58ch;
    color: var(--color-text-secondary);
  }

  .way__body {
    display: grid;
    gap: var(--space-3);
  }
</style>
