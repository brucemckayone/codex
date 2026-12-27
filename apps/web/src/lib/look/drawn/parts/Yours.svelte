<!-- @component The sign for a portal that is theirs, with its word. Only for what is theirs, and always the same one. -->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import Icon from './Icon.svelte';

  /** `quiet` hides the word, for a tight place: it is still read out. */
  const { quiet = false }: { quiet?: boolean } = $props();
</script>

<span class="ink-yours"><Icon name="yours" /><span class={quiet ? 'hid' : undefined}>{m.drawn_yours()}</span></span>
