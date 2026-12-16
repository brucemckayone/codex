<!--
  @component InsideSide

  The path down the side of the inside (prototype H `kit/portalspace.js`
  sideHtml, row): Back, the portal's home with how far you are, then its
  stages, each a fold of its practices. On a desktop it is always there; on a
  phone it is a drawer from the left over the whole screen, with its own
  close (PortalInside owns that). Only its stages scroll, so Back and the
  close never scroll away on a long path; they fade at its top and foot
  where there is more (`data-edge`).
-->
<script lang="ts">
  import {
    type InsidePath,
    type InsidePractice,
    type InsideView,
    kindLen,
    numeralWidth,
    type Part,
    rowState,
    rowTag,
    sideCount,
  } from '$lib/portals/inside/model';
  import InsideIcon from './InsideIcon.svelte';
  import InsideProgress from './InsideProgress.svelte';

  interface Props {
    path: InsidePath;
    part: Part | null;
    view: InsideView;
    title: string;
    backHref: string;
    /** The address of a view, for its link. */
    hrefOf: (view: InsideView) => string;
    onGo: (view: InsideView, event: MouseEvent) => void;
    onBack: (event: MouseEvent) => void;
    onShut: () => void;
    /** The stages' list, for the page's scroll-to-here and fades. */
    list?: HTMLOListElement | null;
  }

  let {
    path,
    part,
    view,
    title,
    backHref,
    hrefOf,
    onGo,
    onBack,
    onShut,
    list = $bindable(null),
  }: Props = $props();

  /** The stage you are in: the practice's, or on the home your next's. */
  const atStage = $derived(
    view.kind === 'practice' ? (path.list[view.n]?.stage ?? -1) : (path.next?.stage ?? -1)
  );
  /** A fold opened or closed by hand stays so as you move (H `open.folds`). */
  let folds = $state(new Map<number, boolean>());
  const isOpen = (i: number) => folds.get(i) ?? i === atStage;
  function onToggle(i: number, event: Event) {
    const open = (event.currentTarget as HTMLDetailsElement).open;
    if (open === isOpen(i)) return;
    folds = new Map(folds).set(i, open);
  }

  const here = (x: InsidePractice) => view.kind === 'practice' && view.n === x.n;

  /** Which way the list has more, for its fades. */
  let edge = $state('');
  export function edges(): void {
    const el = list;
    if (!el) return;
    const more: string[] = [];
    if (el.scrollTop > 2) more.push('start');
    if (el.scrollTop + el.clientHeight < el.scrollHeight - 2) more.push('end');
    edge = more.join(' ');
  }
</script>

<div class="ins-side__in">
  <div class="ins-side__head">
    <a class="ins-back" href={backHref} data-ins="back" onclick={onBack}><InsideIcon name="back" /><span>Back</span></a>
    <button class="ins-icon ins-side__shut" type="button" data-ins="shut" aria-label="Close the path" onclick={onShut}><InsideIcon name="close" /></button>
  </div>
  <a
    class="ins-home"
    href={hrefOf({ kind: 'home' })}
    data-ins="home"
    aria-current={view.kind === 'home' ? 'page' : undefined}
    onclick={(e) => onGo({ kind: 'home' }, e)}
  >
    <span class="ins-over">Your portal</span>
    <b class="ins-home__title">{title}</b>
    <span class="ins-home__prog"><InsideProgress {path} /></span>
    <i class="ins-bar" role="progressbar" aria-label="How far you are" aria-valuemin="0" aria-valuemax="100" aria-valuenow={path.percent}><b style:inline-size="{path.percent}%"></b></i>
  </a>
  <ol class="ins-stgs" aria-label="Its stages" style:--ins-numw={numeralWidth(path.stages)} data-edge={edge} bind:this={list} onscroll={edges}>
    {#each path.stages as s (s.i)}
      <li class="ins-stg" data-s={s.state}>
        <details data-stage={s.i} open={isOpen(s.i)} ontoggle={(e) => onToggle(s.i, e)}>
          <summary>
            <span class="ins-num" aria-hidden="true">{s.num}</span>
            <span class="ins-stg__name">{#if s.named}{s.name}{:else}<span class="sr-only">Stage {s.num}</span>{/if}</span>
            <span class="ins-stg__count">{sideCount(s)}</span>
            <InsideIcon name="down" />
          </summary>
          <ol class="ins-rows">
            {#each s.practices as x (x.contentId)}
              {@const st = rowState(x, part)}
              <li>
                <a
                  class="ins-row"
                  href={hrefOf({ kind: 'practice', n: x.n })}
                  data-ins="open:{x.n}"
                  data-s={st}
                  aria-current={here(x) ? 'page' : undefined}
                  onclick={(e) => onGo({ kind: 'practice', n: x.n }, e)}
                >
                  <span class="ins-row__mark">
                    {#if st === 'done'}<InsideIcon name="check" />
                    {:else if st === 'part'}<span class="ins-row__half"></span>
                    {:else if st === 'next'}<span class="ins-row__dot"></span>
                    {:else}<b>{x.n + 1}</b>{/if}
                  </span>
                  <span class="ins-row__words"><b>{x.title}</b><span>{[kindLen(x), rowTag(x, part)].filter(Boolean).join(' · ')}</span></span>
                </a>
              </li>
            {/each}
          </ol>
        </details>
      </li>
    {/each}
  </ol>
</div>
