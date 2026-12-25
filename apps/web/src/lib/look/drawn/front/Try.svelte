<!--
  @component One to try, large, and two beside it. Its picture is a picture
  in the page; the drawing prints it into the paper when it can. With thirty
  seconds to play, a press on it plays them.
-->
<script lang="ts">
  import { page } from '$app/state';
  import type { FrontPiece } from '$lib/front/front-model';
  import { getThumbnailSrcset } from '$lib/utils/image';
  import { buildContentUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import { aboutPiece } from '../pages/front';

  interface Props {
    lead: FrontPiece;
    beside: FrontPiece[];
    onplay: (piece: FrontPiece, from: HTMLElement) => void;
  }

  const { lead, beside, onplay }: Props = $props();
  const href = (piece: FrontPiece) => buildContentUrl(page.url, { slug: piece.slug, id: piece.id });
  /**
   * Asked for in a way the drawing may use. Where whoever keeps the picture
   * does not lend it out it is asked for plainly, and stands as it is.
   */
  let lent = $state(true);
  let lost = $state(false);
  const failed = () => (lent ? (lent = false) : (lost = true));
</script>

<section class="fp-liq" aria-labelledby="fp-try">
  {#if lead.image && !lost}
    <figure class="fp-shot" data-travels="picture:piece/{lead.id}">
      <img
        src={lead.image.src}
        srcset={getThumbnailSrcset(lead.image.src) || undefined}
        sizes="(max-width: 56.25rem) 96vw, 58vw"
        width={lead.image.w}
        height={lead.image.h}
        alt=""
        loading="lazy"
        decoding="async"
        crossorigin={lent ? 'anonymous' : undefined}
        onerror={failed}
      />
      {#if lead.preview}
        <button type="button" class="fp-shot__b" aria-label={m.drawn_front_play_of({ title: lead.title })} onclick={(e) => onplay(lead, e.currentTarget)}>
          <span class="fp-pl" aria-hidden="true">{m.drawn_front_play()}</span>
        </button>
      {:else}
        <a class="fp-shot__b" href={href(lead)} tabindex="-1" aria-hidden="true"></a>
      {/if}
    </figure>
  {/if}
  <div class="fp-try">
    <h2 id="fp-try" data-travels="words:piece/{lead.id}"><a href={href(lead)}>{lead.title}</a></h2>
    {#if lead.desc}<p>{lead.desc}</p>{/if}
    <p class="fp-meta">{aboutPiece(lead)}</p>
    {#if beside.length}
      <ul class="fp-also">
        {#each beside as piece (piece.id)}
          <li><a href={href(piece)}><b>{piece.title}</b><span>{aboutPiece(piece)}</span></a></li>
        {/each}
      </ul>
    {/if}
  </div>
</section>
