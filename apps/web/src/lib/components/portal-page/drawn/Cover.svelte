<!--
  @component Cover

  A portal's cover on a drawn sales page: the red drawing made from it, else
  the photograph, and the photograph too when the drawing does not come. These
  pages keep their own ground in either theme, so the page says which it
  stands on. No size of its own: the page gives it one.

  @prop {PortalDocument['cover']} cover
  @prop {string} title - The portal's, for what is read out
  @prop {'paper' | 'dark'} [on] - The ground it stands on
-->
<script lang="ts">
  import type { PortalDocument } from '$lib/portals/sales/document';

  interface Props {
    cover: NonNullable<PortalDocument['cover']>;
    title: string;
    on?: 'paper' | 'dark';
  }

  const { cover, title, on = 'paper' }: Props = $props();

  let lost = $state<string | null>(null);
  const drawing = $derived(cover.drawn?.[on] ?? null);
  const shown = $derived(
    drawing && drawing !== lost ? { src: drawing, width: 960, height: 640 } : cover
  );
</script>

<img
  src={shown.src}
  width={shown.width}
  height={shown.height}
  alt="The cover of {title}"
  loading="lazy"
  decoding="async"
  onerror={() => (lost = drawing)}
/>
