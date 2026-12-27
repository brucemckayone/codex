<!--
  @component Who made them, over the list when one maker is asked for: their
  face, what they say of themselves, and where else they are. Today's page has
  the same for a visitor, and it is said nowhere else to them.
-->
<script lang="ts">
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import { ownPicture } from '../parts/own-picture';
  import type { MakerSays } from './visitor';

  interface Props {
    maker: { name: string; avatarUrl: string | null };
    says: MakerSays | undefined;
  }
  const { maker, says }: Props = $props();

  const NAMES = {
    website: m.account_social_website,
    instagram: m.account_social_instagram,
    youtube: m.account_social_youtube,
    twitter: m.account_social_twitter,
  };
  let failed = $state<string | null>(null);
  const face = $derived(maker.avatarUrl ? getThumbnailUrl(maker.avatarUrl, 'sm') : null);
</script>

{#if says || (face && face !== failed)}
  <div class="xv-by">
    {#if face && face !== failed}
      <span class="ink-edge"><img src={face} alt="" width="112" height="112" decoding="async" {@attach ownPicture(face)} onerror={() => (failed = face)} /></span>
    {/if}
    {#each says ? [says] : [] as { bio, links } ('says')}
      <div>
        {#if bio}<p>{bio}</p>{/if}
        {#if links.length > 0}
          <p class="xv-by__l">
            {#each links as { to, href } (to)}
              <a class="ink-under" {href} target="_blank" rel="noopener noreferrer">{NAMES[to]()}<span class="hid">, {maker.name}</span></a>
            {/each}
          </p>
        {/if}
      </div>
    {/each}
  </div>
{/if}
