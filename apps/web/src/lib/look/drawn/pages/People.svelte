<!--
  @component The people who make things here, in the drawn look, for somebody
  inside and for a visitor. The same one read as today's page, and its title,
  tags and addresses.

  It has no prototype. It is told as the front page tells it: "It begins with
  one person", and with one that person is the page. With more, the first is
  told large and each other the same, smaller; from the second page on nobody
  is told large. No list of one, no search and no filter.
-->
<script module lang="ts">
  import sheet from '../styles/people.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { page } from '$app/state';
  import { buildContentUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import Mark from '../frame/Mark.svelte';
  import Card from '../parts/Card.svelte';
  import Head from '../parts/Head.svelte';
  import OneWord from '../parts/OneWord.svelte';
  import Person from '../people/Person.svelte';
  import { type Maker, madeBy } from '../people/person';
  import { quietLast } from '../quiet';
  import { type Kind, kindName, numberWord } from '../say';

  interface Props {
    data: { creators: { items: Maker[]; total: number }; pagination: { page: number; limit: number } };
  }
  const { data }: Props = $props();
  const uid = $props.id();

  const people = $derived(data.creators.items);
  const total = $derived(data.creators.total);
  const at = $derived(data.pagination.page);
  const pages = $derived(Math.max(1, Math.ceil(total / data.pagination.limit)));

  const first = $derived(at === 1 ? (people[0] ?? null) : null);
  const others = $derived(first ? people.slice(1) : people);
  const head = $derived(total === 1 ? m.drawn_front_one_head() : m.drawn_people_many({ count: numberWord(total) }));

  const KINDS: Readonly<Record<string, Kind>> = { audio: 'audio', written: 'written' };
  const lately = $derived(
    quietLast(first?.recentContent ?? []).map((piece) => ({ ...piece, kind: KINDS[piece.contentType] ?? ('video' as const) }))
  );
  const more = $derived(
    first?.username && first.contentCount > lately.length
      ? { href: madeBy(first.username), label: m.drawn_people_all({ count: String(first.contentCount) }) }
      : null
  );

  const pageAt = (n: number) => {
    const url = new URL(page.url);
    if (n > 1) url.searchParams.set('page', String(n));
    else url.searchParams.delete('page');
    return `${url.pathname}${url.search}`;
  };
</script>

{#if people.length === 0}
  <OneWord
    title={total > 0 ? m.drawn_people_past() : m.drawn_people_none()}
    lines={total > 0 ? [] : [m.drawn_people_none_say()]}
  >
    {#if total > 0}
      <a class="dr-btn" href={pageAt(1)}>{m.drawn_people_first()}</a>
    {:else}
      <a class="dr-btn" href="/explore">{m.drawn_topics_explore()}</a>
    {/if}
  </OneWord>
{:else}
  <div class="dr-page dr-wrap pe" class:pe--one={total === 1}>
    <header class="dr-top">
      <h1>{head}</h1>
      {#if pages > 1}<p class="pe-at">{m.drawn_people_page({ page: String(at), pages: String(pages) })}</p>{/if}
    </header>

    {#each first ? [first] : [] as person (person.id)}
      <div class="pe-first">
        <Person {person} large />
        {#if total === 1}<Mark class="pe-mark" />{/if}
      </div>
      {#if lately.length > 0}
        <section class="pe-made" aria-labelledby="{uid}-made">
          <Head id="{uid}-made" title={m.drawn_people_lately()} link={more} />
          <ul>
            {#each lately as piece (piece.slug)}
              <li>
                <Card
                  id={piece.slug}
                  title={piece.title}
                  href={buildContentUrl(page.url, { slug: piece.slug, id: piece.slug })}
                  image={piece.thumbnailUrl}
                  kind={piece.kind}
                  what={kindName(piece.kind)}
                  sizes="(max-width: 47.99rem) 46vw, 20rem"
                />
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    {/each}

    {#if others.length > 0}
      <ul class="pe-all">
        {#each others as person (person.id)}<li><Person {person} /></li>{/each}
      </ul>
    {/if}

    {#if pages > 1}
      <nav class="pe-ways pe-pages" aria-label={m.drawn_people_pages()}>
        {#if at > 1}<a class="ink-under" href={pageAt(at - 1)} rel="prev">{m.drawn_people_before()}</a>{/if}
        {#if at < pages}<a class="ink-under" href={pageAt(at + 1)} rel="next">{m.drawn_people_after()}</a>{/if}
      </nav>
    {/if}
  </div>
{/if}
