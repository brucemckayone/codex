<!--
  @component FrontImg

  One picture on the Front, always with its size (H: "a size on every
  picture", so nothing moves when it lands) and every width it is stored at,
  so a box never fetches more than it draws. The first screen's is eager and
  fetched first; every other one waits until it is near.
-->
<script lang="ts">
  import type { FrontImage } from '$lib/front/front-model';
  import { getThumbnailSrcset } from '$lib/utils/image';

  interface Props {
    image: FrontImage;
    alt: string;
    class?: string;
    /** The box it fills, for the browser's pick from the widths. */
    sizes?: string;
    eager?: boolean;
    hidden?: boolean;
  }

  const {
    image,
    alt,
    class: className,
    sizes = '(min-width: 48rem) 33vw, 80vw',
    eager = false,
    hidden = false,
  }: Props = $props();

  const srcset = $derived(image.srcset ?? getThumbnailSrcset(image.src));
</script>

<img
  class={className}
  src={image.src}
  srcset={srcset || undefined}
  sizes={srcset ? sizes : undefined}
  {alt}
  width={image.w}
  height={image.h}
  loading={eager ? 'eager' : 'lazy'}
  fetchpriority={eager ? 'high' : undefined}
  decoding="async"
  aria-hidden={hidden ? 'true' : undefined}
/>
