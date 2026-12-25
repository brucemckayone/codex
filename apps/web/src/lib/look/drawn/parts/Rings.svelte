<!--
  @component A portal's rings (`../draw/rings`): the mark, a ring for each
  stage inked as far as this person has got, and a dot for each practice.

  With `href` each dot is a link. They stay out of the keyboard's way: the
  plain list beside says the same, so the drawing is hidden from a screen
  reader unless it is given a `label`.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { drawRings, type RingStage, roundDot } from '../draw/rings';

  interface Props {
    stages: readonly RingStage[];
    /** How wide it is shown, in pixels. Under 100 it is the small one. */
    width?: number;
    next?: number | null;
    at?: number;
    names?: boolean;
    numbers?: boolean;
    whole?: boolean;
    href?: (n: number) => string;
    label?: string;
    /** The dot that was pressed, counted from 1: a line is drawn round it. */
    picked?: number | null;
    /** The dot that is meant, here or in the list beside: it stands out. */
    near?: number | null;
    /** What it is to a page it can travel to (`../move/which`): `drawing:portal/<course>`. */
    travels?: string;
  }

  const {
    stages,
    width = 560,
    next = null,
    at = 0,
    names = true,
    numbers,
    whole = false,
    href,
    label,
    picked = null,
    near = null,
    travels,
  }: Props = $props();

  const id = $props.id();

  // Text made larger needs more room, or the names are left to the list.
  // Only the browser knows, so the server draws for ordinary text.
  let text = $state(1);
  onMount(() => {
    const size = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    text = Math.max(1, size / 16 || 1);
  });

  const drawing = $derived(
    drawRings(stages, { width, next, at, names, numbers: numbers ?? !!href, whole, text })
  );
  const pick = $derived(picked === null ? null : (drawing.dots.find((d) => d.n === picked) ?? null));
</script>

{#snippet dot(d: (typeof drawing.dots)[number])}
  {#if d.halo !== null}<circle class="halo" cx={d.x} cy={d.y} r={d.halo} />{/if}
  <circle class="hit" cx={d.x} cy={d.y} r={d.hit} />
  <path d={d.d} />
  {#if drawing.numbered}<text class="pr-n" x={d.x} y={d.y} dy=".36em" text-anchor="middle">{d.n}</text>{/if}
{/snippet}

<svg
  class="pr"
  class:pr--small={drawing.small}
  class:pr--told={drawing.numbered}
  viewBox="0 0 {drawing.width} {drawing.width}"
  width={drawing.width}
  height={drawing.width}
  data-whole={whole ? '' : undefined}
  data-travels={travels}
  role={label ? 'img' : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : 'true'}
>
  {#if !drawing.small}
    <defs>
      <radialGradient id="{id}-g">
        <stop offset="0" class="g0" /><stop offset=".62" class="g1" /><stop offset="1" class="g2" />
      </radialGradient>
      <radialGradient id="{id}-h" class="pr-hot" gradientUnits="userSpaceOnUse" cx={drawing.hot.x} cy={drawing.hot.y} r={drawing.hot.r}>
        <stop offset="0" class="h0" /><stop offset=".3" class="h1" /><stop offset="1" class="h2" />
      </radialGradient>
    </defs>
    <circle class="pr-light" cx={drawing.centre} cy={drawing.centre} r={drawing.light} fill="url(#{id}-g)" />
    <path class="pr-grain" d={drawing.grain} />
    {#if drawing.mark}<path class="pr-mark" d={drawing.mark} />{/if}
  {/if}
  {#each drawing.rings as ring, i (i)}
    <g class="pr-ring" data-ring={i} data-shut={ring.shut ? '' : undefined}>
      <path class="pale" d={ring.pale} />
      <path class="ink" style:fill={ring.hot ? `url(#${id}-h)` : undefined} d={ring.ink} />
    </g>
  {/each}
  <g class="pr-names">
    {#each drawing.names as name (name.stage)}
      <path id="{id}-n{name.stage}" fill="none" d={name.d} />
      <text data-ring={name.stage}><textPath href="#{id}-n{name.stage}" startOffset="50%" text-anchor="middle">{name.text}</textPath></text>
    {/each}
  </g>
  {#each drawing.dots as d (d.n)}
    {#if href}
      <a class="pr-bead" class:is-near={near === d.n} data-s={d.state} data-n={d.n} href={href(d.n)} tabindex="-1">{@render dot(d)}</a>
    {:else}
      <g class="pr-bead" data-s={d.state} data-n={d.n}>{@render dot(d)}</g>
    {/if}
  {/each}
  {#if drawing.place}<path class="pr-place" d={drawing.place} />{/if}
  {#if pick}<path class="pr-pick" d={roundDot(pick)} />{/if}
</svg>
