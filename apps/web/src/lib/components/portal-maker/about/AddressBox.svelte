<!--
  @component AddressBox

  Where a portal is on the web. The one thing here that is not part of the
  draft: a change is there at once, for visitors too. So it has a button of its
  own, and typing alone changes nothing.

  @prop before   What stands before the end of it, as people read it
  @prop slug     The end of it now
  @prop state    Whether visitors can have the old one
  @prop change   Change it; says why when it can't
  @prop oncopy   Copy the whole of it; false when the browser would not
-->
<script lang="ts">
  import type { PortalState } from '@codex/shared-types';
  import { Button } from '$lib/components/ui';
  import { finishedAddress, toAddress } from '$lib/portal-maker/address';
  import * as m from '$paraglide/messages';

  interface Props {
    before: string;
    slug: string;
    state: PortalState;
    change: (slug: string) => Promise<{ ok: true } | { ok: false; message?: string }>;
    oncopy: () => Promise<boolean>;
  }
  const { before, slug, state: portalState, change, oncopy }: Props = $props();

  const id = $props.id();
  /** What is being typed; null while it says the address itself. */
  let typed = $state<string | null>(null);
  let sending = $state(false);
  let trouble = $state('');
  let said = $state('');
  let box: HTMLInputElement | undefined = $state();

  const value = $derived(typed ?? slug);
  const other = $derived(finishedAddress(value) !== slug);

  function oninput(event: Event & { currentTarget: HTMLInputElement }): void {
    const field = event.currentTarget;
    const at = field.selectionStart ?? field.value.length;
    const next = toAddress(field.value);
    // Kept where the hand is: a letter changed in the middle leaves it there.
    const place = toAddress(field.value.slice(0, at)).length;
    if (next !== field.value) {
      field.value = next;
      field.setSelectionRange(place, place);
    }
    typed = next;
    trouble = '';
    said = '';
  }

  async function use(): Promise<void> {
    const next = finishedAddress(value);
    if (sending || next === slug) return;
    if (!next) {
      trouble = m.portal_maker_about_address_empty();
      box?.focus();
      return;
    }
    sending = true;
    trouble = '';
    const answer = await change(next).catch(() => ({ ok: false as const, message: undefined }));
    sending = false;
    if (answer.ok === false) {
      trouble = answer.message ?? m.portal_maker_about_address_failed();
      return;
    }
    typed = null;
    said = m.portal_maker_about_address_done();
    // Its button has gone.
    box?.focus();
  }
  function keepOld(): void {
    typed = null;
    trouble = '';
    box?.focus();
  }
  async function copy(): Promise<void> {
    said = (await oncopy()) ? m.portal_maker_about_address_copied() : '';
  }
</script>

<div class="address">
  <label for={id}>{before}</label>
  <input
    {id}
    bind:this={box}
    {value}
    aria-label={m.portal_maker_about_address_end()}
    aria-describedby="{id}-note"
    aria-invalid={trouble ? 'true' : undefined}
    autocapitalize="none"
    autocomplete="off"
    spellcheck="false"
    {oninput}
    onkeydown={(event) => {
      if (event.key === 'Enter' && !event.isComposing) void use();
      if (event.key === 'Escape' && other) keepOld();
    }}
  />
  {#if !other}
    <Button variant="ghost" size="sm" onclick={copy}>{m.portal_maker_about_address_copy()}</Button>
  {/if}
</div>
{#if other}
  <div class="address__acts">
    <Button size="sm" loading={sending} onclick={use}>{m.portal_maker_about_address_use()}</Button>
    <Button variant="ghost" size="sm" disabled={sending} onclick={keepOld}>
      {m.portal_maker_about_address_keep()}
    </Button>
  </div>
{/if}
{#if trouble}<p role="alert">{trouble}</p>{/if}
<p class="address__said" role="status">{said}</p>
<p id="{id}-note" class="address__note">
  {portalState === 'draft'
    ? m.portal_maker_about_address_draft()
    : m.portal_maker_about_address_live()}
</p>

<style>
  .address {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
  }

  label {
    color: var(--color-text-secondary);
    overflow-wrap: anywhere;
  }

  input {
    flex: 1 1 14rem;
    min-width: 0;
    min-height: var(--space-11);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background-color: var(--color-surface);
    color: var(--color-text);
    font: inherit;
  }

  input:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .address__acts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  p {
    margin: 0;
    color: var(--color-text);
  }

  .address__said:empty {
    display: none;
  }

  .address__note {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }
</style>
