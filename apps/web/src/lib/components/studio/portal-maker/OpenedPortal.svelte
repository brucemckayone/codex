<!--
  @component OpenedPortal

  Reads one portal and keeps it open while its creator goes from step to step.

  IT IS READ ONCE. From then on the maker holds it, and what it saves is what
  the server has. A portal that isn't here, and one that couldn't be read, are
  two answers: only the second can be tried again.

  @prop id    The portal
  @prop org   The space it is made in
  @prop step  What is shown of it: a step, or its page as a visitor has it
-->
<script lang="ts">
  import type { OpenPortal } from '@codex/shared-types';
  import { onDestroy } from 'svelte';
  import { goto } from '$app/navigation';
  import { toast } from '$lib/components/ui/Toast/toast-store';
  import { createMaker, type Maker as Opened, type MakerOrg } from '$lib/portal-maker/maker.svelte';
  import { createMakerServer } from '$lib/portal-maker/maker-server';
  import { notHere } from '$lib/portal-maker/not-here';
  import { type MakerStep, portalHref } from '$lib/portal-maker/row-words';
  import { copyPortal, openPortal } from '$lib/remote/portal-maker.remote';
  import { queryErrorMessage, readFreshQuery } from '$lib/remote/query-result';
  import * as m from '$paraglide/messages';
  import Maker from './Maker.svelte';
  import SeeIt from './SeeIt.svelte';

  interface Props {
    id: string;
    org: MakerOrg;
    step: MakerStep | 'see';
  }
  const { id, org, step }: Props = $props();

  let maker = $state.raw<Opened | null>(null);
  let why = $state<'reading' | 'missing' | 'failed'>('reading');
  let message = $state('');
  let left = false;

  async function open(): Promise<void> {
    why = 'reading';
    let portal: OpenPortal | null;
    try {
      portal = await readFreshQuery(openPortal(id));
    } catch (cause) {
      message = queryErrorMessage(cause, '') ?? '';
      why = 'failed';
      return;
    }
    if (left) return;
    if (portal) maker = createMaker(portal, org, createMakerServer(id, org.id));
    else why = 'missing';
  }
  void open();

  onDestroy(() => {
    left = true;
    const gone = maker;
    // What was typed a moment ago is sent, and not when its second is over.
    // After this: while a component goes, Svelte still gives what stood before
    // the last change, and that is what would be saved.
    queueMicrotask(() => {
      void gone?.desk.flush();
      gone?.dispose();
    });
  });

  let copying = false;
  async function copy(): Promise<void> {
    if (copying) return;
    copying = true;
    // The copy is made of what the server has.
    const kept = await maker?.desk.flush();
    const made = kept?.ok
      ? await copyPortal(id).catch(() => ({ ok: false as const, message: undefined }))
      : { ok: false as const, message: undefined };
    copying = false;
    if (made.ok === false) {
      toast.error(made.message ?? m.portal_maker_copy_failed());
      return;
    }
    toast.success(m.portal_maker_copied());
    await goto(portalHref(made.id));
  }
</script>

<!-- What couldn't be sent without a network goes as soon as there is one. -->
<svelte:window ononline={() => void maker?.desk.flush()} />
<svelte:head>
  <title>{maker?.desk.doc.title || m.portal_maker_list_title()} | {org.name}</title>
</svelte:head>

{#if maker && step === 'see'}
  <SeeIt {maker} />
{:else if maker && step !== 'see'}
  <Maker
    {maker}
    {step}
    acts={{ oncopy: () => void copy(), onsale: notHere, onfront: notHere, ondelete: notHere }}
  >
    <div class="soon">
      <h2>{m.portal_maker_publish_soon()}</h2>
      <p>{m.portal_maker_publish_soon_body()}</p>
    </div>
  </Maker>
{:else if why === 'reading'}
  <div class="opening" data-studio-fullbleed aria-busy="true">
    <p role="status">{m.portal_maker_open_reading()}</p>
  </div>
{:else}
  <div class="opening" data-studio-fullbleed role={why === 'failed' ? 'alert' : undefined}>
    <h1>
      {why === 'failed' ? m.portal_maker_open_failed() : m.portal_maker_open_missing()}
    </h1>
    <p>
      {why === 'failed'
        ? message || m.portal_maker_list_failed_body()
        : m.portal_maker_open_missing_body()}
    </p>
    {#if why === 'failed'}
      <button type="button" onclick={() => void open()}>{m.portal_maker_list_again()}</button>
    {/if}
    <a href="/studio/portals">{m.portal_maker_bar_all()}</a>
  </div>
{/if}

<style>
  .opening {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--space-3);
    min-height: 100dvh;
    padding: var(--space-6);
    background-color: var(--color-background);
    text-align: center;
  }

  /* With their class: the brand has a rule for headings as strong as `h2` alone. */
  .opening h1,
  .soon h2 {
    margin: 0;
    font-size: var(--text-xl);
    color: var(--color-text);
  }

  p {
    max-width: 52ch;
    margin: 0;
    color: var(--color-text-secondary);
  }

  .soon {
    display: grid;
    gap: var(--space-2);
  }

  :is(.opening button, .opening a) {
    display: inline-flex;
    align-items: center;
    min-height: var(--space-11);
    padding-inline: var(--space-4);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  .opening button {
    border: var(--border-width) var(--border-style) var(--color-border-strong);
  }

  .opening :is(button, a):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
