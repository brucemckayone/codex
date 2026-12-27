<!--
  @component What is in the share drawer, whichever shape it has: the card as
  it arrives in a chat, how the other person would get it, the ways to send it,
  and on a computer a square code of the address.
-->
<script lang="ts">
  import type { Attachment } from 'svelte/attachments';
  import { onDestroy } from 'svelte';
  import { toast } from '$lib/components/ui/Toast';
  import { getThumbnailUrl } from '$lib/utils/image';
  import * as m from '$paraglide/messages';
  import MARK from '../art/mark-288.webp?url';
  import Icon from '../parts/Icon.svelte';
  import { copyText } from './copy';
  import { PICTURES } from './pictures';
  import type { Shared } from './shared';
  import { squareCode } from './square-code';
  import { emailHref, messagesHref, publicUrl, whatsappHref } from './ways';
  import { howForThem, lineOf } from './words';

  interface Props {
    shared: Shared;
    onclose: () => void;
  }

  const { shared, onclose }: Props = $props();

  /** Held in the hand: it can send a message, and needs no code to be read by a phone. */
  const finger = matchMedia('(hover: none)').matches;
  const sent = $derived({ title: shared.title, space: shared.space, url: publicUrl(shared.url) });
  const line = $derived(lineOf(shared.about));
  const code = $derived(finger ? null : squareCode(sent.url));

  // The very picture a chat asks for, where the page knows it: shown here it is
  // also made, and the other app's reader does not wait for it. Then what the
  // page draws, then the space's mark.
  const pictures = $derived(
    [shared.share?.url, shared.picture && getThumbnailUrl(shared.picture, 'lg')].filter((url) => !!url)
  );
  let lost = $state(0);
  const picture = $derived(pictures[lost]);

  let box = $state<HTMLElement>();
  let said = $state<string | null>(null);
  let copied = $state(false);
  /** The browser would not copy it: they do. */
  let byHand = $state(false);
  let later: ReturnType<typeof setTimeout> | undefined;
  let back: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => {
    clearTimeout(later);
    clearTimeout(back);
  });

  async function copy() {
    said = null;
    if (!box) return;
    if (!(await copyText(sent.url, box))) {
      byHand = true;
      return;
    }
    copied = true;
    clearTimeout(back);
    back = setTimeout(() => (copied = false), 2600);
  }
  /** Picked as it comes and as it is gone to, for one press of Copy. */
  const picked: Attachment<HTMLInputElement> = (field) => {
    const pick = () => field.select();
    field.addEventListener('focus', pick);
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'nearest' });
    return () => field.removeEventListener('focus', pick);
  };

  /** An app opens at once. One that has not by now will not. */
  const OPENS_MS = 1800;
  let went = false;
  let away = false;
  /** They go to another app: the drawer is not still there when they come back. */
  function left() {
    went = true;
    said = null;
    clearTimeout(later);
    later = setTimeout(() => {
      if (document.hasFocus()) said = m.drawn_share_nothing();
      else away = true;
    }, OPENS_MS);
  }

  /**
   * The phone's own sheet. Some browsers say they have shared, or that it was
   * put away, and show nothing: quicker than a person could, it does not count.
   */
  const BY_HAND_MS = 400;
  async function more() {
    said = null;
    const began = performance.now();
    clearTimeout(later);
    later = setTimeout(() => (said = m.drawn_share_nothing()), OPENS_MS);
    const seen = () => performance.now() - began > BY_HAND_MS;
    try {
      await navigator.share({ title: sent.title, url: sent.url });
      clearTimeout(later);
      if (seen()) {
        onclose();
        toast.success(m.drawn_share_sent());
        return;
      }
    } catch (thrown) {
      clearTimeout(later);
      if (seen() && thrown instanceof DOMException && thrown.name === 'AbortError') {
        said = null;
        return;
      }
    }
    said = m.drawn_share_refused();
  }
</script>

<svelte:document onvisibilitychange={() => went && document.hidden && onclose()} />
<svelte:window onfocus={() => away && onclose()} />

{#snippet drawn(d: string)}<svg class="ink-i" viewBox="0 0 24 24" aria-hidden="true"><path {d} /></svg>{/snippet}

<div class="shr" bind:this={box}>
  <div class="shr__l">
    <figure class="shr__c" aria-label={m.drawn_share_card()}>
      <span class="shr__p" data-mark={picture ? undefined : ''}>
        {#if picture}
          <img src={picture} alt="" width="1200" height="630" decoding="async" onerror={() => (lost += 1)} />
        {:else}
          <img src={MARK} alt="" width="288" height="288" decoding="async" />
        {/if}
      </span>
      <figcaption>
        <b>{shared.title}</b>
        {#if line}<span>{line}</span>{/if}
        <small>{shared.space}</small>
      </figcaption>
    </figure>
    <p class="shr__n">{howForThem(shared)}</p>
  </div>

  <div class="shr__r">
    <ul class="shr__w">
      <li><a href={whatsappHref(sent)} target="_blank" rel="noopener noreferrer" onclick={left}>{@render drawn(PICTURES.whatsapp)}<span>{m.drawn_share_whatsapp()}</span></a></li>
      {#if finger}<li><a href={messagesHref(sent)} onclick={left}>{@render drawn(PICTURES.messages)}<span>{m.drawn_share_messages()}</span></a></li>{/if}
      <li><a href={emailHref(sent)} onclick={left}>{@render drawn(PICTURES.email)}<span>{m.drawn_share_email()}</span></a></li>
      <li>
        <button type="button" data-did={copied ? '' : undefined} onclick={copy}>
          {#if copied}<Icon name="check" />{:else}{@render drawn(PICTURES.copy)}{/if}
          <span>{copied ? m.drawn_share_copied() : m.drawn_share_copy()}</span>
        </button>
      </li>
      {#if finger && 'share' in navigator}<li><button type="button" onclick={more}>{@render drawn(PICTURES.more)}<span>{m.drawn_share_more()}</span></button></li>{/if}
    </ul>
    <p class="shr__s" role="status">{#if copied}<span class="hid">{m.piece_link_copied()}</span>{/if}{said}</p>
    {#if byHand}
      <label class="shr__f">{m.drawn_share_by_hand()}<input type="text" readonly value={sent.url} {@attach picked} /></label>
    {/if}
    {#if code}
      <div class="shr__q">
        <svg viewBox="-3 -3 {code.n + 6} {code.n + 6}" role="img" aria-label={m.drawn_share_code()}><path d={code.d} /></svg>
        <p>{m.drawn_share_point()}</p>
      </div>
    {/if}
  </div>
</div>
