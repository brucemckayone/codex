<!--
  @component A piece's own picture, in its own colours, with the torn edge
  every picture has. With none (or one that does not load) its kind is drawn
  on a lighter paper, so a row never has a hole in it. Until it has come its
  place has a quiet tone, under the picture and nowhere else.
-->
<script lang="ts">
  import { getThumbnailSrcset } from '$lib/utils/image';
  import type { IconName } from '../draw/icons';
  import Icon from './Icon.svelte';
  import { ownPicture } from './own-picture';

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
  const srcset = $derived((shown && getThumbnailSrcset(shown)) || undefined);
</script>

<span class="ink-edge photo {className}" data-travels={travels}>
  {#if shown}
    <img
      src={shown}
      {srcset}
      {@attach ownPicture(shown, srcset)}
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
