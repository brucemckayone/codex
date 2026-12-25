<!--
  @component Dark or light. Both words and both signs are in the page and the
  styles show the one that fits (`.dr-when-…`), so it is right from the
  server's first paint, before anything runs.
-->
<script lang="ts">
  import { toggleTheme } from '$lib/theme.svelte';
  import * as m from '$paraglide/messages';
  import Icon from '../parts/Icon.svelte';

  /** `quiet` hides the word, for the panel's foot: it is still read out. */
  const { quiet = false, class: className = '' }: { quiet?: boolean; class?: string } = $props();
</script>

<button type="button" class={className} onclick={() => toggleTheme()}>
  <span class="dr-when-light"><Icon name="moon" /><span class={quiet ? 'hid' : undefined}>{quiet ? m.sidebar_theme_dark() : m.drawn_dark()}</span></span>
  <span class="dr-when-dark"><Icon name="sun" /><span class={quiet ? 'hid' : undefined}>{quiet ? m.sidebar_theme_light() : m.drawn_light()}</span></span>
</button>
