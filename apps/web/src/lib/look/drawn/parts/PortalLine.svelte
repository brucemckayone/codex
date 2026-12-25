<!--
  @component A portal of theirs in one line, for a list (`<ul class="list">`):
  its rings, its name, that it is theirs, and how far they are. It opens the
  inside of it, or its own page where the way back in is. It opens nothing when
  it is closed and nothing may be offered (`../closed`).

  A ring for each stage; where its stages are not known, one ring, inked as
  far as they are. `stages` null is "not read yet": the place is kept.
-->
<script lang="ts">
  import Rings from './Rings.svelte';
  import Yours from './Yours.svelte';

  interface Props {
    /** The course's id: what travels into it goes by that. */
    id: string;
    title: string;
    /** Null: it leads nowhere, and its name is words. */
    href: string | null;
    /** How far, in words: "2 of 4 practices". */
    say: string;
    stages: readonly { done: number; total: number }[] | null;
    level?: 2 | 3 | 4;
  }

  const { id, title, href, say, stages, level = 3 }: Props = $props();
  const uid = $props.id();

  /** As wide as the prototype's, in a line. */
  const WIDTH = 58;
  const rings = $derived(stages?.map(({ done, total }) => ({ name: '', done, total })) ?? []);
</script>

<li class="it" data-id={id}>
  <div class="it__a">
    <span class="it__p it__p--rings">
      {#if rings.length > 0}<Rings stages={rings} width={WIDTH} travels="drawing:portal/{id}" />{/if}
    </span>
    <div class="it__w">
      <svelte:element this={`h${level}`} class="it__t">
        {#if href}<a class="it__l" {href} data-travels="words:portal/{id}" aria-describedby="{uid}-m">{title}</a>{:else}{title}{/if}
      </svelte:element>
      <span class="it__m" id="{uid}-m"><Yours /> <span class="ink-far">{say}</span></span>
    </div>
  </div>
</li>
