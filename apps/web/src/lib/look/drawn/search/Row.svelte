<!--
  @component One thing Search found, in a line: a small picture, its name with
  what was typed marked, what it is and how it is had, and the part of its
  description that matched where nothing else says why it is here.

  `best`: the first of them. It stands larger, and always says a little of
  what it is. One of the quiet pictures (`../quiet`) stays small there too.
-->
<script lang="ts">
  import { portalTakesOf, takesOf } from '$lib/for-you/takes';
  import { markParts, type ScopeContext, type SearchHit } from '$lib/search/screen';
  import * as m from '$paraglide/messages';
  import Engraving from '../parts/Engraving.svelte';
  import Icon from '../parts/Icon.svelte';
  import Photo from '../parts/Photo.svelte';
  import Yours from '../parts/Yours.svelte';
  import { isQuiet } from '../quiet';
  import { howPiece, howPortal, whatIs, whatPortal } from '../say';
  import { heldAs, type Holds, partOf, saidAlready, type TopicWords } from './find';

  interface Props {
    hit: SearchHit;
    href: string;
    tokens: readonly string[];
    ctx: ScopeContext;
    topicWords: TopicWords;
    holds: Holds;
    /** Who made it is worth saying: there is more than one maker here. */
    makers: boolean;
    best?: boolean;
    level?: 2 | 3;
    onopen: (hit: SearchHit) => void;
  }

  const { hit, href, tokens, ctx, topicWords, holds, makers, best = false, level = 3, onopen }: Props = $props();
  const uid = $props.id();

  const access = $derived(ctx.access);
  const takes = $derived(
    !access.ok
      ? null
      : hit.piece
        ? takesOf(hit.piece, access.value)
        : hit.portal && portalTakesOf(hit.portal, access.value, ctx.yours)
  );
  const theirs = $derived(takes?.kind === 'bought' || (!!hit.portal && ctx.yours.has(hit.portal.pageId)));
  const how = $derived(
    hit.piece
      ? howPiece(hit.piece, access)
      : hit.portal
        ? howPortal(hit.portal, access, ctx.yours).words
        : null
  );
  const what = $derived(
    hit.portal
      ? whatPortal(hit.portal.practiceCount)
      : whatIs(hit.kind === 'portal' ? 'video' : hit.kind, hit.durationSeconds)
  );
  const said = $derived(
    best
      ? (hit.description ?? '')
      : saidAlready(hit, tokens, topicWords)
        ? ''
        : partOf(hit.description, tokens)
  );

  /** The stage or the practice it was found by, said for itself. */
  const within = $derived(heldAs(hit, tokens, topicWords, holds));
  const small = $derived(!best || (!!hit.piece && isQuiet(hit.piece)));

  let lost = $state(false);
  const drawing = $derived(!lost && !!hit.portal && !!(hit.portal.coverEngraving || hit.portal.coverImageUrl));
</script>

{#snippet marked(text: string)}{#each markParts(text, tokens) as part, i (i)}{#if part.mark}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}{/snippet}

<li class={['it', best && 'sr__b']} data-small={best && small ? '' : undefined}>
  <div class="it__a">
    {#if hit.portal}
      <span class="it__p it__p--art" data-travels="drawing:portal/{hit.portal.courseId}">
        {#if drawing}
          <Engraving engraving={hit.portal.coverEngraving} cover={hit.portal.coverImageUrl} sizes={best ? '17rem' : '5rem'} onlost={() => (lost = true)} />
        {:else}
          <span class="cd__none"><Icon name="portals" /></span>
        {/if}
      </span>
    {:else if hit.kind !== 'portal'}
      <Photo class="it__p" src={hit.thumbnail} kind={hit.kind} sizes={small ? '5rem' : '(max-width: 43.75rem) 40vw, 17rem'} travels="picture:piece/{hit.piece?.id}" />
    {/if}
    <div class="it__w">
      <svelte:element this={`h${level}`} class="it__t">
        <a
          class="it__l"
          {href}
          data-sr-nav
          data-sr-key={hit.key}
          data-sr-best={best ? '' : undefined}
          data-travels={hit.portal ? `words:portal/${hit.portal.courseId}` : `words:piece/${hit.piece?.id}`}
          aria-describedby="{uid}-m"
          onclick={() => onopen(hit)}
        >{@render marked(hit.title)}</a>
      </svelte:element>
      <span class="it__m" id="{uid}-m">
        {#if theirs}<Yours />{/if}
        {what}{#if makers && hit.maker}. {m.drawn_search_maker({ maker: hit.maker.name })}{/if}{#if how && !theirs}. {how}{/if}
      </span>
      {#if within}<span class="sr__p">{m.drawn_search_within()} {@render marked(within)}</span>{/if}
      {#if said && (best || !within)}<span class="sr__p">{@render marked(said)}</span>{/if}
    </div>
  </div>
</li>
