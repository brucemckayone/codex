<!--
  @component FrontClose

  The close (H `close`): "Start free." once more, on the org's world (in the
  dawn's warmth, as a portal's close) or the first screen's picture, or on
  the page's own ground. Its world's poster waits until it is near.
-->
<script lang="ts">
  import type { Media } from '$lib/front/front-model';
  import type { PosterUrls } from '$lib/front/front-poster';
  import type { CloseView } from '$lib/front/front-view';
  import FrontAsk from './FrontAsk.svelte';
  import FrontImg from './FrontImg.svelte';
  import FrontPoster from './FrontPoster.svelte';
  import FrontWorld from './FrontWorld.svelte';

  interface Props {
    close: CloseView;
    media: Media;
    poster: PosterUrls | null;
    ask: string;
    me: 'new' | 'signed';
    busy: boolean;
    onfollow: () => void;
  }

  const { close, media, poster, ask, me, busy, onfollow }: Props = $props();

  let root: HTMLElement | undefined = $state();
  const words = () => (root ? [...root.querySelectorAll('.fr-close__in')] : []);
  const login = `/login?redirect=${encodeURIComponent('/')}`;
</script>

<section
  bind:this={root}
  class="fr-close"
  data-block="close"
  data-l={close.layout}
  data-dark={String(close.onGround)}
  id="close"
  aria-labelledby="frClose"
>
  {#if close.ground === 'world'}
    <div class="fr-ground" data-media="world">
      <FrontPoster {poster} first={false} />
      <FrontWorld at="close" {words} />
    </div>
  {:else if close.ground === 'picture' && media.pic}
    <div class="fr-ground" data-media="picture">
      <FrontImg class="fr-ground__img" image={media.pic} alt="" sizes="100vw" />
      <div class="fr-veil" aria-hidden="true"></div>
    </div>
  {/if}
  <div class="fr-close__in fr-wrap">
    <h2 class="fr-close__h" id="frClose">Start free.</h2>
    <p class="fr-close__t">It takes under a minute, and there is no card to enter.</p>
    <div class="fr-actions">
      <FrontAsk words={ask} v={close.onGround ? 'on-media' : 'primary'} {me} {busy} {onfollow} />
      <span class="fr-signin">
        <a class="fr-btn" data-v={close.onGround ? 'on-media-quiet' : 'quiet'} data-size="lg" href={login}>Sign in</a>
      </span>
    </div>
  </div>
</section>
