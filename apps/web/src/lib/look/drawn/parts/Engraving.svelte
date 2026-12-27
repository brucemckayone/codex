<!--
  @component A portal's picture: the red engraving made from its own cover, on
  paper or in the dark. Until a cover has been engraved, the photograph itself;
  with no cover, nothing is drawn and the place keeps its size.

  Both versions are in the page and the styles show the one that fits
  (`.dr-eng`), so the dark theme swaps them with no script. The one that is
  hidden is `loading="lazy"` and is never fetched.

  In something that can be pressed it takes its cover's colours where it is
  pointed at (`./takes-colours`).
-->
<script lang="ts">
  import { getThumbnailSrcset } from '$lib/utils/image';
  import { ownPicture } from './own-picture';
  import { takesColours } from './takes-colours';

  interface Props {
    engraving?: { paper: string; dark: string } | null;
    cover?: string | null;
    /** `dark` stands on a dark band whatever the theme. */
    on?: 'page' | 'dark';
    sizes?: string;
    eager?: boolean;
    /** Nothing of it loads: whoever drew a place for it can take it away. */
    onlost?: () => void;
  }

  const { engraving = null, cover = null, on = 'page', sizes = '30rem', eager = false, onlost }: Props = $props();

  let failed = $state<string[]>([]);
  const ok = (url: string | null | undefined) => (url && !failed.includes(url) ? url : null);
  const paper = $derived(ok(engraving?.paper));
  const dark = $derived(ok(engraving?.dark));
  const photo = $derived(!paper || !dark ? ok(cover) : null);
  const photos = $derived((photo && getThumbnailSrcset(photo)) || undefined);
  function lost(url: string) {
    failed = [...failed, url];
    if (!photo && !(paper && dark)) onlost?.();
  }
</script>

{#if photo}
  <img
    class="dr-eng dr-eng--photo"
    src={photo}
    srcset={photos}
    {@attach ownPicture(photo, photos)}
    {sizes}
    alt=""
    decoding="async"
    loading={eager ? 'eager' : 'lazy'}
    onerror={() => lost(photo)}
  />
{:else if paper && dark}
  {#if on === 'page'}
    <img class="dr-eng dr-eng--paper" src={paper} {@attach ownPicture(paper)} {@attach takesColours(cover)} width="960" height="640" alt="" decoding="async" loading={eager ? 'eager' : 'lazy'} onerror={() => lost(paper)} />
  {/if}
  <img class="dr-eng dr-eng--dark" data-on={on} src={dark} {@attach ownPicture(dark)} {@attach takesColours(cover)} width="960" height="640" alt="" decoding="async" loading={eager && on === 'dark' ? 'eager' : 'lazy'} onerror={() => lost(dark)} />
{/if}
