<!--
  @component InsideHeld

  A portal's inside, held at the press (Codex-4mxee.10.18 step 3; motion-gaps
  "Pre-states"; prototype H round P8, where the inside is there at once on its
  world): while the router reads the inside, its frame is drawn from what the
  press holds (`InsideHeld` in `piece-hold.svelte.ts`).

  It is the inside's own first frame, in the inside's own classes and its
  frame's stylesheet (`inside-frame.css`, which the inside imports first, so
  this page's read carries only those rules; step 7), so each thing it draws
  lies where the inside draws it (`inside-held.test.ts` holds every element
  to its place in the real one, and every rule for it to the frame):
  - the ground and its glow, as before the world's first frame (the inside
    draws its world once what it says about the portal is read): in the
    pressed card's world's colours where the card shows one (step 5, idea 4;
    the same palette the inside's own ground is painted from), else dark;
  - on a phone, the top bar whole: Back, how far, the name;
  - on a desktop, the side's Back and the portal's words: Your portal, the
    name and how far (its first line; how long is left is not held);
  - the home's head, only where the inside surely opens there.
  Nothing else: the path, the practices and the rest come with the page,
  drawn under this frame, which then lets go.
-->
<script lang="ts">
  import type { InsideHeld } from '$lib/piece/piece-hold.svelte';
  import { progressParts } from '$lib/portals/inside/model';
  import InsideIcon from './InsideIcon.svelte';
  import './inside-frame.css';

  const { held }: { held: InsideHeld } = $props();

  const finished = $derived(held.total > 0 && held.done >= held.total);
  const far = $derived(
    progressParts({ finished, done: held.done, total: held.total, minLeft: null })[0]
  );
</script>

<section class="ins" data-theme="dark" data-view={held.home ? 'home' : undefined} inert aria-hidden="true">
  <div
    class="ins-in"
    data-org-brand
    style:--pp-bg={held.ground?.bg}
    style:--pp-g1={held.ground?.g1}
    style:--pp-g2={held.ground?.g2}
  >
    <div class="ins-glow"></div>

    <header class="ins-top">
      <a class="ins-icon" href="/"><InsideIcon name="back" /></a>
      <button class="ins-where" type="button">
        <span class="ins-where__n">{finished ? 'All walked' : `${held.done} of ${held.total}`}</span>
        <span class="ins-where__name">{held.title}</span>
        <InsideIcon name="down" />
      </button>
    </header>

    <div class="ins-body">
      <nav class="ins-side">
        <div class="ins-side__in">
          <div class="ins-side__head">
            <a class="ins-back" href="/"><InsideIcon name="back" /><span>Back</span></a>
            <button class="ins-icon ins-side__shut" type="button"><InsideIcon name="close" /></button>
          </div>
          <a class="ins-home" href={held.href} aria-current={held.home ? 'page' : undefined}>
            <span class="ins-over">Your portal</span>
            <b class="ins-home__title">{held.title}</b>
            <span class="ins-home__prog">{far}</span>
            {#if finished}<i class="ins-bar"><b style:inline-size="100%"></b></i>{/if}
          </a>
        </div>
      </nav>
      <main class="ins-main">
        {#if held.home}
          <article class="ins-page ins-homepage">
            <header class="ins-head">
              <p class="ins-over">Your portal</p>
              <h1 class="ins-title">{held.title}</h1>
            </header>
          </article>
        {/if}
      </main>
    </div>
  </div>
</section>
