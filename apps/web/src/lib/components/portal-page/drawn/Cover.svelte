<!--
  @component Cover

  A portal's cover on a drawn sales page: the red drawing made from it, else
  the photograph, and the photograph too when the drawing does not come. These
  pages keep their own ground in either theme, so the page says which it
  stands on. No size of its own: the page gives it one, and says in `sizes` how
  wide that is, so a phone fetches a phone's photograph. The drawing is one
  file, with no other to choose. A photograph whose address does not say its
  size has the room of a usual cover until it comes, so nothing under it jumps.

  @prop {PortalDocument['cover']} cover
  @prop {string} title - The portal's, for what is read out
  @prop {string} sizes - How wide it stands
  @prop {'paper' | 'dark'} [on] - The ground it stands on
-->
<script lang="ts">
  import type { PortalDocument } from '$lib/portals/sales/document';
  import { getThumbnailSrcset } from '$lib/utils/image';

  interface Props {
    cover: NonNullable<PortalDocument['cover']>;
    title: string;
    sizes: string;
    on?: 'paper' | 'dark';
  }

  const { cover, title, sizes, on = 'paper' }: Props = $props();

  let lost = $state<string | null>(null);
  const drawn = $derived(cover.drawn?.[on] ?? null);
  const drawing = $derived(drawn === lost ? null : drawn);
  const alt = $derived(`The cover of ${title}`);
</script>

{#if drawing}
  <img
    src={drawing}
    width="960"
    height="640"
    {alt}
    loading="lazy"
    decoding="async"
    onerror={() => (lost = drawing)}
  />
{:else}
  <img
    src={cover.src}
    srcset={getThumbnailSrcset(cover.src) || undefined}
    {sizes}
    width={cover.width}
    height={cover.height}
    style:aspect-ratio={cover.width && cover.height ? undefined : 'auto 16 / 9'}
    {alt}
    loading="lazy"
    decoding="async"
  />
{/if}
