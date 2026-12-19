<!--
  @component SalesHeld

  A portal's sales page, held at the press (Codex-4mxee.10.18 step 3): while
  the router reads the page, the window is already its dark ground, with
  Back. Nothing the press cannot be sure of is drawn: the page's name sits
  at the foot of its first screen, placed by the words under it, which the
  press does not hold, so it comes with the page.

  It is the page's own first frame, in its own classes and its frame's
  stylesheet (`portal-page-frame.css`, which the page imports first, so this
  page's read carries only those rules; step 7), and `sales-held.test.ts`
  holds each element to its place in the real one and every rule for it to
  the frame: the ground before the world's first frame, its glow at the
  first chapter's depth (`arcAt`, read apart from the chapters' words,
  always the film's), and Back in the bar.
-->
<script lang="ts">
  import { arcAt } from '$lib/portals/sales/arc';
  import './portal-page-frame.css';

  // The first chapter's place in the story, as the page draws its glow there.
  const arc = arcAt([], 0);
</script>

{#snippet back()}
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14.5 6-6 6 6 6" /></svg>
{/snippet}

<section
  class="spp"
  data-theme="dark"
  data-ground="film"
  data-mode="sell"
  data-chap="story"
  data-form="glance"
  data-shade="cover"
  data-lock="always"
  inert
  aria-hidden="true"
>
  <div class="pp-in" data-org-brand>
    <div class="pp-glow" style:--pp-depth={arc.depth.toFixed(3)} style:--pp-dawn={arc.dawn.toFixed(3)}></div>

    <header class="pp-top">
      <div class="pp-top__row">
        <a class="pp-icon" href="/">
          {@render back()}
        </a>
      </div>
    </header>
  </div>
</section>
