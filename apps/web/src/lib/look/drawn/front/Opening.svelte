<!--
  @component The first screen: the space's name across the whole page, its
  mark under it, and in the corner what this is and the way in.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import Mark from '../frame/Mark.svelte';
  import Join from '../visit/Join.svelte';
  import type { JoinProps } from './props';

  interface Props {
    name: string;
    line: string;
    what: string;
    join: JoinProps;
    /** How long the space's own film is, when it has one. */
    film: string | null;
    onfilm: (from: HTMLElement) => void;
  }

  const { name, line, what, join, film, onfilm }: Props = $props();
  /** Longer than fits one line as letters to press into the paper. */
  const long = $derived(name.length > 14);
</script>

<section class="fp-top" aria-labelledby="fp-h1">
  <h1 id="fp-h1" class="fp-name" data-long={long ? '' : undefined}>{name}</h1>
  <Mark class="fp-mark" />
  <div class="fp-top__r">
    <p class="fp-line">{line}</p>
    {#if what}<p class="fp-what">{what}</p>{/if}
    <div class="fp-top__a">
      <div class="fp-acts">
        <Join {...join} />
        {#if film}
          <button type="button" class="fp-btn2 fp-btn2--play" onclick={(e) => onfilm(e.currentTarget)}>{m.org_hero_watch_film_duration({ duration: film })}</button>
        {/if}
      </div>
      <p class="fp-meta">{m.drawn_visit_free()}</p>
    </div>
  </div>
</section>
