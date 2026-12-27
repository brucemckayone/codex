<!--
  @component A read that is open: its picture, its words, and in the margin a
  line that inks as they go down it, from where they were. The place itself is
  kept by the app (`$lib/piece/reading`); this only draws it. What the page
  says of the end (`end`) shows as its last line comes; its room is kept from
  the start, so nothing under it moves.
-->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { readSoFar, underATitle } from '$lib/piece/reading';
  import { onScrollFrame } from '$lib/utils/on-scroll-frame';
  import { type Point, stroke } from '../draw/pen';
  import Photo from '../parts/Photo.svelte';

  interface Props {
    /** Rendered and sanitised on the server (renderContentBody). */
    html: string;
    image: string | null;
    /** How far they had come, 0 to 1. */
    begun: number;
    /** The words, for what keeps the place and takes them to it. */
    words?: HTMLElement;
    /** What it is called when a move carries its picture. */
    travels: string;
    end?: Snippet;
  }

  let { html, image, begun, words = $bindable(), travels, end }: Props = $props();

  let root = $state<HTMLElement>();
  /** The line runs beside all of it; what is read is its words, which begin below the picture. */
  let height = $state(0);
  let top = $state(0);
  let seen = $state(0);
  /** It never goes back up: what is read stays read. */
  const far = $derived(Math.min(1, Math.max(begun, seen)));
  /** Where they are on the line, 0 to 1. */
  const at = $derived(far > 0 && height > 0 ? (top + far * (height - top)) / height : 0);
  const line = $derived.by(() => {
    if (height < 40) return '';
    const n = Math.max(8, Math.round(height / 14));
    return stroke(
      Array.from({ length: n }, (_, i): Point => [6 + Math.sin(i * 0.9) * 0.9 + Math.sin(i * 0.37) * 1.2, (i / (n - 1)) * height]),
      { w: 2.3, seed: 4, places: 1 }
    );
  });

  onMount(() => {
    if (!words || !root) return;
    const [box, all] = [words, root];
    const size = new ResizeObserver(() => {
      height = Math.round(all.offsetHeight);
      top = Math.round(box.getBoundingClientRect().top - all.getBoundingClientRect().top);
    });
    size.observe(all);
    const stop = onScrollFrame(
      () => {
        seen = Math.max(seen, readSoFar(box.getBoundingClientRect(), innerHeight));
      },
      { inner: true }
    );
    return () => {
      size.disconnect();
      stop();
    };
  });
</script>

<div class="rd" bind:this={root}>
  {#if image}<Photo class="rd__p" src={image} kind="written" eager sizes="(max-width: 64rem) 100vw, 42rem" {travels} />{/if}
  <div class="rd__m" aria-hidden="true">
    {#if line}
      <svg viewBox="0 0 12 {height}" width="12" {height}>
        <path class="off" d={line} />
        <path d={line} style:clip-path="inset(0 0 {((1 - at) * 100).toFixed(1)}% 0)" />
      </svg>
      <i style:translate="0 {(at * height).toFixed(0)}px" style:opacity={at > 0 && at < 1 ? 1 : 0}></i>
    {/if}
  </div>
  <div class="prose-content dr-read" tabindex="-1" bind:this={words}>{@html underATitle(html)}</div>
</div>
<!-- Beside the words, and outside what the line is drawn along. -->
{#if end}<div class="rd rd-end" data-waits={seen < 1 ? '' : undefined}><div>{@render end()}</div></div>{/if}
