<!--
  @component YouProfile

  Your profile, at the top of You (Codex-4mxee.10.7; home-you round U1,
  kit/you.js `profileHead`): your picture (or initial) and name, "Signed in
  with your Revelations account", and Edit your profile. Editing turns the
  same place into a form, in H's words:

  - the picture: Change picture or Add a picture (a preview at once; Save
    sends it), and Remove (with Undo until saved);
  - your name: the Revelations account's, the same on every org (it says so);
  - Save says Saving and is disabled; a failure keeps what was typed and
    says so under the name.

  One form, one Save (`saveYourProfile`: the picture first, then the name).
  After a save the layout is read again, so the frame's name and picture
  (the sidebar's foot, the top bar's You) follow.
-->
<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { AlertCircleIcon } from '$lib/components/ui/Icon';
  import { toast } from '$lib/components/ui/Toast';
  import { saveYourProfile } from '$lib/remote/you-profile.remote';
  import { sent } from '$lib/utils/remote-form';
  import type { LayoutUser } from '$lib/types';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import '$lib/components/membership/membership.css';

  interface Props {
    user: LayoutUser;
    orgName: string;
  }

  const { user, orgName }: Props = $props();

  const uid = $props.id();

  let editing = $state(false);
  let failed = $state<'' | 'empty' | 'save'>('');
  /** The picture shown while editing: the saved one, a new one, or none. */
  let preview = $state<string | null>(null);
  let removed = $state(false);
  let fileInput = $state<HTMLInputElement | null>(null);
  let nameInput = $state<HTMLInputElement | null>(null);
  let editButton = $state<HTMLButtonElement | null>(null);

  const saved = $derived(user.image ? getThumbnailUrl(user.image, 'md') : null);
  const shown = $derived(editing ? (removed ? null : (preview ?? saved)) : saved);
  const initial = $derived((Array.from(user.name.trim())[0] ?? '').toUpperCase());
  const busy = $derived(saveYourProfile.pending > 0);

  function forget() {
    if (preview) URL.revokeObjectURL(preview);
    preview = null;
  }

  function startEditing() {
    editing = true;
    failed = '';
    removed = false;
    forget();
    requestAnimationFrame(() => nameInput?.focus());
  }

  function stopEditing() {
    editing = false;
    failed = '';
    removed = false;
    forget();
    requestAnimationFrame(() => editButton?.focus());
  }

  // Shrunk as it is picked, as every still upload is (Codex-kk9nv.12): the
  // save then sends the redrawn photo, within what the server takes. Read
  // when a picture is picked, so You's first load does not carry it.
  async function picked(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const { shrinkPhotoInput } = await import('$lib/utils/shrink-photo');
    const file = await shrinkPhotoInput(input);
    if (!file) return;
    const had = shown !== null;
    forget();
    preview = URL.createObjectURL(file);
    removed = false;
    toast.info(had ? m.you_pic_changed() : m.you_pic_added());
  }

  function remove() {
    const hadFile = preview;
    removed = true;
    if (fileInput) fileInput.value = '';
    preview = null;
    toast.add({
      title: m.you_pic_removed(),
      variant: 'neutral',
      action: {
        label: m.you_undo(),
        onPress: () => {
          removed = false;
          if (hadFile) URL.revokeObjectURL(hadFile);
        },
      },
    });
  }

  const enhanced = saveYourProfile.enhance(async ({ data, submit }) => {
    const name = (data.name ?? '').trim();
    if (!name) {
      failed = 'empty';
      nameInput?.focus();
      return;
    }
    failed = '';
    // Not sent: there is no result, which the form says below.
    await sent(submit, () => {});
    if (saveYourProfile.result?.ok) {
      stopEditing();
      toast.success(m.you_saved());
      await invalidateAll();
      return;
    }
    failed = 'save';
    nameInput?.focus();
  });
</script>

