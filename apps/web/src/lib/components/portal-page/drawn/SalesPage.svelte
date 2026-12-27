<!--
  @component SalesPage

  What every drawn sales page shares, round whichever one the portal uses: the
  document made from what the portal holds today, where its links go, its
  film, and the guide's photograph. It loads with the page (`index.ts`), so a
  space without the drawn look downloads none of it.

  The film plays in the app's own theatre (`IntroVideoModal`), with its
  captions, its sound and its controls. The guide's photograph and the film
  are streamed after the page; neither holds it up, and neither moves
  anything when it arrives.
-->
<script lang="ts">
  import type { CourseSellPreview } from '@codex/shared-types';
  import { flushSync } from 'svelte';
  import IntroVideoModal from '$lib/components/ui/IntroVideoModal/IntroVideoModal.svelte';
  import { filmPlays } from '$lib/page-builder/kit/model/films';
  import { isPortalWorldId } from '$lib/page-builder/kit/model/ids';
  import type { FullFilm } from '$lib/page-builder/kit/page-context';
  import { filmPressLabel } from '$lib/page-builder/kit/primitives/film-copy';
  import {
    type FilmSource,
    filmRenewal,
    filmSource,
  } from '$lib/page-builder/kit/primitives/film-source';
  import type { PreviewMedia, SalesFilm, SellPreview } from '$lib/page-builder/render/types';
  import type { SalesInput } from '$lib/portals/sales/chapters';
  import { portalDocumentOf } from '$lib/portals/sales/document';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { MARROW } from './brand';
  import type { DrawnSalesPage } from './index';
  import { OFFER_PARAM } from './props';

  /** As the server sends it: with the photograph that was chosen for the guide. */
  type Preview = SellPreview & Pick<CourseSellPreview, 'guidePictureUrl'>;
  interface Props {
    drawn: DrawnSalesPage;
    /** What today's page is made from: the same words, stages and offer. */
    input: SalesInput;
    signedIn: boolean;
    checkout: string;
    sellPreview: Promise<Preview | null>;
    requestFilm?: (film: SalesFilm) => Promise<FullFilm | null>;
    /** Where the builder opens this page, for its manager looking at a draft; else null. */
    builder: string | null;
    /** This page's own path, to come back to after signing in. */
    path: string;
    /** The weather its design names, if it names any. */
    world?: unknown;
  }

  const { drawn, input, signedIn, checkout, sellPreview, requestFilm, builder, path, world }: Props =
    $props();

  const Page = $derived(drawn.Page);
  const doc = $derived(portalDocumentOf(input));
  const links = $derived({
    home: '/',
    signIn: `/login?redirect=${encodeURIComponent(path)}`,
    you: '/you',
    portals: '/portals',
    checkout,
  });

  let streamed = $state.raw<Preview | null>(null);
  $effect(() => {
    let here = true;
    sellPreview.then(
      (preview) => {
        if (here) streamed = preview;
      },
      () => {}
    );
    return () => {
      here = false;
      streamed = null;
    };
  });

  const clip = $derived<PreviewMedia | null>(
    (doc.film === 'intro' ? streamed?.intro : doc.film === 'hero' ? streamed?.heroClip : null) ??
      null
  );
  // Only the course's own film may play in full (`SalesFilm`); an opening clip is its preview.
  const which = $derived(doc.film === 'intro' ? 'intro' : undefined);
  let source = $state.raw<FilmSource | null>(null);
  const film = $derived(
    clip && {
      label: filmPressLabel(filmPlays(clip, { still: false, requestFilm })),
      play() {
        source = filmSource(clip, which, requestFilm);
        // Drawn in the press itself, or the browser takes the sound away.
        flushSync();
      },
    }
  );
  /** The photograph chosen for them, else a frame of a film of theirs. */
  const guideFrom = $derived(streamed?.guidePictureUrl ?? streamed?.guidePortraitUrl);
  const guideImage = $derived(guideFrom ? getThumbnailUrl(guideFrom, 'lg') : null);

  let root: HTMLElement | undefined = $state();
  const radios = () => [
    ...(root?.querySelectorAll<HTMLInputElement>(`input[type=radio][name=${OFFER_PARAM}]`) ?? []),
  ];
  /** The way in that is picked, for a page that is come back to. Null where there is nothing to choose. */
  export function chosen(): string | null {
    return radios().find((one) => one.checked)?.value ?? null;
  }
  /** Picks it as a press would. One that is no longer offered is let be. */
  export function choose(way: string): void {
    radios()
      .find((one) => one.value === way)
      ?.click();
  }
</script>

<svelte:head>
  {#each drawn.sheets as sheet (sheet)}
    <link rel="stylesheet" href={sheet} />
  {/each}
</svelte:head>

<div bind:this={root} class="dp" style:--dp-dark={MARROW.ink} style:--dp-light={MARROW.paper}>
  {#if builder}
    <a class="dp-draft" href={builder} data-sveltekit-reload>A draft. Open it in the builder</a>
  {/if}
  <Page
    {doc}
    brand={MARROW}
    {signedIn}
    {links}
    {guideImage}
    {film}
    world={isPortalWorldId(world) ? world : null}
  />
</div>

{#if clip && source}
  <IntroVideoModal
    open={true}
    src={source}
    renew={filmRenewal(clip, which, requestFilm)}
    poster={clip.posterUrl}
    title={doc.title}
    onclose={() => (source = null)}
  />
{/if}
