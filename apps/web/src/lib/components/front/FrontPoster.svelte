<!--
  @component FrontPoster

  The world's first frame, painted with the HTML (H `poster`): a baked frame
  of the org's own world in two shapes, one per orientation, so the first
  paint is the world and not a gradient. Under it, until the frame arrives,
  and for a brand with no frame baked yet, the org's ground lit by its
  colours (`.fr-poster`, CSS). Never a picture that is not there.
-->
<script lang="ts">
  import type { PosterUrls } from '$lib/front/front-poster';
  import { POSTER_BOX } from '$lib/front/front-poster';

  interface Props {
    poster: PosterUrls | null;
    /** The first screen's: fetched first (the head preloads it). */
    first: boolean;
  }

  const { poster, first }: Props = $props();
</script>

<div class="fr-poster" aria-hidden="true">
  {#if poster}
    <picture>
      <source
        media="(orientation: portrait)"
        srcset="{poster.tall} {POSTER_BOX.tall[0]}w"
        sizes="100vw"
        width={POSTER_BOX.tall[0]}
        height={POSTER_BOX.tall[1]}
      />
      <img
        class="fr-poster__img"
        src={poster.wide}
        srcset="{poster.wide} {POSTER_BOX.wide[0]}w"
        sizes="100vw"
        alt=""
        width={POSTER_BOX.wide[0]}
        height={POSTER_BOX.wide[1]}
        loading={first ? 'eager' : 'lazy'}
        fetchpriority={first ? 'high' : undefined}
        decoding="async"
        data-poster
      />
    </picture>
  {/if}
</div>
