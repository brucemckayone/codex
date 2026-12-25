<!--
  @component A part that could not be read. It keeps its place, says what is
  missing in its own words, and offers the one thing that helps: ask again.
  A plain link to this same page, so it works before any script has.
-->
<script lang="ts">
  import { page } from '$app/state';
  import * as m from '$paraglide/messages';

  interface Props {
    /** What could not be read, as a sentence. */
    say: string;
  }

  const { say }: Props = $props();
</script>

<p class="dr-quiet" role="status">
  {say}
  <a href="{page.url.pathname}{page.url.search}" data-sveltekit-reload>{m.drawn_try_again()}</a>
</p>
