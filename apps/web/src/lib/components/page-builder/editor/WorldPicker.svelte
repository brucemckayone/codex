<!--
  @component WorldPicker

  The studio's picker for a portal's world (Codex-4mxee.10.1; prototype H
  `studio-world.html`, `kit/studioworld.js`). Each world is ready-made, the
  same kind of light for every portal that picks it; only its three colours
  come from the cover, and its stages move it.

  - The cover's three colours, as the worlds read them.
  - A tile per world, each in this portal's colours: the chosen one live, the
    rest stills, all through the page's one WebGL context (`WorldPreview`).
    Each still stands where its world is most itself: the first stage, and
    Night at the middle of the path, its moon full.
  - Nothing picked: Mist, and it says so.
  - Its stages: step the chosen world through them, as its page will move.

  Placed in the page builder's Style tab (StylePanel): a pick is a page edit,
  undone with the rest and saved by the builder's page save, in
  `design.world`.
-->
<script lang="ts">
  import { ChevronLeftIcon, ChevronRightIcon } from '$lib/components/ui/Icon';
  import {
    DEFAULT_WORLD,
    PORTAL_WORLD_IDS,
    type PortalWorldId,
    WorldPreview,
  } from '$lib/components/ui/PortalWorld';
  import { coverLights, rgbCss } from '$lib/components/ui/PortalWorld/world-colours';
  import { stageArc, type WorldArc } from '$lib/components/ui/PortalWorld/world-model';
  import * as m from '$paraglide/messages';

  interface Props {
    /** The world chosen, or null when nobody has picked one (Mist). */
    value: PortalWorldId | null;
    /** The portal's cover, whose colours the worlds are drawn in. */
    cover: string | null;
    /** How many stages it has: they move the world. */
    stageCount: number;
    onchoose: (world: PortalWorldId) => void;
  }

  const { value, cover, stageCount, onchoose }: Props = $props();

  const NAMES: Record<PortalWorldId, () => string> = {
    mist: m.studio_world_mist,
    depths: m.studio_world_depths,
    water: m.studio_world_water,
    night: m.studio_world_night,
  };
  const LINES: Record<PortalWorldId, () => string> = {
    mist: m.studio_world_mist_line,
    depths: m.studio_world_depths_line,
    water: m.studio_world_water_line,
    night: m.studio_world_night_line,
  };
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII'];

  const uid = $props.id();
  const shown = $derived(value ?? DEFAULT_WORLD);
  const count = $derived(Math.max(1, stageCount));
  let stage = $state(0);
  const at = $derived(Math.min(stage, count - 1));

  /**
   * The chosen world at the stage stepped to; each still where it is most
   * itself. A stage's travel counts the page's two chapters before the
   * stages (its film and what it is), as H's studio does (`arcs()`, i + 2).
   */
  function arcFor(world: PortalWorldId, live: boolean): WorldArc {
    const index = live ? at : world === 'night' ? Math.floor(count / 2) : 0;
    return { travel: index + 2, ...stageArc(index, count) };
  }
  /** The moment H's studio makes its stills at (`studioworld.js` seek(20)). */
  const TILE_FROM_S = 20;

  /** The cover's three colours, as the worlds read them; none without a cover. */
  let swatches = $state<string[]>([]);
  $effect(() => {
    const src = cover;
    let gone = false;
    swatches = [];
    if (!src || typeof document === 'undefined') return;
    coverLights(src)
      .then((lights) => {
        if (!gone) swatches = lights.map(rgbCss);
      })
      .catch(() => {
        // Unread: the worlds use the brand's colours, and no swatches show.
      });
    return () => {
      gone = true;
    };
  });
</script>

