<!--
  @component One person who makes things here: their name, what they do, their
  own words, and where else they are. The first is told large and in words
  alone, as the front page tells them; another has their picture where there
  is one, and nothing in its place where there is not.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { buildOrgUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import { ownPicture } from '../parts/own-picture';
  import { linksOf, type Maker, madeBy, wordsOf } from './person';

  interface Props {
    person: Maker;
    large?: boolean;
  }
  const { person, large = false }: Props = $props();
  const uid = $props.id();

  const NAMES = {
    website: m.account_social_website,
    instagram: m.account_social_instagram,
    youtube: m.account_social_youtube,
    twitter: m.account_social_twitter,
  };

  const { say, about } = $derived(wordsOf(person.bio));
  const links = $derived(linksOf(person.socialLinks));
  let failed = $state<string | null>(null);
  const face = $derived(!large && person.avatarUrl ? getThumbnailUrl(person.avatarUrl, 'sm') : null);
  /** Beside the large one the pictures themselves stand, with this way at their head. */
  const all = $derived(!large && person.username && person.contentCount > 0 ? madeBy(person.username) : null);
</script>

<article class="pe-p" class:pe-p--one={large} aria-labelledby={uid}>
  {#if face && face !== failed}
    <span class="ink-edge pe-face"><img src={face} alt="" width="112" height="112" decoding="async" loading="lazy" {@attach ownPicture(face)} onerror={() => (failed = face)} /></span>
  {/if}
  <div>
    <h2 id={uid}>{person.name}</h2>
    {#if say}<p class="pe-say">{say}</p>{/if}
    {#if about}<p class="pe-words">{about}</p>{/if}
    {#if all || links.length > 0}
      <p class="pe-ways">
        {#if all}
          <a class="ink-under" href={all}>{person.contentCount === 1 ? m.drawn_people_all_one() : m.drawn_people_all({ count: String(person.contentCount) })}<span class="hid">, {person.name}</span></a>
        {/if}
        {#each links as { to, href } (to)}
          <a class="ink-under" {href} target="_blank" rel="noopener noreferrer">{NAMES[to]()}<span class="hid">, {person.name}</span></a>
        {/each}
      </p>
    {/if}
    {#if person.organizations.length > 0}
      <p class="pe-ways pe-also">
        <span>{m.drawn_people_also()}</span>
        {#each person.organizations as { slug, name } (slug)}<a class="ink-under" href={buildOrgUrl(page.url, slug, '/')}>{name}</a>{/each}
      </p>
    {/if}
  </div>
</article>
