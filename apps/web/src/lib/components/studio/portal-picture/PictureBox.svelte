<!--
  @component PictureBox

  One picture a portal's drawn page shows: a stage's own, or the guide's
  photograph. Saved the moment it is chosen, as the cover is, so it can fail
  on its own: then the picture that was there stays, and the box says why.

  It never claims more than was read. `url` left undefined is "not known", so
  nothing is said and nothing can be pressed; only `null` is "no picture".

  A creator can go on while a picture uploads. What comes back is handed over
  with the place it was sent from, never the one on screen by then, and a
  failure with the box gone is said in a toast.
-->
<script lang="ts">
  import { MAX_IMAGE_SIZE_BYTES } from '@codex/validation/pure';
  import { onDestroy, tick } from 'svelte';
  import { toast } from '$lib/components/ui/Toast/toast-store';
  import {
    removePortalPicture,
    uploadPortalPictureForm,
  } from '$lib/remote/journeys.remote';
  import { cappedSizes, getThumbnailSrcset } from '$lib/utils/image';
  import { shrinkPhotoAndSubmit } from '$lib/utils/shrink-photo';
  import * as m from '$paraglide/messages';

  interface Props {
    pageId: string;
    /** The stage it is of; left out, it is the guide's photograph. */
    stageId?: string;
    title: string;
    /** Where on the page it is shown, when that is not plain from where the box stands. */
    where?: string | null;
    /** What it says with no picture: what the page shows instead. */
    empty: string;
    /** The label of the button that chooses the first one. */
    choose: string;
    /** The picture, `null` for none, undefined while that is not known. */
    url: string | null | undefined;
    /** What stands on the page until one is chosen. */
    standIn?: string | null;
    /** Why there can be no picture yet; said in place of the buttons. */
    blocked?: string | null;
    /** The new picture or `null`, and the place it was sent from. */
    onChange: (
      url: string | null,
      from: { pageId: string; stageId?: string }
    ) => void;
  }

  const {
    pageId,
    stageId,
    title,
    where = null,
    empty,
    choose,
    url,
    standIn = null,
    blocked = null,
    onChange,
  }: Props = $props();

  const id = $props.id();
  // A box is of one place for its life: whoever shows it keys it on the stage.
  // svelte-ignore state_referenced_locally
  const upload = uploadPortalPictureForm.for(stageId ?? 'guide');
  const maxMb = String(Math.round(MAX_IMAGE_SIZE_BYTES / 1024 / 1024));

  let fileInput = $state<HTMLInputElement | null>(null);
  let chooser = $state<HTMLButtonElement | null>(null);
  let removing = $state(false);
  let done = $state('');
  let failure = $state<string | null>(null);
  let broken = $state<string | null>(null);

  const busy = $derived(upload.pending > 0 || removing);
  const shown = $derived(url ?? (url === null ? standIn : null));

  let here = true;
  onDestroy(() => (here = false));

  function fail(words: string): void {
    if (here) failure = words;
    else toast.error(words);
  }

  function start(): { pageId: string; stageId?: string } {
    failure = null;
    done = '';
    return { pageId, stageId };
  }

  async function remove(): Promise<void> {
    const from = start();
    const tell = onChange;
    removing = true;
    try {
      const result = await removePortalPicture({
        ...from,
        for: from.stageId ? 'stage' : 'guide',
      });
      if (result.outcome === 'failed') {
        fail(result.message);
        return;
      }
      tell(null, from);
      done = m.studio_portal_picture_removed();
    } catch {
      fail(m.studio_portal_picture_remove_failed());
    } finally {
      removing = false;
    }
    // The button just pressed has gone with the picture.
    await tick();
    if (here) chooser?.focus();
  }
</script>

