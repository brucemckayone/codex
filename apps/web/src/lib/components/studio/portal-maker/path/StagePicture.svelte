<!--
  @component StagePicture

  A stage's own picture: the press that chooses one, and the one that takes it
  off. Optional, and it never holds anything else up.

  @prop name      What the stage is called
  @prop address   The kept picture's address, or null
  @prop sending   A new one is on its way
  @prop trouble   It could not be kept: the server's reason, or null
-->
<script lang="ts">
  import { ImageIcon } from '$lib/components/ui/Icon';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    name: string;
    address: string | null;
    sending: boolean;
    trouble: string | null | undefined;
    onchoose: (file: File) => void;
    onoff: () => void;
  }
  const { name, address, sending, trouble, onchoose, onoff }: Props = $props();

  let input: HTMLInputElement | undefined = $state();
  let chooser: HTMLButtonElement | undefined = $state();

  function pick(): void {
    const file = input?.files?.[0];
    // The same file can be chosen again: a second try after it failed.
    if (input) input.value = '';
    if (file) onchoose(file);
  }
  function off(): void {
    // The press goes with the picture.
    chooser?.focus();
    onoff();
  }
</script>

<div class="picture">
  <button
    type="button"
    class="picture__choose"
    class:empty={!address}
    bind:this={chooser}
    aria-label={address
      ? m.portal_maker_path_picture_change({ name })
      : m.portal_maker_path_picture_add({ name })}
    onclick={() => input?.click()}
  >
    {#if address}
      <img src={getThumbnailUrl(address, 'md')} alt="" />
    {/if}
    {#if sending}
      <span class="picture__says">{m.portal_maker_path_picture_sending()}</span>
    {:else if !address}
      <ImageIcon size={18} /><span>{m.portal_maker_path_picture()}</span>
    {/if}
  </button>
  {#if address && !sending}
    <button type="button" class="picture__off" onclick={off}>
      {m.portal_maker_path_picture_off()}
    </button>
  {/if}
  <!-- Its button is the control. This is only how a file is asked for. -->
  <input
    bind:this={input}
    type="file"
    accept="image/png,image/jpeg,image/webp,image/gif"
    tabindex="-1"
    aria-hidden="true"
    onchange={pick}
  />
  {#if trouble !== undefined}
    <p role="alert">{trouble ?? m.portal_maker_about_cover_unsent()}</p>
  {/if}
</div>

<style>
  .picture {
    display: grid;
    justify-items: start;
  }

  .picture__choose {
    position: relative;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--space-1);
    width: 100%;
    aspect-ratio: 3 / 2;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;
  }

  .picture__choose.empty {
    border: var(--border-width) dashed var(--color-border-strong);
    background: none;
  }

  .picture__choose:hover {
    outline: var(--border-width) solid var(--color-text-secondary);
  }

  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .picture__says {
    position: relative;
    padding-inline: var(--space-2);
    border-radius: var(--radius-sm);
    background-color: var(--color-background);
    color: var(--color-text);
  }

  .picture__off {
    min-height: var(--space-10);
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--text-sm);
    text-decoration: underline;
    cursor: pointer;
  }

  input {
    display: none;
  }

  p {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text);
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }
</style>
