<!--
  @component Whose it is: a name, what they do, and their own words to
  whoever comes, or what they say of themselves. All of it the space's own.
-->
<script lang="ts">
  import type { FrontPerson } from '$lib/front/front-model';
  import * as m from '$paraglide/messages';
  import type { Carrier } from '../pages/front';
  import Failed from '../parts/Failed.svelte';

  const { carrier, lost }: { carrier: Carrier | null; lost: boolean } = $props();
  /** To what they made: a space's own address has no page for a person. */
  const href = ({ username }: FrontPerson) =>
    username ? `/explore?creator=${encodeURIComponent(username)}` : '/explore';
</script>

{#each carrier ? [carrier] : [] as { person, say, note, about, others } (person.id)}
  <header class="fp-ch"><h2>{m.drawn_front_one_head()}</h2></header>
  <section class="fp-one" aria-label={m.drawn_front_one_label()}>
    <h3>{person.name}</h3>
    {#if say}<p class="fp-one__say">{say}</p>{/if}
    {#if note.length}
      <blockquote>{#each note as part, i (i)}<p>{i === 0 ? '“' : ''}{part}{i === note.length - 1 ? '”' : ''}</p>{/each}</blockquote>
    {:else if about}
      <div class="fp-one__about"><p>{about}</p></div>
    {/if}
    {#if others.length}
      <h4>{m.drawn_front_one_with()}</h4>
      <ul class="fp-also">{#each others as one (one.id)}<li><a href={href(one)}><b>{one.name}</b>{#if one.craft}<span>{one.craft}</span>{/if}</a></li>{/each}</ul>
    {/if}
  </section>
{:else}
  {#if lost}<Failed say={m.drawn_front_one_failed()} />{/if}
{/each}
