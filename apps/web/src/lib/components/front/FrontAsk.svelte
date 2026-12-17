<!--
  @component FrontAsk

  The one ask (H `ask`): "Join free" for a visitor, "Follow for free" for
  someone signed in who does not follow yet. BOTH words sit in the box,
  stacked (`.fr-swap`), so the box is the size of the longer and filling in
  who is looking after load moves nothing; the page's first HTML is the same
  for everyone (D2's first rule).

  A real address: signed out it opens the sign-up and comes back here.
  Signed in, a press follows (`onfollow`) instead of leaving.
-->
<script lang="ts">
  interface Props {
    words: string;
    /** The words once we know they are signed in. */
    signed?: string;
    v?: 'primary' | 'on-media';
    size?: 'sm' | 'md' | 'lg';
    /** Who is looking, filled in after load: `signed` follows on press. */
    me: 'new' | 'signed';
    busy?: boolean;
    onfollow: () => void;
  }

  const {
    words,
    signed = 'Follow for free',
    v = 'primary',
    size = 'lg',
    me,
    busy = false,
    onfollow,
  }: Props = $props();

  const JOIN = `/register?redirect=${encodeURIComponent('/')}`;

  function press(event: MouseEvent) {
    if (me !== 'signed') return;
    event.preventDefault();
    if (!busy) onfollow();
  }
</script>

<a
  class="fr-btn fr-ask"
  data-v={v}
  data-size={size}
  href={JOIN}
  data-fr-ask
  aria-busy={busy ? 'true' : undefined}
  onclick={press}
><span class="fr-swap"><span data-for="new">{words}</span><span data-for="signed">{signed}</span></span></a>
