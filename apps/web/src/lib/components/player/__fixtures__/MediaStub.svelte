<!--
  A stand-in for VideoPlayer and AudioPlayer in GlobalPlayer's tests: one
  bare media element that says which piece it holds. AudioPlayer is hosted
  with `mini={false}`, VideoPlayer never passes `mini`, so that tells them
  apart. Each mount is counted, so a test can tell a swap from a remount.
-->
<script lang="ts">
  interface Props {
    src: string;
    contentId: string;
    mini?: boolean;
    [key: string]: unknown;
  }

  const { src, contentId, mini }: Props = $props();
  const g = globalThis as { __mediaStubMounts?: number };
  g.__mediaStubMounts = (g.__mediaStubMounts ?? 0) + 1;
</script>

{#if mini === false}
  <audio data-content-id={contentId} data-src={src}></audio>
{:else}
  <video data-content-id={contentId} data-src={src}></video>
{/if}