<div class="picture" role="group" aria-labelledby="{id}-label">
  <span class="picture__label" id="{id}-label">{title}</span>
  {#if where}<p class="picture__words" data-note="where">{where}</p>{/if}

  {#if shown && shown !== broken}
    <div class="picture__frame" data-stand-in={url ? undefined : ''}>
      <img
        class="picture__img"
        src={shown}
        srcset={getThumbnailSrcset(shown) || undefined}
        sizes={cappedSizes(100, '23.75rem')}
        alt=""
        onerror={() => (broken = shown)}
      />
    </div>
  {:else if url}
    <p class="picture__words" data-note="broken">{m.studio_portal_picture_broken()}</p>
  {/if}

  {#if url === null}
    <p class="picture__words" data-note="empty">{empty}</p>
  {/if}

  {#if blocked}
    <p class="picture__words" data-note="blocked">{blocked}</p>
  {:else}
    <form
      class="picture__actions"
      enctype="multipart/form-data"
      {...upload.enhance(async ({ form, submit }) => {
        const from = start();
        const tell = onChange;
        try {
          await submit();
        } catch {
          // Every refusal a creator can act on is a result, in the server's
          // words; what is thrown has none for them.
          fail(m.studio_portal_picture_failed());
          return;
        } finally {
          // Picking the same file again must fire `change` again.
          form.reset();
        }
        const result = upload.result;
        if (result?.outcome === 'uploaded') {
          tell(result.pictureUrl, from);
          done = m.studio_portal_picture_saved();
        } else {
          fail(
            result?.message ??
              upload.fields.picture.issues()?.[0]?.message ??
              m.studio_portal_picture_failed()
          );
        }
      })}
    >
      <input {...upload.fields.pageId.as('hidden', pageId)} />
      <input {...upload.fields.for.as('hidden', stageId ? 'stage' : 'guide')} />
      {#if stageId}
        <input {...upload.fields.stageId.as('hidden', stageId)} />
      {/if}
      <!-- The button is the control and the input its mechanism: clipped, since
           Safari will not submit one that is `display: none`, and out of the
           tab order after the spread. -->
      <input
        bind:this={fileInput}
        class="picture__file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        {...upload.fields.picture.as('file')}
        tabindex="-1"
        aria-hidden="true"
        onchange={shrinkPhotoAndSubmit}
      />
      <button
        type="button"
        class="picture__btn"
        bind:this={chooser}
        disabled={busy || url === undefined}
        onclick={() => fileInput?.click()}
      >
        {upload.pending > 0
          ? m.studio_builder_media_uploading()
          : url
            ? m.studio_builder_media_replace()
            : choose}
      </button>
      {#if url}
        <button
          type="button"
          class="picture__btn picture__btn--quiet"
          disabled={busy}
          onclick={() => void remove()}
        >
          {m.studio_builder_media_remove()}
        </button>
      {/if}
    </form>
    <p class="picture__words">{m.studio_portal_picture_formats({ mb: maxMb })}</p>
  {/if}

  {#if failure}
    <p class="picture__failed" role="alert">{failure}</p>
  {/if}
  <!-- Always there, so a screen reader hears it change. -->
  <p class="picture__status" role="status">{done}</p>
</div>

<style>
  .picture {
    display: grid;
    gap: var(--space-2);
  }

  /* Not `__title`: the brand's heading colour is given to those. */
  .picture__label {
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    color: var(--color-text-secondary);
  }

  /* The tracks are the frame's own size: an automatic one grows with a tall
     picture, whose top and bottom are then cut off. */
  .picture__frame {
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
  }

  /* Not the creator's choice yet, so its frame is not drawn as if it were. */
  .picture__frame[data-stand-in] {
    border-style: dashed;
  }

  /* Whole, never cropped: each of the four pages gives it another shape. */
  .picture__img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: contain;
  }

  .picture__words,
  .picture__status {
    margin: 0;
    font-size: var(--text-xs);
    line-height: var(--leading-snug);
    color: var(--color-text-secondary);
  }

  .picture__status:empty {
    /* Out of the column's gaps, and still there to be spoken. */
    position: absolute;
  }

  .picture__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .picture__file {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }

  .picture__btn {
    min-block-size: var(--space-10);
    padding: var(--space-2) var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-md);
    background: var(--color-background);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    cursor: pointer;
    transition: var(--transition-colors);
  }

  .picture__btn--quiet {
    border-color: transparent;
    background: none;
    color: var(--color-text-secondary);
  }

  .picture__btn:hover:not(:disabled) {
    background-color: var(--color-surface-secondary);
    color: var(--color-text);
  }

  .picture__btn:disabled {
    cursor: not-allowed;
    opacity: var(--opacity-60);
  }

  .picture__btn:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .picture__failed {
    margin: 0;
    padding: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-status-warning-border);
    border-radius: var(--radius-md);
    background-color: var(--color-status-warning-surface);
    font-size: var(--text-xs);
    line-height: var(--leading-normal);
    color: var(--color-status-warning-text);
  }
</style>