<section class="wpk" aria-labelledby="{uid}-h">
  <h2 class="wpk__h" id="{uid}-h">{m.studio_world_heading()}</h2>
  <p class="wpk__note">{m.studio_world_lede()}</p>

  {#if swatches.length > 0}
    <div class="wpk__colours">
      <span class="wpk__label">{m.studio_world_colours()}</span>
      <ul class="wpk__swatches" aria-hidden="true">
        {#each swatches as colour, i (i)}
          <li style:background={colour}></li>
        {/each}
      </ul>
    </div>
  {/if}

  <p class="wpk__label" id="{uid}-pick">{m.studio_world_pick()}</p>
  <ul class="wpk__tiles" aria-labelledby="{uid}-pick">
    {#each PORTAL_WORLD_IDS as world (world)}
      <li>
        <button
          type="button"
          class="wpk__tile"
          data-world={world}
          aria-pressed={shown === world}
          onclick={() => onchoose(world)}
        >
          <span class="wpk__view" data-theme="dark">
            <WorldPreview
              {world}
              {cover}
              arc={arcFor(world, shown === world)}
              live={shown === world}
              name={`Studio: ${world}`}
              from={TILE_FROM_S}
            />
          </span>
          <span class="wpk__name">{NAMES[world]()}</span>
          <span class="wpk__line">{LINES[world]()}</span>
          {#if value === null && world === DEFAULT_WORLD}
            <span class="wpk__default">{m.studio_world_default()}</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
  {#if value === null}
    <p class="wpk__note">{m.studio_world_default_note()}</p>
  {/if}

  <div class="wpk__stages">
    <button
      type="button"
      class="wpk__step"
      aria-label={m.studio_world_stage_earlier()}
      disabled={at === 0}
      onclick={() => (stage = Math.max(0, at - 1))}
    >
      <ChevronLeftIcon size={16} />
    </button>
    <span class="wpk__at" aria-live="polite">
      {m.studio_world_stage({ numeral: ROMAN[at] ?? String(at + 1), count: String(count) })}
    </span>
    <button
      type="button"
      class="wpk__step"
      aria-label={m.studio_world_stage_later()}
      disabled={at >= count - 1}
      onclick={() => (stage = Math.min(count - 1, at + 1))}
    >
      <ChevronRightIcon size={16} />
    </button>
  </div>
  <p class="wpk__note">{m.studio_world_stages_note()}</p>
</section>

<style>
  .wpk {
    display: grid;
    gap: var(--space-3);
  }

  /* As the Style tab's other headings (StylePanel, PageDials). */
  .wpk__h {
    margin: 0;
    font-family: var(--font-sans);
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
  }

  .wpk__note,
  .wpk__label {
    margin: 0;
    font-size: var(--text-sm);
    line-height: var(--leading-normal);
    color: var(--color-text-secondary);
  }

  .wpk__label {
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  .wpk__colours {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .wpk__swatches {
    display: flex;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .wpk__swatches li {
    inline-size: var(--space-5);
    block-size: var(--space-5);
    border-radius: var(--radius-full);
    box-shadow: inset 0 0 0 var(--border-width) color-mix(in oklab, var(--color-text) 20%, transparent);
  }

  .wpk__tiles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .wpk__tile {
    display: grid;
    align-content: start;
    gap: var(--space-1);
    inline-size: 100%;
    padding: var(--space-2);
    border-radius: var(--radius-lg);
    border: var(--border-width) var(--border-style) var(--color-border);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .wpk__tile[aria-pressed='true'] {
    border-color: var(--color-interactive);
    box-shadow: inset 0 0 0 var(--border-width) var(--color-interactive);
  }

  .wpk__tile:focus-visible,
  .wpk__step:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }

  /* The world's box: dark, as the portal's own page is, its ground shown
     until its first frame lands (and with no WebGL2). */
  .wpk__view {
    position: relative;
    display: block;
    aspect-ratio: 3 / 4;
    overflow: clip;
    border-radius: var(--radius-md);
    background: var(--color-background);
  }

  .wpk__name {
    font-weight: var(--font-semibold);
  }

  .wpk__line {
    font-size: var(--text-xs);
    line-height: var(--leading-snug);
    color: var(--color-text-secondary);
  }

  .wpk__default {
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    color: var(--color-interactive);
  }

  .wpk__stages {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .wpk__at {
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }

  .wpk__step {
    display: inline-grid;
    place-items: center;
    inline-size: var(--space-8);
    block-size: var(--space-8);
    border-radius: var(--radius-full);
    border: var(--border-width) var(--border-style) var(--color-border);
    background: var(--color-surface);
    color: var(--color-text);
    cursor: pointer;
  }

  .wpk__step:disabled {
    opacity: var(--opacity-60);
    cursor: default;
  }
</style>
