<!--
  @component Who is signed in, at the top of You: their picture, their name,
  and the form that changes both in the name's place. What the form does is
  `$lib/you/edit-profile.svelte`, as on today's page.
-->
<script lang="ts">
  import { saveYourProfile } from '$lib/remote/you-profile.remote';
  import type { LayoutUser } from '$lib/types';
  import { createProfileEdit, type ProfileRefusal } from '$lib/you/edit-profile.svelte';
  import * as m from '$paraglide/messages';
  import Face from './Face.svelte';
  import { opensAsPicture } from './picture';

  const { user, orgName }: { user: LayoutUser; orgName: string } = $props();
  const uid = $props.id();

  let file = $state<HTMLInputElement | null>(null);
  let nameInput = $state<HTMLInputElement | null>(null);
  let button = $state<HTMLButtonElement | null>(null);

  const edit = createProfileEdit({
    user: () => user,
    file: () => file,
    toName: () => {
      nameInput?.focus({ preventScroll: true });
      if (!edit.failed) nameInput?.select();
    },
    toEdit: () => button?.focus({ preventScroll: true }),
    removed: m.drawn_you_pic_removed,
    takes: opensAsPicture,
  });

  const SAID: Record<ProfileRefusal, () => string> = {
    '': () => '',
    empty: m.you_name_needed,
    save: m.you_save_failed,
    picture: m.drawn_you_pic_not,
  };
  /** It is the name that was refused, or the save: never the picture. */
  const nameRefused = $derived(edit.failed === 'empty' || edit.failed === 'save');

  /** Letters in its longest word: the name is as large as that leaves room for. */
  const longest = $derived(Math.max(4, ...user.name.split(/[\s-]+/).map((word) => word.length)));

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !edit.busy) edit.stop();
  }

  function remove() {
    edit.remove();
    // Its button is gone with the picture.
    file?.focus({ preventScroll: true });
  }
</script>

<header class="dr-top yu__top">
  <Face src={edit.shown} />
  <div>
    {#if edit.editing}
      <form
        class="yu__e"
        aria-labelledby="{uid}-h"
        enctype="multipart/form-data"
        novalidate
        aria-busy={edit.busy}
        {onkeydown}
        {...edit.form}
      >
        <h1 class="hid" id="{uid}-h">{m.drawn_you_edit()}</h1>
        <label class="yu__f">
          <span>{m.you_name()}</span>
          <input
            {...saveYourProfile.fields.name.as('text')}
            value={user.name}
            autocomplete="name"
            maxlength="255"
            readonly={edit.busy}
            aria-invalid={nameRefused ? 'true' : undefined}
            aria-describedby="{uid}-say {uid}-err"
            bind:this={nameInput}
          />
        </label>
        <p class="yu__p" id="{uid}-say">{m.you_name_line({ org: orgName })}</p>
        <div class="yu__pics">
          <label class="yu__q ink-under" data-off={edit.busy ? '' : undefined}>
            <input
              {...saveYourProfile.fields.avatar.as('file')}
              class="hid"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={edit.busy}
              aria-describedby="{uid}-hint"
              bind:this={file}
              onchange={edit.picked}
            />
            <span>{edit.shown ? m.you_pic_change() : m.you_pic_add()}</span>
          </label>
          {#if edit.shown}
            <button type="button" class="yu__q ink-under" disabled={edit.busy} onclick={remove}>{m.you_pic_remove()}</button>
          {/if}
          <input {...saveYourProfile.fields.removeAvatar.as('checkbox')} checked={edit.removed} hidden />
        </div>
        <p class="yu__p" id="{uid}-hint">{m.you_pic_hint()}</p>
        <p class="yu__err" id="{uid}-err" role="alert">{SAID[edit.failed]()}</p>
        <div class="yu__act">
          <!-- Said to be off while it saves, never `disabled`: that would drop the focus. -->
          <button type="submit" class="dr-btn" aria-disabled={edit.busy} onclick={(event) => edit.busy && event.preventDefault()}>
            {edit.busy ? m.you_saving() : m.you_save()}
          </button>
          <button type="button" class="yu__q ink-under" disabled={edit.busy} onclick={edit.stop}>{m.you_cancel()}</button>
        </div>
      </form>
    {:else}
      <h1 style:--yu-long={longest}>{user.name}</h1>
      <p class="yu__say">{m.you_signed_in({ account: m.you_account_link() })}</p>
      <button type="button" class="yu__q ink-under" bind:this={button} onclick={edit.start}>{m.drawn_you_edit()}</button>
    {/if}
  </div>
</header>
