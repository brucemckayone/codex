<!--
  @component FrontPosterBake

  Bakes the world's poster for the saved brand (Codex-4mxee.12.3; D2 figure
  6): a hidden frame of the selling page in bake mode, sized to each of H's
  two viewports in turn, draws the world at its starting moment, and the
  files go up under the colours it drew in (`uploadFrontPoster`). Mounted by
  the studio only while the saved poster is not for the saved colours; the
  frame says when it already is, and then nothing is drawn.

  The frame is never seen or reached: transparent, behind the studio, out of
  the tab order and the accessibility tree. It stays in the viewport so the
  browser keeps drawing it.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import {
    BAKE_VIEWPORTS,
    type BakeFrame,
    dataUrlOf,
    POSTER_BAKE_SRC,
    runPosterBake,
  } from '$lib/front/front-poster-bake';
  import { logger } from '$lib/observability';
  import { uploadFrontPoster } from '$lib/remote/branding.remote';

  interface Props {
    orgId: string;
    /** The bake has ended: uploaded, already current, or given up. */
    ondone: (outcome: 'uploaded' | 'current' | 'failed') => void;
  }

  const { orgId, ondone }: Props = $props();

  let iframe: HTMLIFrameElement | undefined = $state();
  let size = $state(BAKE_VIEWPORTS.wide);

  onMount(() => {
    const el = iframe;
    if (!el) return;
    let cancelled = false;
    const frame: BakeFrame = {
      post: (message) => el.contentWindow?.postMessage(message, location.origin),
      resize: (next) => {
        size = next;
      },
      isFrom: (event) =>
        event.source === el.contentWindow && event.origin === location.origin,
    };
    const run = async (): Promise<'uploaded' | 'current' | 'failed'> => {
      const outcome = await runPosterBake(frame);
      if (outcome.kind !== 'baked') return outcome.kind;
      const [wide, tall, share] = await Promise.all([
        dataUrlOf(outcome.files.wide),
        dataUrlOf(outcome.files.tall),
        dataUrlOf(outcome.files.share),
      ]);
      await uploadFrontPoster({ orgId, colours: outcome.colours, wide, tall, share });
      return 'uploaded';
    };
    run()
      .catch((error: unknown) => {
        logger.warn('studio/brand: the poster bake failed', {
          organizationId: orgId,
          error: error instanceof Error ? error.message : String(error),
        });
        return 'failed' as const;
      })
      .then((outcome) => {
        if (!cancelled) ondone(outcome);
      });
    return () => {
      cancelled = true;
    };
  });
</script>

<iframe
  bind:this={iframe}
  class="poster-bake"
  src={POSTER_BAKE_SRC}
  title="Poster bake"
  aria-hidden="true"
  tabindex="-1"
  style:inline-size="{size.width}px"
  style:block-size="{size.height}px"
></iframe>

<style>
  .poster-bake {
    position: fixed;
    inset-block-start: 0;
    inset-inline-start: 0;
    border: 0;
    opacity: 0;
    pointer-events: none;
    z-index: var(--z-hide);
  }
</style>
