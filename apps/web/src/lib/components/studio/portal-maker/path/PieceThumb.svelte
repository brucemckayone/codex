<!--
  @component PieceThumb

  A piece's own picture, or its kind where it has none. Hatched while nobody
  can open it.

  @prop picture  Its picture's address
  @prop kind     What it is
  @prop waits    It can't be opened yet
  @prop glide    Its name for what moves (`glide.ts`)
  @prop small    The small file will do
-->
<script lang="ts">
  import type { PortalPiece } from '@codex/shared-types';
  import { FileTextIcon, FilmIcon, HeadphonesIcon } from '$lib/components/ui/Icon';
  import { getThumbnailUrl } from '$lib/utils/image';

  interface Props {
    picture: string | null;
    kind: PortalPiece['kind'];
    waits?: boolean;
    glide?: string;
    small?: boolean;
  }
  const { picture, kind, waits = false, glide, small = false }: Props = $props();

  const ICONS = { video: FilmIcon, audio: HeadphonesIcon, written: FileTextIcon };
  const KindIcon = $derived(ICONS[kind]);
</script>

<span class="thumb" data-waits={waits ? '' : undefined} data-glide={glide} data-g="thumb">
  {#if picture}
    <img
      src={getThumbnailUrl(picture, small ? 'sm' : 'md')}
      alt=""
      loading="lazy"
      draggable="false"
    />
  {:else}
    <KindIcon size={18} />
  {/if}
</span>

<style>
  .thumb {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: var(--thumb-radius, var(--radius-md));
    background-color: var(--color-surface-tertiary);
    color: var(--color-text-secondary);
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .thumb[data-waits]::after {
    content: '';
    position: absolute;
    inset: 0;
    background: repeating-linear-gradient(
      135deg,
      color-mix(in oklab, var(--color-background) 80%, transparent) 0 5px,
      transparent 5px 10px
    );
  }
</style>
