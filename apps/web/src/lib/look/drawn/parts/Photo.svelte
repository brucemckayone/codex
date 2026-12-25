<!--
  @component A piece's own picture, in its own colours, with the torn edge
  every picture has. With none (or one that does not load) its kind is drawn
  on a lighter paper, so a row never has a hole in it.
-->
<script lang="ts">
  import { getThumbnailSrcset } from '$lib/utils/image';
  import type { IconName } from '../draw/icons';
  import Icon from './Icon.svelte';

  interface Props {
    src: string | null | undefined;
    kind: 'video' | 'audio' | 'written' | 'article';
    /** How wide it is shown, as in an <img>. */
    sizes?: string;
    /** It is in the first view. */
    eager?: boolean;
    class?: string;
    /** What it is, if the same picture stands on the page it leads to (`../move/which.ts`). */
    travels?: string;
  }

  const { src, kind, sizes = '17rem', eager = false, class: className = '', travels }: Props = $props();

  const KIND: Record<Props['kind'], IconName> = {
    video: 'film',
    audio: 'recording',
    written: 'read',
    article: 'read',
  };

  let failed = $state<string | null>(null);
  const shown = $derived(src && src !== failed ? src : null);
</script>

<span class="ink-edge {className}" data-travels={travels}>
  {#if shown}
    <img
      src={shown}
      srcset={getThumbnailSrcset(shown) || undefined}
      {sizes}
      alt=""
      decoding="async"
      loading={eager ? 'eager' : 'lazy'}
      fetchpriority={eager ? 'high' : undefined}
      onerror={() => (failed = shown)}
    />
  {:else}
    <span class="cd__none"><Icon name={KIND[kind]} /></span>
  {/if}
</span>