{#if !editing}
  <header class="you-id">
    <span class="you-face" aria-hidden="true">
      {#if shown}
        <img src={shown} alt="" />
      {:else}
        {initial}
      {/if}
    </span>
    <div class="you-id__words">
      <h1 class="you-id__name">{user.name}</h1>
      <p class="mem-quiet">{m.you_signed_in({ account: m.you_account_link() })}</p>
    </div>
    <p class="you-id__act">
      <button
        type="button"
        class="mem-btn"
        data-v="quiet"
        aria-expanded="false"
        bind:this={editButton}
        onclick={startEditing}
      >
        {m.you_edit_profile()}
      </button>
    </p>
  </header>
{:else}
  <form
    class="mem-edit"
    aria-labelledby="{uid}-h"
    enctype="multipart/form-data"
    novalidate
    aria-busy={busy}
    {...enhanced}
  >
    <h1 class="mem-edit__h" id="{uid}-h">{m.you_profile()}</h1>
    <div class="mem-edit__pic">
      <span class="you-face" aria-hidden="true">
        {#if shown}
          <img src={shown} alt="" />
        {:else}
          {initial}
        {/if}
      </span>
      <div class="mem-edit__picacts">
        <span>
          <label class="mem-more" class:you-off={busy} for="{uid}-pic">
            {shown ? m.you_pic_change() : m.you_pic_add()}
          </label>
          {#if shown}
            <button type="button" class="mem-more" disabled={busy} onclick={remove}>{m.you_pic_remove()}</button>
          {/if}
        </span>
        <p class="mem-quiet">{m.you_pic_hint()}</p>
      </div>
      <input
        {...saveYourProfile.fields.avatar.as('file')}
        id="{uid}-pic"
        class="sr-only"
        accept="image/jpeg,image/png,image/webp,image/gif"
        disabled={busy}
        bind:this={fileInput}
        onchange={picked}
      />
      <input {...saveYourProfile.fields.removeAvatar.as('checkbox')} checked={removed} hidden />
    </div>
    <label class="mem-field">
      <span class="mem-field__label">{m.you_name()}</span>
      <input
        {...saveYourProfile.fields.name.as('text')}
        class="mem-input"
        value={user.name}
        autocomplete="name"
        maxlength="255"
        readonly={busy}
        aria-invalid={failed ? 'true' : undefined}
        aria-describedby={failed ? `${uid}-err` : undefined}
        bind:this={nameInput}
      />
    </label>
    <p class="mem-quiet">{m.you_name_line({ org: orgName })}</p>
    {#if failed}
      <p class="mem-err" id="{uid}-err" role="alert">
        <AlertCircleIcon /><span>{failed === 'empty' ? m.you_name_needed() : m.you_save_failed()}</span>
      </p>
    {/if}
    <p class="mem-acts">
      <button type="submit" class="mem-btn" data-v="primary" disabled={busy}>
        {#if busy}<span class="mem-spin" aria-hidden="true"></span>{m.you_saving()}{:else}{m.you_save()}{/if}
      </button>
      <button type="button" class="mem-btn" data-v="quiet" disabled={busy} onclick={stopEditing}>{m.you_cancel()}</button>
    </p>
  </form>
{/if}

<style>
  /* H `ap-id`, kit/you.css `.yu-id`: the face large, the name beside it,
     Edit your profile at the end of the line. */
  .you-id {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4);
    min-inline-size: 0;
  }

  .you-id__words {
    flex: 1 1 16rem;
    min-inline-size: 0;
  }

  .you-id__name {
    margin: 0;
    color: var(--color-heading);
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    font-weight: var(--heading-weight, var(--font-semibold));
    line-height: var(--leading-tight);
    letter-spacing: var(--tracking-tight);
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  .you-id__act {
    margin: 0;
  }

  .you-face {
    display: grid;
    place-items: center;
    flex: none;
    inline-size: var(--space-16);
    block-size: var(--space-16);
    overflow: clip;
    border-radius: var(--radius-full);
    background: var(--color-interactive-subtle);
    color: var(--color-link);
    font-size: var(--text-2xl);
    font-weight: var(--font-semibold);
  }

  .you-face img {
    inline-size: 100%;
    block-size: 100%;
    max-inline-size: none;
    object-fit: cover;
  }

  label.mem-more {
    margin: 0;
    font-weight: inherit;
  }

  .mem-edit__pic:has(input[type='file']:focus-visible) label.mem-more {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }

  .you-off {
    opacity: var(--opacity-50);
    pointer-events: none;
  }
</style>
