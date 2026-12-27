<!--
  @component A portal's path as a plain list: each stage with its line and
  which ring it is, and its practices with their numbers, as on the rings'
  dots. The line down the side is the rings' own line laid out straight,
  inked after each one that is done. Every practice is a link; nothing is
  locked.
-->
<script lang="ts">
  import { type InsidePath, type InsidePractice, type InsideView, type Part, stageName } from '$lib/portals/inside/model';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';
  import { kindWords } from './words';

  interface Props {
    path: InsidePath;
    part: Part | null;
    /** The practice on screen, from 0. */
    here?: number | null;
    /** The one pointed at on the rings, from 0: its name is lit here. */
    near?: number | null;
    level?: 2 | 3;
    hrefOf: (view: InsideView) => string;
    onGo: (view: InsideView, event: MouseEvent) => void;
  }

  const { path, part, here = null, near = null, level = 2, hrefOf, onGo }: Props = $props();

  /** The small picture of the rings has room for seven. */
  const rings = $derived(Math.min(path.stages.length, 7));

  function words(x: InsidePractice): string {
    const what = kindWords(x, part);
    if (x.state === 'done') return m.drawn_practice_done({ what });
    // Where one is on screen, that one is where they are: "Next" would be a second.
    return x.state === 'next' && here === null ? m.drawn_practice_next({ what }) : what;
  }
  /** The line above and below practice `j` of a stage: inked after one that is done, none at its ends. */
  const line = (list: readonly InsidePractice[], j: number) => {
    const inkAfter = (x: InsidePractice | undefined) => (x?.state === 'done' ? 'on' : 'off');
    return { up: j === 0 ? 'none' : inkAfter(list[j - 1]), down: j === list.length - 1 ? 'none' : inkAfter(list[j]) };
  };
</script>

<ol class="pw">
  {#each path.stages as stage (stage.i)}
    <li class="pw-s">
      <div class="pw-h">
        <svelte:element this={`h${level}`}>{stageName(stage)}{#if stage.state === 'done'}<Icon name="check" /><span class="hid">{m.drawn_inside_stage_done()}</span>{/if}</svelte:element>
        {#if stage.gloss}<p>{stage.gloss}</p>{/if}
        {#if stage.total > 0}
          <span class="pw-c">
            <svg class="pw-r" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
              {#each { length: rings } as _, j (j)}
                <circle cx="16" cy="16" r={(3.4 + ((j + 1) * 11) / rings).toFixed(1)} class:on={j === Math.min(stage.i, rings - 1)} />
              {/each}
            </svg>
            <span>{m.drawn_inside_of({ done: String(stage.done), total: String(stage.total) })}</span>
          </span>
        {/if}
      </div>
      {#if stage.total === 0}
        <p class="pw-none">{m.drawn_stage_empty()}</p>
      {/if}
      <ol>
        {#each stage.practices as x, j (x.contentId)}
          {@const { up, down } = line(stage.practices, j)}
          {@const view = { kind: 'practice', n: x.n } as const}
          <li class="pw-p" class:is-near={near === x.n} data-n={x.n + 1} data-s={x.state} data-up={up} data-dn={down}>
            <i class="pw-b" aria-hidden="true">{x.n + 1}</i>
            <!-- `capture`: in the drawer this stands outside the app's root, where Svelte hears a plain
                 `onclick` only after Kit has, and Kit had followed the link by then. -->
            <a href={hrefOf(view)} aria-current={here === x.n ? 'page' : undefined} onclickcapture={(event) => onGo(view, event)}>
              <b data-travels="words:practice/{x.contentId}"><span class="ink-under">{x.title}</span></b>
              <span class="pw-m">{words(x)}</span>
            </a>
          </li>
        {/each}
      </ol>
    </li>
  {/each}
</ol>
