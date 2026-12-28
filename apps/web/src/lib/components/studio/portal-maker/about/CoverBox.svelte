<!--
  @component CoverBox

  A portal's picture, and beside it the two drawings its pages show instead,
  where the space's look has them. The work itself is `cover.svelte.ts` and
  goes on when this is closed.

  THE PICTURE IS NEVER AT RISK from a drawing: every failure says so, and says
  what can be done.

  @prop work     What is happening to it
  @prop address  The kept picture's address, or null
  @prop drawn    Its two drawings, or null while there are none
  @prop draws    This space's pages show drawings
-->
<script lang="ts">
  import { COVER_ENGRAVING_SIZE } from '@codex/validation/pure';
  import { Button } from '$lib/components/ui';
  import { ImageIcon } from '$lib/components/ui/Icon';
  import type { CoverWork } from '$lib/portal-maker/cover.svelte';
  import { INKS } from '$lib/portals/engraving/inks';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    work: Pick<CoverWork, 'step' | 'trouble' | 'picked' | 'fresh' | 'choose' | 'draw' | 'takeOff'>;
    address: string | null;
    drawn: { paper: string; dark: string } | null;
    draws: boolean;
  }
  const { work, address, drawn, draws }: Props = $props();

  const [WIDTH, HEIGHT] = COVER_ENGRAVING_SIZE;
  const GROUNDS = [
    {
      ground: 'paper',
      label: m.studio_builder_media_cover_drawings_light,
      alt: m.studio_builder_media_cover_drawings_light_alt,
    },
    {
      ground: 'dark',
      label: m.studio_builder_media_cover_drawings_dark,
      alt: m.studio_builder_media_cover_drawings_dark_alt,
    },
  ] as const;

  let input: HTMLInputElement | undefined = $state();
  let chooser: HTMLButtonElement | undefined = $state();

  const shown = $derived(work.picked ?? (address && getThumbnailUrl(address, 'lg')));
  const waits = $derived(work.step === 'drawing' || work.step === 'keeping');

  const status = $derived.by(() => {
    if (work.step === 'sending') return m.portal_maker_about_cover_sending();
    if (work.step === 'drawing') return m.studio_builder_media_cover_drawings_drawing();
    if (work.step === 'keeping') return m.studio_builder_media_cover_drawings_keeping();
    return work.fresh && drawn ? m.studio_builder_media_cover_drawings_ready() : '';
  });
  const trouble = $derived.by(() => {
    if (!work.trouble) return '';
    const { why, message } = work.trouble;
    if (why === 'unsent') return message ?? m.portal_maker_about_cover_unsent();
    if (why === 'unreadable') return m.studio_builder_media_cover_drawings_unreadable();
    if (why === 'undrawn') return m.studio_builder_media_cover_drawings_undrawn();
    return message
      ? m.studio_builder_media_cover_drawings_refused({ reason: message })
      : m.studio_builder_media_cover_drawings_unsent();
  });

  function pick(): void {
    const file = input?.files?.[0];
    // The same file can be chosen again: a second try after it failed.
    if (input) input.value = '';
    if (file) void work.choose(file);
  }
  function takeOff(): void {
    // The button that was pressed goes with the picture.
    chooser?.focus();
    work.takeOff();
  }
</script>

<div class="cover" data-draws={draws && shown ? '' : undefined}>
  <figure>
    <button
      type="button"
      class="cover__own"
      class:empty={!shown}
      bind:this={chooser}
      aria-label={shown ? m.portal_maker_about_cover_change() : undefined}
      onclick={() => input?.click()}
    >
      {#if shown}
        <img src={shown} alt="" width={WIDTH} height={HEIGHT} />
      {:else}
        <ImageIcon size={22} />{m.portal_maker_about_cover_choose()}
      {/if}
    </button>
    {#if draws && shown}<figcaption>{m.portal_maker_about_cover_own()}</figcaption>{/if}
  </figure>
  {#if draws && shown}
    {#each GROUNDS as { ground, label, alt } (ground)}
      <figure>
        <div class="cover__ground" style:background-color="rgb({INKS[ground].bare.join(' ')})">
          {#if drawn && !waits}
            <img
              src={drawn[ground]}
              alt={alt()}
              width={WIDTH}
              height={HEIGHT}
              data-fresh={work.fresh ? '' : undefined}
            />
          {:else if work.step}
            <span style:color="rgb({INKS[ground].line.join(' ')})">
              {m.portal_maker_about_cover_waits()}
            </span>
          {/if}
        </div>
        <figcaption>{label()}</figcaption>
      </figure>
    {/each}
  {/if}
</div>
<!-- Its button is the control. This is only how a file is asked for. -->
<input
  bind:this={input}
  type="file"
  accept="image/png,image/jpeg,image/webp,image/gif"
  tabindex="-1"
  aria-hidden="true"
  onchange={pick}
/>
<p class="cover__status" role="status">{status}</p>
{#if trouble}<p class="cover__trouble" role="alert">{trouble}</p>{/if}
{#if shown}
  <div class="cover__acts">
    {#if draws && !drawn && !work.step}
      <Button variant="secondary" size="sm" onclick={() => void work.draw()}>
        {work.trouble
          ? m.studio_builder_media_cover_drawings_retry()
          : m.studio_builder_media_cover_drawings_draw()}
      </Button>
    {/if}
    <Button variant="ghost" size="sm" onclick={takeOff}>{m.portal_maker_about_cover_off()}</Button>
  </div>
{/if}

<style>
  .cover {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
    max-width: 24rem;
  }

  .cover[data-draws] {
    max-width: none;
  }

  figure {
    display: grid;
    gap: var(--space-1);
    margin: 0;
  }

  figure:first-child {
    grid-column: 1 / -1;
  }

  figcaption,
  .cover__status {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
  }

  .cover__status:empty {
    display: none;
  }

  .cover__own,
  .cover__ground {
    display: grid;
    place-items: center;
    width: 100%;
    aspect-ratio: 3 / 2;
    overflow: hidden;
    padding: 0;
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    font: inherit;
  }

  .cover__own {
    background-color: var(--color-surface-secondary);
    color: var(--color-text);
    cursor: pointer;
  }

  .cover__own.empty {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    border-style: dashed;
  }

  .cover__own:hover {
    border-color: var(--color-border-strong);
  }

  .cover__own:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  img[data-fresh] {
    animation: cover-in var(--duration-slowest) var(--ease-out);
  }

  @keyframes cover-in {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    img[data-fresh] {
      animation: none;
    }
  }

  input {
    display: none;
  }

  .cover__trouble {
    margin: 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
    color: var(--color-text);
  }

  .cover__acts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  @media (--breakpoint-sm) {
    .cover[data-draws] {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .cover[data-draws] figure:first-child {
      grid-column: auto;
    }
  }
</style>
