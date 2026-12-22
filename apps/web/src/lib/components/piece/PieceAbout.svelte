<!--
  @component PieceAbout

  About the piece (Codex-4mxee.9.2; prototype H, kit/piece.js `.pc-desc`): a
  box with its first three lines and "more" (a tap anywhere on it opens it);
  opened, all of it, then who made it and their line about themselves.
  "more" shows when there is more to see: the words run past three lines, or
  there is a maker's line to show.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';

  interface Props {
    /** The piece's description, as paragraphs. */
    paragraphs: string[];
    /** The kind, in words, for the box's name ("video"). */
    kind: string;
    /** Their line about themselves, shown opened. */
    bio?: { name: string; text: string } | null;
  }

  const { paragraphs, kind, bio = null }: Props = $props();
  const uid = $props.id();

  let open = $state(false);
  let text = $state<HTMLDivElement | null>(null);
  /** The closed box hides some of the words (measured once drawn). */
  let clipped = $state(false);

  $effect(() => {
    void paragraphs;
    if (!text || open) return;
    const el = text;
    const measure = () => {
      clipped = el.scrollHeight > el.clientHeight + 1;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });

  const more = $derived(open || clipped || !!bio);
</script>

<!-- A tap anywhere on the closed box opens it; the button is the control. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<section
  class="piece-about"
  aria-label={m.piece_about_label({ kind })}
  data-open={open}
  onclick={(e) => {
    if (!open && more && !(e.target as Element).closest('a, button')) open = true;
  }}
>
  <div class="piece-about__text" id="{uid}-text" bind:this={text}>
    {#each paragraphs as p, i (i)}<p>{p}</p>{/each}
    {#if open && bio}
      <p class="piece-about__who"><b>{bio.name}</b> {bio.text}</p>
    {/if}
  </div>
  {#if more}
    <button
      type="button"
      class="piece-about__more"
      data-pc="about"
      aria-expanded={open}
      aria-controls="{uid}-text"
      onclick={() => (open = !open)}
    >
      {open ? m.piece_about_less() : m.piece_about_more()}
    </button>
  {/if}
</section>

<style>
  .piece-about {
    position: relative;
    display: grid;
    padding: var(--space-3) var(--space-4);
    border-radius: max(var(--radius-lg), var(--space-3));
    background: var(--color-surface-secondary);
  }

  .piece-about[data-open='false'] {
    cursor: pointer;
  }

  .piece-about__text {
    display: grid;
    gap: var(--space-3);
    line-height: var(--leading-relaxed);
  }

  .piece-about__text p {
    margin: 0;
  }

  .piece-about[data-open='false'] .piece-about__text {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }

  .piece-about__more {
    justify-self: start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-weight: var(--font-semibold);
    cursor: pointer;
  }

  .piece-about[data-open='false'] .piece-about__more {
    position: absolute;
    inset-inline-end: var(--space-4);
    inset-block-end: var(--space-3);
    padding-inline-start: var(--space-8);
    background: linear-gradient(to right, transparent, var(--color-surface-secondary) var(--space-6));
    line-height: var(--leading-relaxed);
  }

  .piece-about[data-open='true'] .piece-about__more {
    margin-block-start: var(--space-3);
  }

  .piece-about__more:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .piece-about__who {
    padding-block-start: var(--space-3);
    border-block-start: var(--border-width) var(--border-style) var(--color-border);
    color: var(--color-text-secondary);
  }

  .piece-about__who b {
    color: var(--color-text);
  }
</style>
