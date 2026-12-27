<!-- @component The filter's groups of choices, the same in the column and in the sheet. -->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import { carry, type Go } from './carry';
  import { type ChoiceGroup, fullest } from './filter.svelte';

  interface Props {
    groups: readonly ChoiceGroup[];
    /** A choice takes the place of the page before it in history. */
    replace: boolean;
    onchoose?: () => void;
    /** The page goes there itself. */
    go?: Go;
  }

  const { groups, replace, onchoose, go }: Props = $props();

  const id = $props.id();
  let every = $state<Record<string, boolean>>({});
</script>

{#each groups as group (group.key)}
  {@const cut = group.most !== undefined && fullest(group.choices, group.most).length < group.choices.length}
  <section class="fl__g" data-g={group.key} data-stacked={group.stacked ? '' : undefined} role="group" aria-labelledby="{id}-{group.key}">
    <h3 id="{id}-{group.key}">{group.title}</h3>
    <ul>
      {#each cut && !every[group.key] ? fullest(group.choices, group.most ?? 0) : group.choices as choice (choice.key)}
        <li>
          {#if choice.count === 0 && !choice.on}
            <span class="fl__c" data-quiet><span>{choice.label}</span> <small>0</small></span>
          {:else}
            <a
              class="fl__c"
              href={choice.href}
              data-on={choice.on ? '' : undefined}
              aria-current={choice.on ? 'true' : undefined}
              data-sveltekit-noscroll
              data-sveltekit-keepfocus
              data-sveltekit-replacestate={replace ? '' : undefined}
              onclick={(event) => {
                onchoose?.();
                carry(event, choice.href, go);
              }}
            ><span class="ink-under">{choice.label}</span>{#if choice.count !== null}{' '}<small>{choice.count}</small>{/if}</a>
          {/if}
        </li>
      {/each}
    </ul>
    {#if cut}
      <button class="fl__e" type="button" aria-expanded={every[group.key] === true} onclick={() => (every[group.key] = !every[group.key])}>
        <span class="ink-under">{every[group.key] ? m.drawn_topics_fewer() : m.drawn_topics_all({ count: String(group.choices.length) })}</span>
      </button>
    {/if}
    {#if group.note}<p>{group.note}</p>{/if}
  </section>
{/each}
