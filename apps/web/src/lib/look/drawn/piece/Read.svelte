<!--
  @component A read that is open: its picture, its words, and in the margin a
  line that inks as they go down it, from where they were. The place itself is
  kept by the app (`$lib/piece/reading`); this only draws it.
-->
<script lang="ts">
  import { onMount } from 'svelte';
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
  }

  let { html, image, begun, words = $bindable(), travels }: Props = $props();

  let height = $state(0);
  let seen = $state(0);
  /** It never goes back up: what is read stays read. */
  const far = $derived(Math.min(1, Math.max(begun, seen)));
  const line = $derived.by(() => {
    if (height < 40) return '';
    const n = Math.max(8, Math.round(height / 14));
    return stroke(
      Array.from({ length: n }, (_, i): Point => [6 + Math.sin(i * 0.9) * 0.9 + Math.sin(i * 0.37) * 1.2, (i / (n - 1)) * height]),
      { w: 2.3, seed: 4, places: 1 }
    );
  });

  onMount(() => {
    if (!words) return;
    const box = words;
    const size = new ResizeObserver(() => {
      height = Math.round(box.offsetHeight);
    });
    size.observe(box);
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

<div class="rd">
  {#if image}<Photo class="rd__p" src={image} kind="written" eager sizes="(max-width: 64rem) 100vw, 42rem" {travels} />{/if}
  <div class="rd__m" aria-hidden="true">
    {#if line}
      <svg viewBox="0 0 12 {height}" width="12" {height}>
        <path class="off" d={line} />
        <path d={line} style:clip-path="inset(0 0 {((1 - far) * 100).toFixed(1)}% 0)" />
      </svg>
      <i style:translate="0 {(far * height).toFixed(0)}px" style:opacity={far > 0 && far < 1 ? 1 : 0}></i>
    {/if}
  </div>
  <div class="prose-content dr-read" tabindex="-1" bind:this={words}>{@html underATitle(html)}</div>
</div>
