<!--
  @component From eight portals on: a field to find one by its words, and who
  can open it, each choice with how many there are. A choice with none is said
  and leads nowhere. What is asked is in the page's address, so Back takes it
  off and a link to it can be kept.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import FindField from '../filter/FindField.svelte';
  import { type Asked, askedHref, WHO, type Who } from './choose';

  interface Props {
    asked: Asked;
    /** How many there are under each, with the words asked for. Null: not known yet, or not read. */
    counts: Record<Who | 'all', number> | null;
    ontype: (words: string) => void;
    /** Enter, or the field was left. */
    onkeep: () => void;
    /** The first portal on the page, for Enter. */
    first: () => HTMLElement | null | undefined;
  }

  const { asked, counts, ontype, onkeep, first }: Props = $props();

  const NAME: Record<Who, () => string> = {
    open: m.drawn_portals_who_open,
    keep: m.drawn_portals_who_keep,
    member: m.drawn_portals_who_member,
  };
</script>

{#snippet choice(who: Who | null, label: string, count: number)}
  {#if count > 0 || who === asked.who}
    <a
      class="fl__c"
      href={askedHref({ ...asked, who: who === asked.who ? null : who })}
      data-on={who === asked.who ? '' : undefined}
      aria-current={who === asked.who ? 'true' : undefined}
      data-sveltekit-noscroll
      data-sveltekit-keepfocus><span class="ink-under">{label}</span> <small>{count}</small></a
    >
  {:else}
    <span class="fl__c" data-quiet>{label} <small>0</small></span>
  {/if}
{/snippet}

<div class="pp-f">
  <FindField value={asked.words} label={m.drawn_portals_find()} oninput={ontype} {onkeep} {first} />
  <nav aria-label={m.drawn_portals_who()} data-who>
    {#if counts}
      {@render choice(null, m.drawn_portals_who_all(), counts.all)}
      {#each WHO as who (who)}{@render choice(who, NAME[who](), counts[who])}{/each}
    {/if}
  </nav>
</div>
