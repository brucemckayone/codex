<!--
  @component A part that could not be read. It keeps its place, says what is
  missing in its own words, and offers the one thing that helps: ask again.
  A plain link to this same page, so it works before any script has. Where the
  part can be asked for alone (`onagain`), the page stays as it is.
-->
<script lang="ts">
  import { page } from '$app/state';
  import * as m from '$paraglide/messages';

  interface Props {
    /** What could not be read, as a sentence. */
    say: string;
    /** This page's address, where it is not the one the page was opened at. */
    href?: string;
    onagain?: () => void;
  }

  const { say, href, onagain }: Props = $props();

  function again(event: MouseEvent) {
    if (!onagain) return;
    event.preventDefault();
    onagain();
  }
</script>

<p class="dr-quiet" role="status">
  {say}
  <a href={href ?? `${page.url.pathname}${page.url.search}`} data-sveltekit-reload onclick={again}>{m.drawn_try_again()}</a>
</p>
