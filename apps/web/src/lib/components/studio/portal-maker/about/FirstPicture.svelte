<!--
  @component FirstPicture

  An old page could open with a picture of its own, beside the portal's. There
  is one now, so its creator says which. Until then nothing changes for anybody.

  @prop address  The old picture's address
  @prop shown    The page opens with it now
  @prop cover    The portal has a picture of its own as well
  @prop onuse    It becomes the portal's
  @prop onleave  It is let go
-->
<script lang="ts">
  import { Button } from '$lib/components/ui';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';

  interface Props {
    address: string;
    shown: boolean;
    cover: boolean;
    onuse: () => void;
    onleave: () => void;
  }
  const { address, shown, cover, onuse, onleave }: Props = $props();
  const picture = $derived(getThumbnailUrl(address, 'sm'));
</script>

<div class="first">
  <img src={picture} alt="" width="160" height="107" />
  <div>
    <p>
      {#if !shown}{m.portal_maker_first_before()}{:else if cover}{m.portal_maker_first_instead()}{:else}{m.portal_maker_first_alone()}{/if}
    </p>
    <div class="first__acts">
      <Button variant="secondary" size="sm" onclick={onuse}>{m.portal_maker_first_use()}</Button>
      <Button variant="ghost" size="sm" onclick={onleave}>
        {shown && cover ? m.portal_maker_first_keep() : m.portal_maker_first_leave()}
      </Button>
    </div>
  </div>
</div>

<style>
  .first {
    display: grid;
    grid-template-columns: 10rem minmax(0, 1fr);
    align-items: start;
    gap: var(--space-4);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
  }

  img {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 3 / 2;
    object-fit: cover;
    border-radius: var(--radius-sm);
  }

  p {
    margin: 0 0 var(--space-2);
    color: var(--color-text);
  }

  .first__acts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  @media (--below-md) {
    .first {
      grid-template-columns: minmax(0, 1fr);
    }

    img {
      max-width: 14rem;
    }
  }
</style>
