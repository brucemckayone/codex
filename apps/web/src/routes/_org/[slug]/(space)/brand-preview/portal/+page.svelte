<!--
  A portal's sales page as visitors will see it, in the frame beside its
  creator. It is the page itself, the same component the public address draws,
  given the draft instead of what is live.

  Opened on its own it has nothing to say: the maker sends it a portal
  (`page-talk.ts`), and nothing is read here about anybody's.

  WHAT IS PRESSED. What plays, plays, and what opens, opens. A link would leave
  for a page that is not beside anybody, so it stays; it and every word tell the
  maker which part was pressed, and the maker opens the place it is written.
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import PortalSalesPage from '$lib/components/portal-page/PortalSalesPage.svelte';
  import WriteName from '$lib/components/studio/portal-maker/page/WriteName.svelte';
  import WriteWords from '$lib/components/studio/portal-maker/page/WriteWords.svelte';
  import { resolveWorld } from '$lib/components/ui/PortalWorld';
  import { goToPart, partOf, watchParts } from '$lib/portal-maker/page-parts';
  import { type MakerLine, type ShownPortal, talkToMaker } from '$lib/portal-maker/page-talk';
  import { wordUnder } from '$lib/portal-maker/page-writing';
  import { type SalesInput, salesPageOf } from '$lib/portals/sales/chapters';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  let shown = $state.raw<ShownPortal | null>(null);
  /** The name while it is written here: the maker hears it, and need not send it back. */
  let typed = $state<string | null>(null);
  /** The page that has taken the window. */
  let taken = $state<string | null>(null);
  let maker: MakerLine | null = null;
  let name: ReturnType<typeof WriteName> | undefined = $state();

  const title = $derived(typed ?? shown?.input.course.title ?? '');
  const input = $derived<SalesInput | null>(
    shown && {
      ...shown.input,
      course: { ...shown.input.course, title: title.trim() ? title : (shown.asks ?? title) },
    }
  );
  const drawn = $derived(data.drawn);
  /** A page is drawn in one light from its start, so another light is a new start. */
  const start = $derived(`${drawn?.id ?? ''} ${shown?.world ?? ''}`);
  /**
   * The page is there, so what lies over it may come. As it takes the window it
   * puts what is beside it out of reach, so with each new one that starts again.
   */
  const there = $derived(!!shown && taken === start);
  $effect(() => {
    const now = start;
    if (shown) void onPage(() => (taken = now));
  });
  const sales = $derived(input && !drawn ? salesPageOf(input) : null);
  const picture = $derived(shown?.guidePicture ?? null);
  const sellPreview = $derived(
    Promise.resolve({ intro: null, reel: null, guidePictureUrl: picture })
  );

  async function onPage(run: () => void): Promise<void> {
    await tick();
    run();
  }

  // While a name is asked for there is nothing else to look at.
  $effect(() => {
    if (there && !shown?.asks) return watchParts(document, (part) => maker?.tell({ say: 'at', part }));
  });

  onMount(() => {
    maker = talkToMaker((message) => {
      if (message.say === 'show') {
        const { portal } = message;
        if (!portal.asks) typed = null;
        shown = portal;
        const other = portal.page !== (data.page ?? '');
        if (other)
          void goto(`?page=${encodeURIComponent(portal.page)}`, {
            replaceState: true,
            keepFocus: true,
            noScroll: true,
          });
      }
      if (message.say === 'go') void onPage(() => goToPart(document, message.part));
      if (message.say === 'write') void onPage(() => void tick().then(() => name?.write()));
    });
    maker?.tell({ say: 'ready' });
    // The app asks for a page as a hand passes over its link. Nobody goes
    // anywhere from here, so nothing is asked for.
    const { dataset } = document.body;
    const was = dataset.sveltekitPreloadData;
    if (maker) dataset.sveltekitPreloadData = 'off';
    return () => {
      maker?.stop();
      if (was) dataset.sveltekitPreloadData = was;
    };
  });

  /** What does something by itself, on every page. */
  const PLAYS = 'button, summary, video, audio, input, label, select, textarea';
  function onclickcapture(event: MouseEvent): void {
    if (!maker || shown?.asks || !(event.target instanceof Element)) return;
    // The cursor went there as it was pressed. What it stands in does nothing.
    if (shown?.words && wordUnder(event.target, shown.words)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const link = event.target.closest('a[href]');
    if (link?.getAttribute('href')?.startsWith('#')) return;
    if (link) {
      event.preventDefault();
      event.stopPropagation();
    } else if (event.target.closest(PLAYS)) return;
    const part = event.target.closest('h1') ? 'title' : partOf(event.target);
    if (part) maker.tell({ say: 'pressed', part });
  }
</script>

<svelte:head>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>
<svelte:document {onclickcapture} />

{#if input && drawn}
  <!-- Named here: `<drawn.Shell>` on a `$derived` draws nothing on the server. -->
  {@const DrawnShell = drawn.Shell}
  {#key start}
    <DrawnShell
      {drawn}
      {input}
      signedIn={false}
      checkout="/"
      {sellPreview}
      builder={null}
      path={page.url.pathname}
      world={shown?.world}
    />
  {/key}
{:else if input && sales}
  <PortalSalesPage
    chapters={sales.chapters}
    lead={sales.lead}
    world={resolveWorld(shown?.world)}
    cover={input.course.coverImageUrl ?? null}
    title={input.course.title}
    {sellPreview}
    checkout={() => '/'}
    builder={null}
    backHref="/"
  />
{/if}

{#if there && shown?.asks}
  <WriteName
    bind:this={name}
    {title}
    asks={shown.asks}
    ontype={(next) => {
      typed = next;
      maker?.tell({ say: 'typed', title: next });
    }}
    ondone={() => maker?.tell({ say: 'done' })}
  />
{:else if there && shown?.words}
  <WriteWords
    words={shown.words}
    onwriting={(key, on) => maker?.tell({ say: 'writing', key, part: on && partOf(on) })}
    onwrote={(key, text) => maker?.tell({ say: 'wrote', key, text })}
  />
{/if}
