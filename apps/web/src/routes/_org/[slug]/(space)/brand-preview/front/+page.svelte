<!--
  The selling page as a visitor sees it, in the brand studio's preview
  (Org Home epic 12, Codex-4mxee.12.3). The studio turns its preview here
  while "Your selling page" is open.

  THE UNSAVED CHOICES DRAW AT ONCE. The studio posts its unsaved brand to
  this frame (the preview bridge opens the frame's editor store), and the
  Front is drawn from the saved org with those choices over it
  (`withPending`), so a look, a layout or a word changes the page with no
  reload. Opened on its own, nothing is pending, and it is the saved Front.

  WHAT THE ORG HAS goes back to the studio (`reportFrontFacts`), read from
  the same input the page draws from, so the editor greys exactly the
  choices this page would not draw. A layout, switch or quote changed below
  the first screen scrolls the page to its block (H: "the preview opens at
  the block just changed"), at once under reduced motion.

  BAKE MODE (`?bake`): the studio's hidden frame for the world's poster
  (`$lib/front/front-poster-bake`). The saved Front in World, the world
  behind the words, nothing pending and nothing reported; it draws each
  shape the studio asks for, at the size the studio gives it.
-->
<script lang="ts">
  import { readFront } from '@codex/validation/pure';
  import type { FrontSettings } from '@codex/validation';
  import { onDestroy, onMount, tick } from 'svelte';
  import { page } from '$app/state';
  import { brandEditor, reportFrontFacts } from '$lib/brand-editor';
  import Front from '$lib/components/front/Front.svelte';
  import { changedBlock, frontFacts, withPending } from '$lib/front/front-editor';
  import { frontPageOf, posterColoursOf } from '$lib/front/front-page';
  import { answerBakes, bakeOrg } from '$lib/front/front-poster-bake';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // Read once: the frame is made for one use or the other.
  const bake = page.url.searchParams.has('bake');

  const pending = $derived(brandEditor.isOpen && !bake ? brandEditor.pending : null);
  const front = $derived(
    frontPageOf(bake ? bakeOrg(data.org) : withPending(data.org, pending), data)
  );

  $effect(() => {
    if (!bake) reportFrontFacts(frontFacts(front.input));
  });
  onDestroy(() => {
    if (!bake) reportFrontFacts(null);
  });

  onMount(() => {
    if (!bake) return;
    const colours = posterColoursOf(data.org);
    return answerBakes({
      colours,
      current: readFront(data.org.front).poster?.colours === colours,
      top: () => document.querySelector<HTMLElement>('.fr .fr-top'),
    });
  });

  let before: FrontSettings | null = null;
  $effect(() => {
    if (bake) return;
    const now: FrontSettings = $state.snapshot(pending?.front) ?? {};
    const block = before ? changedBlock(before, now) : null;
    before = now;
    if (!block) return;
    tick().then(() => {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      document
        .querySelector(`.fr [data-block="${block}"]`)
        ?.scrollIntoView({ block: 'start', behavior: reduce ? 'instant' : 'smooth' });
    });
  });
</script>

<svelte:head>
  <meta name="robots" content="noindex" />
</svelte:head>

<Front {front} visitor />
