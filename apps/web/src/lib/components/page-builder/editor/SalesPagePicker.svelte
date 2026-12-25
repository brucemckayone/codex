<!--
  @component SalesPagePicker

  Which of the drawn sales pages a portal is shown on (`design.page`), at the
  top of the builder's Style tab. Only for a space that may choose the Drawn
  look (`mayChooseLook`); StylePanel asks.

  It offers only pages the app can draw today, and always marks the one a
  visitor gets, which is not always the one chosen: a page can be chosen
  before it is made. A pick is a page edit, undone and saved with the rest.

  @prop {PortalPageId | null} value - the page chosen, or null
  @prop {readonly PortalPageId[]} offered - the pages the app can draw
  @prop {PortalPageId} shown - the page a visitor gets for that choice
  @prop {boolean} drawn - whether the space wears the Drawn look now
  @prop {(page: PortalPageId) => void} onchoose
-->
<script lang="ts">
  import type { PortalPageId } from '@codex/validation/pure';
  import * as m from '$paraglide/messages';

  interface Props {
    value: PortalPageId | null;
    offered: readonly PortalPageId[];
    shown: PortalPageId;
    drawn: boolean;
    onchoose: (page: PortalPageId) => void;
  }

  const { value, offered, shown, drawn, onchoose }: Props = $props();

  const WORDS: Record<PortalPageId, { name: () => string; line: () => string }> = {
    through: { name: m.studio_sales_page_through, line: m.studio_sales_page_through_line },
    gathering: { name: m.studio_sales_page_gathering, line: m.studio_sales_page_gathering_line },
    light: { name: m.studio_sales_page_light, line: m.studio_sales_page_light_line },
    touch: { name: m.studio_sales_page_touch, line: m.studio_sales_page_touch_line },
    around: { name: m.studio_sales_page_around, line: m.studio_sales_page_around_line },
    between: { name: m.studio_sales_page_between, line: m.studio_sales_page_between_line },
    unfold: { name: m.studio_sales_page_unfold, line: m.studio_sales_page_unfold_line },
    letters: { name: m.studio_sales_page_letters, line: m.studio_sales_page_letters_line },
  };
  /** Each page's opening, 480 wide: portal-sales' own pictures of them. */
  const STILLS = import.meta.glob<string>('./sales-page-stills/*.webp', {
    eager: true,
    query: '?url',
    import: 'default',
  });

  const uid = $props.id();

  const note = $derived.by(() => {
    const instead = WORDS[shown].name();
    if (value === null) return m.studio_sales_page_unset({ page: instead });
    if (value !== shown) {
      return m.studio_sales_page_soon({ page: WORDS[value].name(), instead });
    }
    return '';
  });
</script>

<section class="spk" aria-labelledby="{uid}-h">
  <h2 class="spk__h" id="{uid}-h">{m.studio_sales_page_heading()}</h2>
  <p class="spk__note">{m.studio_sales_page_lede()}</p>
  <p class="spk__note">
    {drawn ? m.studio_sales_page_drawn() : m.studio_sales_page_today()}
  </p>

  <ul class="spk__tiles" aria-labelledby="{uid}-h">
    {#each offered as page (page)}
      <li>
        <button
          type="button"
          class="spk__tile"
          data-page={page}
          aria-pressed={shown === page}
          aria-describedby="{uid}-{page}"
          onclick={() => onchoose(page)}
        >
          <img
            class="spk__still"
            src={STILLS[`./sales-page-stills/${page}.webp`]}
            width="480"
            height="300"
            alt=""
            loading="lazy"
            decoding="async"
          />
          <span class="spk__name">
            {WORDS[page].name()}
            {#if shown === page}<span class="spk__badge">{m.studio_sales_page_in_use()}</span>{/if}
          </span>
          <span class="spk__line" id="{uid}-{page}">{WORDS[page].line()}</span>
        </button>
      </li>
    {/each}
  </ul>
  <p class="spk__note" role="status">{note}</p>
</section>

<style>
  .spk {
    display: grid;
    gap: var(--space-3);
  }

  /* As the Style tab's other headings (StylePanel, WorldPicker). */
  .spk__h {
    margin: 0;
    font-family: var(--font-sans);
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
  }

  .spk__note {
    margin: 0;
    font-size: var(--text-sm);
    line-height: var(--leading-normal);
    color: var(--color-text-secondary);
  }

  .spk__note:empty {
    position: absolute;
  }

  .spk__tiles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .spk__tiles li {
    display: grid;
  }

  .spk__tile {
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
    transition: var(--transition-colors);
  }

  .spk__tile:hover {
    border-color: var(--color-border-strong);
  }

  .spk__tile[aria-pressed='true'] {
    border-color: var(--color-interactive);
    box-shadow: inset 0 0 0 var(--border-width) var(--color-interactive);
  }

  .spk__tile:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }

  .spk__still {
    display: block;
    inline-size: 100%;
    block-size: auto;
    border-radius: var(--radius-md);
  }

  .spk__name {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-1) var(--space-2);
    font-weight: var(--font-semibold);
  }

  .spk__badge {
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    color: var(--color-interactive);
  }

  .spk__line {
    font-size: var(--text-xs);
    line-height: var(--leading-snug);
    color: var(--color-text-secondary);
  }
</style>
