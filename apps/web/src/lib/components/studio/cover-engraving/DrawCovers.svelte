<!--
  @component DrawCovers

  "3 covers aren't drawn yet": over the portals list, for a space that may
  choose the Drawn look. It draws the covers that were there before drawings
  were, one after another, and says which one it is on. The drawing goes on
  while the creator is elsewhere in the studio, and coming back here finds it.

  @prop {readonly Portal[]} portals - the portals the list shows
-->
<script lang="ts">
  import type { CoverEngraving } from '@codex/shared-types';
  import { onDestroy } from 'svelte';
  import { Button } from '$lib/components/ui';
  import { isDrawn } from '$lib/portals/engraving/inks';
  import * as m from '$paraglide/messages';
  import { coverDrawings } from './cover-drawings.svelte';
  import { failureWords } from './failure-words';

  interface Portal {
    id: string;
    title: string;
    coverImageUrl?: string | null;
    coverEngraving?: CoverEngraving | null;
  }

  interface Props {
    portals: readonly Portal[];
  }

  const { portals }: Props = $props();

  const undrawn = $derived(
    portals.filter(
      (p) =>
        p.coverImageUrl &&
        !isDrawn(p.coverEngraving) &&
        !coverDrawings.settled(p.id)
    )
  );
  const run = $derived(coverDrawings.run);
  const running = $derived(coverDrawings.running);
  const failed = $derived(running ? [] : (run?.failed ?? []));

  let says = $state<HTMLElement | null>(null);

  onDestroy(() => coverDrawings.clearRun());

  const status = $derived.by(() => {
    if (run?.now != null) {
      return m.studio_covers_drawing({
        number: run.done + run.failed.length + 1,
        total: run.total,
        title: run.now,
      });
    }
    if (run && run.done > 0) {
      return run.done === 1
        ? m.studio_covers_drawn_one()
        : m.studio_covers_drawn({ count: run.done });
    }
    return '';
  });

  function drawThem(): void {
    // The button goes while they are drawn, so the words take focus.
    says?.focus();
    void coverDrawings.drawAll(undrawn);
  }

  function stop(): void {
    says?.focus();
    coverDrawings.stop();
  }
</script>

<section class="covers" class:covers--quiet={!running && !status && undrawn.length === 0}>
  <div class="covers__words">
    <p class="covers__status" role="status" tabindex="-1" bind:this={says}>{status}</p>
    {#if running}
      <p class="covers__hint">{m.studio_covers_drawing_hint()}</p>
    {:else if undrawn.length > 0}
      <p class="covers__count">
        {undrawn.length === 1
          ? m.studio_covers_undrawn_one()
          : m.studio_covers_undrawn({ count: undrawn.length })}
      </p>
      <p class="covers__hint">{m.studio_covers_undrawn_hint()}</p>
    {/if}
    {#if failed.length > 0}
      <div role="alert">
        <p class="covers__count">{m.studio_covers_failed()}</p>
        <ul class="covers__failed">
          {#each failed as { id, title, failure } (id)}
            <li class="covers__hint">
              <a class="covers__link" href="/studio/journeys/{id}/page?tab=settings">{title}</a>
              {failureWords(failure)}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </div>
  {#if running && coverDrawings.stopping}
    <p class="covers__hint">{m.studio_covers_stopping()}</p>
  {:else if running}
    <Button variant="secondary" size="sm" onclick={stop}>{m.studio_covers_stop()}</Button>
  {:else if undrawn.length > 0}
    <Button variant="secondary" size="sm" onclick={drawThem}>
      {undrawn.length === 1 ? m.studio_covers_draw_one() : m.studio_covers_draw()}
    </Button>
  {/if}
</section>

<style>
  .covers {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
    padding: var(--space-3) var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    background-color: var(--color-surface);
  }

  /* Nothing to say: no box, and the words' place kept for a screen reader. */
  .covers--quiet {
    position: absolute;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
  }

  .covers__words {
    display: flex;
    flex: 1 1 16rem;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .covers__status,
  .covers__count {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text);
    overflow-wrap: anywhere;
  }

  .covers__status:empty {
    position: absolute;
  }

  .covers__status:focus-visible,
  .covers__link:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
    border-radius: var(--radius-sm);
  }

  .covers__hint {
    margin: 0;
    font-size: var(--text-sm);
    line-height: var(--leading-normal);
    color: var(--color-text-secondary);
  }

  .covers__failed {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: var(--space-1) 0 0;
    padding: 0;
    list-style: none;
  }

  .covers__link {
    color: var(--color-text);
    text-decoration: underline;
  }
</style>
