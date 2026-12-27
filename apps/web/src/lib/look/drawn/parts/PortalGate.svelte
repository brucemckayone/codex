<!--
  @component A portal somebody is not in, as a place of its own and not a
  card: its drawing large, a light that comes on inside it as you reach it,
  its name, its own line, how it is had, and one way on, to its sales page.
  `big` is one across the page with its drawing at the side.
-->
<script lang="ts">
  import type { JourneyCardView } from '$lib/page-builder';
  import * as m from '$paraglide/messages';
  import { holdsWords } from '../say';
  import Engraving from './Engraving.svelte';
  import Icon from './Icon.svelte';
  import Yours from './Yours.svelte';

  interface Props {
    portal: JourneyCardView;
    /** Its sales page. */
    href: string;
    /** Open to them already, or the words for how it is had (null: not known). */
    open?: boolean;
    how?: string | null;
    /** They have bought it and never gone in: it says that it is theirs. */
    bought?: boolean;
    big?: boolean;
    side?: 'l' | 'r';
    level?: 2 | 3 | 4;
  }

  const { portal, href, open = false, how = null, bought = false, big = false, side = 'l', level = 3 }: Props = $props();
  const uid = $props.id();

  const holds = $derived(portal.practiceCount > 0 ? holdsWords(portal.practiceCount, portal.stageCount) : null);
  /** A stage's name as a sentence: on a phone they follow each other in one line. */
  const sentence = (name: string) => (/[.!?…]$/.test(name.trim()) ? name.trim() : `${name.trim()}.`);
  /** A picture whose file is not there counts as none: its words have the room. */
  let lost = $state(false);
  const has = $derived(!lost && (!!portal.coverEngraving || !!portal.coverImageUrl));

  /** Until the drawing is in, its place has a photograph's tone and no light: a light by itself is in nothing. */
  let came = $state(false);
  $effect(() => {
    // In already, before this page could hear it land.
    if ([...(picture?.querySelectorAll('img') ?? [])].some((img) => img.complete && img.naturalWidth > 0)) came = true;
  });

  // On a phone nothing is pointed at: the light is on in the one near the
  // middle of the screen.
  let picture = $state<HTMLElement>();
  let lit = $state(false);
  $effect(() => {
    if (!picture || !matchMedia('(hover: none)').matches) return;
    const near = new IntersectionObserver(
      ([entry]) => {
        lit = !!entry?.isIntersecting;
      },
      { rootMargin: '-34% 0px -34% 0px' }
    );
    near.observe(picture);
    return () => near.disconnect();
  });
</script>

<a
  class="px"
  class:px--big={big}
  class:px--bare={!has}
  data-side={side}
  {href}
  aria-labelledby="{uid}-t {uid}-go"
  aria-describedby={portal.tagline ? `${uid}-l` : undefined}
>
  {#if has}
    <span
      class="px__p"
      class:ink-edge={!came}
      data-waits={came ? undefined : ''}
      data-lit={lit ? '' : undefined}
      bind:this={picture}
      onloadcapture={() => (came = true)}
    >
      <Engraving engraving={portal.coverEngraving} cover={portal.coverImageUrl} onlost={() => (lost = true)} sizes={big ? '(max-width: 64rem) 100vw, 44rem' : '(max-width: 43.75rem) 100vw, 34rem'} />
      <i aria-hidden="true"></i>
    </span>
  {/if}
  <span class="px__w">
    {#if portal.kicker}<span class="px__k">{portal.kicker}</span>{/if}
    <svelte:element this={`h${level}`} id="{uid}-t">{portal.title}</svelte:element>
    {#if portal.tagline}<span class="px__l" id="{uid}-l">{portal.tagline}</span>{/if}
    {#if big && (portal.stageNames?.length ?? 0) > 1}
      <span class="px__s">{#each portal.stageNames ?? [] as name, i (i)}<span><b>{sentence(name)}</b></span>{' '}{/each}</span>
    {/if}
    <span class="px__n">
      {holds}
      {#if bought}<b><Yours /> <span>{m.drawn_portals_begin()}</span></b>
      {:else if open}<b>{m.drawn_gate_open()}</b>{:else if how}<b>{how}.</b>{/if}
    </span>
    <span class="px__go"><span class="ink-under" id="{uid}-go">{m.drawn_gate_see()}</span><Icon name="right" /></span>
  </span>
</a>
