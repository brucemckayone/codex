<!--
  @component SeeIt

  The portal's page as a visitor has it, over the whole screen. Where changes
  wait to be published, both can be looked at: with them, and as it is now.

  @prop maker  The portal being worked on
-->
<script lang="ts">
  import { ArrowLeftIcon } from '$lib/components/ui/Icon';
  import type { Maker } from '$lib/portal-maker/maker.svelte';
  import { portalHref } from '$lib/portal-maker/row-words';
  import * as m from '$paraglide/messages';
  import PageBeside from './PageBeside.svelte';

  interface Props {
    maker: Maker;
  }
  const { maker }: Props = $props();

  let asLive = $state(false);
  const two = $derived(!!maker.live && maker.changes > 0);
</script>

<div class="see" data-studio-fullbleed>
  <header>
    <a href={portalHref(maker.id, 'page')}><ArrowLeftIcon size={18} />{m.portal_maker_see_back()}</a>
    {#if two}
      <div role="group" aria-label={m.portal_maker_see_which()}>
        <button type="button" aria-pressed={!asLive} onclick={() => (asLive = false)}>
          {m.portal_maker_see_draft()}
        </button>
        <button type="button" aria-pressed={asLive} onclick={() => (asLive = true)}>
          {m.portal_maker_see_live()}
        </button>
      </div>
    {:else}
      <p>{maker.state === 'live' ? m.portal_maker_see_same() : m.portal_maker_see_only()}</p>
    {/if}
  </header>
  <PageBeside portal={two && asLive ? maker.shownLive : maker.shown} start="desktop" whole />
</div>

<style>
  .see {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    height: 100dvh;
    background-color: var(--color-background);
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 var(--space-4);
    min-height: var(--space-12);
    padding-inline: var(--space-3);
    border-bottom: var(--border-width) var(--border-style) var(--color-border);
  }

  p {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  a,
  button {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--space-11);
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    text-decoration: none;
    cursor: pointer;
  }

  button {
    padding-inline: var(--space-3);
    border-bottom: var(--border-width-thick) solid transparent;
    color: var(--color-text-secondary);
  }

  button[aria-pressed='true'] {
    border-color: var(--color-text);
    color: var(--color-text);
    font-weight: var(--font-medium);
  }

  :is(a, button):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--space-0-5));
  }
</style>
