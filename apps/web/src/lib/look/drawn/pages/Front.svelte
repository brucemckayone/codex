<!--
  @component The front page, in the drawn look: what somebody who has not
  joined sees at the space's own address. Roots draw the space's mark, it
  becomes the sun on a lake, then a fall, a river, a jungle and someone
  breathing. The same data and rules as today's (`$lib/components/front/Front.svelte`);
  what stands where is decided in `./front`.

  WHOLE WITH NO SCRIPT. Every word, link and picture is in the page as it is
  sent, on plain paper and one plain dark stretch, with the mark drawn still.
  The moving picture (`../land/world`) is read only after that has been
  painted, and lies behind the words. Where it cannot be drawn, the still one
  is the page.
-->
<script module lang="ts">
  import sheet from '../styles/front.css?url';

  export { sheet };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import FrontHead from '$lib/components/front/FrontHead.svelte';
  import { toast } from '$lib/components/ui/Toast';
  import type { PersonRow, TopicRow } from '$lib/front/front-data';
  import type { FrontPage, FrontRead } from '$lib/front/front-page';
  import { createFrontPlayer } from '$lib/front/front-player.svelte';
  import { frontView } from '$lib/front/front-view';
  import * as m from '$paraglide/messages';
  import Begin from '../front/Begin.svelte';
  import Carrier from '../front/Carrier.svelte';
  import Needs from '../front/Needs.svelte';
  import Opening from '../front/Opening.svelte';
  import Portals from '../front/Portals.svelte';
  import Try from '../front/Try.svelte';
  import Ways from '../front/Ways.svelte';
  import { oncePainted } from '../land/after-paint';
  import { fitName, widthOf } from '../land/name-width';
  import type { Scene } from '../land/scene';
  import Failed from '../parts/Failed.svelte';
  import { doors } from '../visit/places';
  import { drawnFront } from './front';

  interface Props {
    front: FrontPage;
    /** Null when they were not read. */
    topics: readonly TopicRow[] | null;
    people: readonly PersonRow[] | null;
    tiers: readonly unknown[] | null;
    /** The reads that failed, where an empty list alone would read as "none". */
    failed: readonly FrontRead[];
  }

  const { front, topics, people, tiers, failed }: Props = $props();

  const view = $derived(frontView(front.input));
  const shown = $derived(drawnFront(front, { topics, people, tiers, failed }));
  const player = createFrontPlayer(() => front);

  /** How each way in is drawn: its words are the space's. */
  const join = $derived({
    orgId: front.org.id,
    signedIn: !!page.data.user,
    href: doors(page.url).join,
    words: view.ask,
  });

  let root: HTMLElement | undefined = $state();
  let land = $state.raw<Scene | null>(null);
  type Player = typeof import('$lib/components/ui/IntroVideoModal').IntroVideoModal;
  let Player = $state.raw<Player | null>(null);
  const readPlayer = async () => {
    Player ??= (await import('$lib/components/ui/IntroVideoModal')).IntroVideoModal;
  };

  onMount(() => {
    if (root) void fitName(root);
    return oncePainted(async (gone) => {
      const { startLand } = await import('../land/world');
      // They may have left while it was read.
      if (gone.aborted || !root) return undefined;
      // Ready before a press: a player read after it may lose its sound.
      if (front.film || shown.lead?.preview) readPlayer().catch(() => {});
      land = startLand(root) ?? null;
      return land ?? undefined;
    });
  });

  // Nothing behind a film is drawn while it plays.
  $effect(() => land?.cover(player.playing !== null));

  function play(open: () => void) {
    open();
    readPlayer().catch(() => {
      toast.error(m.drawn_front_play_failed());
      void player.close();
    });
  }
</script>

<FrontHead {front} {view} />

{#snippet head(title: string, say: string)}
  <header class="fp-ch"><h2>{title}</h2>{#if say}<p>{say}</p>{/if}</header>
{/snippet}

<div class="dr-page fp" bind:this={root} style:--fp-fit={widthOf(front.org.name)}>
  <div class="fp-sky" aria-hidden="true"><canvas class="fp-world"></canvas></div>
  <div class="fp-all">
    <Opening
      name={front.org.name}
      line={shown.line}
      what={shown.what}
      {join}
      film={view.top.film?.length ?? null}
      onfilm={(from) => play(() => player.film(from))}
    />
    <div class="fp-wood">{@render head(m.drawn_front_marrow_head(), m.drawn_front_marrow_say())}</div>
    <div class="fp-alive">
      {@render head(m.drawn_front_alive_head(), [shown.howMuch, m.drawn_front_alive_some()].filter(Boolean).join(' '))}
    </div>
    <div class="fp-burn">
      <Needs needs={shown.needs} more={shown.more} />
      {#each shown.lead ? [shown.lead] : [] as lead (lead.id)}
        <Try {lead} beside={shown.beside} onplay={(piece, from) => play(() => player.preview(piece, from))} />
      {:else}
        {#if shown.piecesLost}
          <section class="fp-liq"><div class="fp-try"><Failed say={m.drawn_pieces_failed()} /></div></section>
        {/if}
      {/each}
    </div>
    <div class="fp-soil"><Carrier carrier={shown.carrier} lost={shown.carrierLost} /></div>
    <div class="fp-inn">
      <section class="fp-wtr">{@render head(m.drawn_front_ripple_head(), m.drawn_front_ripple_say())}</section>
      <Portals {...shown.portals} />
      <Ways ways={shown.ways} {join} />
      <Begin last={shown.last} says={shown.begin} {join} membership={shown.ways.stay !== null} />
    </div>
  </div>
</div>

{#each player.playing && Player ? [{ playing: player.playing, Player }] : [] as open (open.playing)}
  <open.Player
    open={true}
    src={open.playing.src}
    renew={open.playing.renew}
    title={open.playing.title}
    poster={open.playing.poster}
    onclose={player.close}
  />
{/each}
