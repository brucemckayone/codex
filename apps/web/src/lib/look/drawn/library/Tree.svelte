<!--
  @component Somebody's own tree (`../draw/tree`): a ring for each thing they
  have finished. While it is not known how many there are it is its heart
  alone, and says nothing.

  One more finished while they are here, and the line goes round once more,
  slowly. `lit` inks one ring, for pointing at a line in Finished: the first
  thing they ever finished is 0.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import { HEART_AT, HEART_MARK, inkedRing, lastTurn, type TreeRings, treeOf } from '../draw/tree';
  import { treeLabel } from './words';

  interface Props {
    /** How many; null while that is not known, or could not be read. */
    rings: number | null;
    lit?: number | null;
  }

  const { rings, lit = null }: Props = $props();

  const tree = $derived(treeOf(rings ?? 0));
  const known = $derived(rings !== null);

  // The last one that was meant stays as it is while its ink goes.
  let meant = '';
  const ink = $derived.by(() => {
    if (lit !== null && rings !== null && lit < rings) meant = inkedRing(rings, lit);
    return meant;
  });

  let svg = $state<SVGSVGElement>();
  let was: number | null = null;
  let running: Animation[] = [];
  /** It has only just been read: its rings come in from the heart out. */
  let coming = $state(false);

  $effect(() => {
    const now = rings;
    untrack(() => {
      const before = was;
      was = now;
      if (now === null || !svg || reducedMotion() || !svg.animate) return;
      if (before === null) {
        coming = true;
        return;
      }
      for (const one of running) one.cancel();
      running = [];
      if (now === before + 1) void grow(svg, now);
    });
  });
  $effect(() => {
    if (!coming) return;
    const over = setTimeout(() => (coming = false), 1500);
    return () => clearTimeout(over);
  });

  /**
   * The pen goes round once and its ink dries, and the bark closes over it.
   * A tree at its full size settles in a little to make the room.
   */
  async function grow(el: SVGSVGElement, n: number) {
    const { d, steps, was: size } = lastTurn(n);
    const bead = el.querySelector('.tr-bead');
    const last = el.querySelector('.tr-last');
    const end = steps.at(-1);
    if (!bead || !last || !end) return;
    const MS = 2600;
    const round: KeyframeAnimationOptions = { duration: MS, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'both' };
    const pen = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    pen.setAttribute('class', 'tr-new');
    pen.setAttribute('d', d);
    pen.setAttribute('pathLength', '1');
    el.insertBefore(pen, bead);
    running = [
      pen.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], round),
      bead.animate(
        steps.map(({ x, y, far }) => ({
          offset: far,
          transform: `translate(${(x - end.x).toFixed(1)}px,${(y - end.y).toFixed(1)}px)`,
        })),
        round
      ),
      last.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: MS - 100, fill: 'both' }),
      pen.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, delay: MS - 100, fill: 'forwards' }),
      ...[...el.querySelectorAll('.tr-bark, .tr-crack')].map((part) =>
        part.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 900, delay: MS - 500, fill: 'both' })
      ),
    ];
    if (Math.abs(size - 1) > 0.004) {
      running.push(
        el.animate([{ transform: `scale(${size.toFixed(3)})` }, { transform: 'none' }], { duration: 900, easing: 'ease-out' })
      );
    }
    const mine = running;
    await Promise.all(mine.map((one) => one.finished)).catch(() => {});
    pen.remove();
    if (mine === running) for (const one of mine) one.cancel();
  }
</script>

{#snippet part(drawn: TreeRings, g: number, name: string)}
  <g class="tr-g {name}" style:--g={g}>
    {#if drawn.hair}<path class="tr-hair" d={drawn.hair} />{/if}
    {#if drawn.ring}<path class="tr-ring" d={drawn.ring} />{/if}
    {#if drawn.tenth}<path class="tr-ten" d={drawn.tenth} />{/if}
  </g>
{/snippet}

<svg
  class="tr"
  class:tr--close={tree.close}
  class:tr-in={coming}
  viewBox={tree.viewBox}
  data-rings={rings ?? undefined}
  role={known ? 'img' : undefined}
  aria-label={rings === null ? undefined : treeLabel(rings)}
  aria-hidden={known ? undefined : 'true'}
  bind:this={svg}
>
  {#if known}
    {#if tree.pencil}<path class="tr-pencil" d={tree.pencil} />{/if}
    {#if tree.wood}
      <path class="tr-wood" d={tree.wood.d} />
      {#if tree.wood.heart}<path class="tr-heart" d={tree.wood.heart} />{/if}
    {/if}
    {#each tree.groups as group, g (g)}{@render part(group, g, '')}{/each}
    {#each tree.last ? [tree.last] : [] as last (tree.n)}{@render part(last, tree.groups.length, 'tr-last')}{/each}
    {#if tree.wood}
      {#if tree.wood.cracks}<path class="tr-crack" d={tree.wood.cracks} />{/if}
      {#each tree.wood.bark as bark, i (i)}
        <path class="tr-bark" class:tr-bark--out={i > 0} stroke-width={bark.width} stroke-dasharray={i > 0 ? '17 3 6 2 29 4 11 3' : undefined} d={bark.d} />
      {/each}
    {/if}
    <path class="tr-lit" class:on={lit !== null} d={ink} />
    {#if tree.bead}<circle class="tr-bead" cx={tree.bead.x} cy={tree.bead.y} r="2.7" />{/if}
  {/if}
  <circle class="tr-lamp" cx={HEART_AT.x} cy={HEART_AT.y} r={HEART_AT.r} />
  <path class="tr-mark" d={HEART_MARK} />
</svg>
