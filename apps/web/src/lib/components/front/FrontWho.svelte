<!--
  @component FrontWho

  "Who makes this" (H `who`): the org's people, as faces, or one of them
  writing as a letter (the org's own note, else that person's own words).
  The org may switch it off; with nobody to show it is not drawn.

  The people STREAM: the block keeps its box until they land. A failed
  read, or nobody, takes the box away only once it has landed, below the
  first screen, where nothing above it moves.
-->
<script lang="ts">
  import Awaits from '$lib/components/ui/Skeleton/Awaits.svelte';
  import Skeleton from '$lib/components/ui/Skeleton/Skeleton.svelte';
  import type { FrontPerson, FrontSettings } from '$lib/front/front-model';
  import { n } from '$lib/front/front-model';
  import { whoOf } from '$lib/front/front-view';
  import FrontImg from './FrontImg.svelte';

  interface Props {
    people: Promise<FrontPerson[] | null>;
    settings: FrontSettings;
    personHref: (person: FrontPerson) => string;
  }

  const { people, settings, personHref }: Props = $props();

  const off = $derived(settings.off?.includes('who') ?? false);
</script>

{#snippet face(p: FrontPerson, cls: string, sizes: string)}
  {#if p.image}
    <FrontImg class={cls} image={p.image} alt="" {sizes} />
  {:else}
    <span class="{cls} fr-blank" aria-hidden="true">{p.name.charAt(0)}</span>
  {/if}
{/snippet}

{#snippet row(list: FrontPerson[])}
  <ul class="fr-people" data-noimg={list.some((p) => p.image) ? undefined : ''}>
    {#each list as p (p.id)}
      <li>
        <a class="fr-person" href={personHref(p)}>
          {@render face(p, 'fr-person__img', '(min-width: 48rem) 22vw, 46vw')}
          <span class="fr-person__w">
            <b class="fr-person__t">{p.name}</b>
            {#if p.craft}<span>{p.craft}</span>{/if}
            <span class="fr-person__n">{n(p.count || 1, 'piece')}</span>
          </span>
        </a>
      </li>
    {/each}
  </ul>
{/snippet}

{#if !off}
  <Awaits value={people}>
    {#snippet waiting()}
    <section class="fr-sec" data-block="who" data-l="wait" aria-labelledby="frWho" aria-busy="true">
      <div class="fr-wrap">
        <header class="fr-head"><h2 class="fr-h2" id="frWho">Who makes this</h2></header>
        <div class="fr-wait" data-for="who" aria-hidden="true"><Skeleton height="auto" /><Skeleton height="auto" order={1} /><Skeleton height="auto" order={2} /><Skeleton height="auto" order={3} /></div>
      </div>
    </section>
    {/snippet}
    {#snippet children(list)}
    {@const v = whoOf(list, settings)}
    {#if v?.layout === 'letter'}
      {@const [first, ...rest] = v.people}
      <section class="fr-sec" data-block="who" data-l="letter" aria-labelledby="frWho">
        <div class="fr-wrap">
          <header class="fr-head"><h2 class="fr-h2" id="frWho">{v.title}</h2></header>
          {#if first}
            <figure class="fr-letter">
              <blockquote class="fr-letter__q">
                {#each v.letter as para, i (i)}<p>{para}</p>{/each}
              </blockquote>
              <figcaption class="fr-letter__by">
                {@render face(first, 'fr-letter__img', '3.5rem')}
                <span><b>{first.name}</b>{#if first.craft}<span>{first.craft}</span>{/if}</span>
              </figcaption>
            </figure>
          {/if}
          {#if rest.length}
            <h3 class="fr-h3 fr-letter__also">With</h3>
            {@render row(rest)}
          {/if}
        </div>
      </section>
    {:else if v}
      <section class="fr-sec" data-block="who" data-l="faces" aria-labelledby="frWho">
        <div class="fr-wrap">
          <header class="fr-head">
            <h2 class="fr-h2" id="frWho">{v.title}</h2>
            <p class="fr-sub">{v.sub}</p>
          </header>
          {@render row(v.people)}
        </div>
      </section>
    {/if}
    {/snippet}
  </Awaits>
{/if}
