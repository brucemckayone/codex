<!--
  @component KindTopicSheet

  Watch, Listen or Read's topics, opened by the action bar's Topic from 1024
  to 1279 (prototype H, kit/side.js `toolsHtml`: "each control does one
  thing", Topic beside Filters, where the side panel is not). Every topic of
  the kind with how many it holds under the filters on, and All topics; a
  tap shows that topic. The shared FilterDrawer's right-edge panel, as the
  Filters sheet is.
-->
<script lang="ts">
  import { FilterDrawer } from '$lib/components/ui/FilterDrawer';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Topic {
    slug: string;
    name: string;
    coverImageUrl?: string | null;
  }

  interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Each topic, with how many it holds under the filters on. */
    counts: readonly { topic: Topic; n: number }[];
    /** How many under the filters on, across every topic. */
    all: number;
    /** The topic shown, or null for all of them. */
    picked: string | null;
    onpick: (slug: string | null) => void;
  }

  const { open, onOpenChange, counts, all, picked, onpick }: Props = $props();

  const NONE = { topic: null as string | null };
  const initialOf = (name: string) => (Array.from(name.trim())[0] ?? '').toUpperCase();
</script>

<FilterDrawer
  {open}
  {onOpenChange}
  title={m.kind_topics()}
  filters={{ topic: picked }}
  sort=""
  defaultFilters={NONE}
  defaultSort=""
  onFilterChange={(next) => {
    onpick(next.topic);
    onOpenChange(false);
  }}
  onSortChange={() => {}}
  onClearAll={() => onpick(null)}
  activeCount={picked ? 1 : 0}
  applyLabel={m.kind_done()}
  doneLabel={m.kind_done()}
  clearLabel={m.kind_all_topics()}
>
  {#snippet sections({ filters: view, setFilter })}
    <section class="filter-drawer__section">
      <ul class="kts">
        <li>
          <button
            type="button"
            class="kts__item"
            aria-pressed={view.topic === null}
            onclick={() => setFilter('topic', null)}
          >
            <span class="kts__name">{m.kind_all_topics()}</span>
            <b class="kts__n">{all}</b>
          </button>
        </li>
        {#each counts as count (count.topic.slug)}
          <li>
            <button
              type="button"
              class="kts__item"
              aria-pressed={view.topic === count.topic.slug}
              disabled={count.n === 0 && view.topic !== count.topic.slug}
              onclick={() => setFilter('topic', count.topic.slug)}
            >
              <span class="kts__cover" aria-hidden="true">
                {#if count.topic.coverImageUrl}
                  <img
                    src={getThumbnailUrl(count.topic.coverImageUrl, 'sm')}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                {:else}
                  {initialOf(count.topic.name)}
                {/if}
              </span>
              <span class="kts__name">{count.topic.name}</span>
              <b class="kts__n">{count.n}</b>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/snippet}
</FilterDrawer>

<style>
  .kts {
    display: grid;
    gap: var(--space-0-5);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .kts__item {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    inline-size: 100%;
    min-block-size: var(--tap-target-min);
    padding-inline: var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .kts__item:hover:not(:disabled) {
    background: var(--color-surface-secondary);
  }

  .kts__item[aria-pressed='true'] {
    background: var(--color-interactive-subtle);
    color: var(--color-link);
    font-weight: var(--font-semibold);
  }

  .kts__item:disabled {
    opacity: var(--opacity-50);
    cursor: default;
  }

  .kts__item:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: calc(-1 * var(--border-width-thick));
  }

  .kts__cover {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: var(--space-8);
    block-size: var(--space-8);
    overflow: clip;
    border-radius: var(--radius-sm);
    background: color-mix(in oklab, var(--color-brand-primary) calc(var(--opacity-20) * 100%), var(--color-surface));
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
  }

  .kts__cover img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .kts__name {
    flex: 1;
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kts__n {
    font-weight: var(--font-semibold);
    font-variant-numeric: tabular-nums;
  }
</style>
