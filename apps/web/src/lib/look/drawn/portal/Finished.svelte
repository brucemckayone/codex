<!--
  @component A stage is finished, or the whole portal: everything else goes
  away and the rings have the room. The line goes on through what was just
  done and the ring closes; for the whole portal light goes out from the
  heart, the rings open, and it is day in there. Then one way on.

  The app's shared Dialog holds it, as wide as the screen. Nothing has to be
  waited for: its button has the focus from the start, and Escape stays where
  they were. With less motion asked for, all of it is
  there at once.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import * as Dialog from '$lib/components/ui/Dialog';
  import { reducedMotion } from '$lib/motion/view-transition';
  import * as m from '$paraglide/messages';
  import { numberWord } from '../say';
  import LiveRings from './LiveRings.svelte';
  import type { PathRing } from './words';

  interface Props {
    /** The portal's name. */
    title: string;
    /** The rings as they were, and as they are. */
    was: readonly PathRing[];
    now: readonly PathRing[];
    /** The practice they did, counted from 1, and how far in it they were. */
    done: number;
    at: number;
    /** The stage that closed; null for the whole portal. */
    stage: string | null;
    /** The stage to go on to, and what it says of itself. */
    next: { name: string; gloss: string | null; n: number } | null;
    /** `on`: to the next stage. `up`: out of the finished portal. */
    /** `up` is settled once the next page is there, or is known not to come. */
    onanswer: (what: 'on' | 'up' | 'stay', event?: MouseEvent) => void | Promise<void>;
  }

  const { title, was, now, done, at, stage, next, onanswer }: Props = $props();

  const total = $derived(now.reduce((sum, one) => sum + one.total, 0));
  /** Shut by Escape or by staying: the focus then goes back to where it was. */
  let open = $state(true);
  let box = $state<HTMLElement>();
  let rings = $state<LiveRings>();
  let sun = $state<HTMLElement>();
  let shown = $state(false);
  let told = $state(false);
  let day = $state(false);
  let leaving = $state(false);

  const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, reducedMotion() ? 0 : ms));

  onMount(() => {
    void (async () => {
      await wait(550);
      shown = true;
      const walked = rings?.settled() ?? Promise.resolve();
      if (stage !== null) {
        await Promise.race([walked, wait(2600)]);
      } else {
        await walked;
        const opened = rings?.open();
        await wait(1500);
        told = true;
        await opened;
        day = true;
      }
      told = true;
    })();
  });

  const stay = () => (open = false);

  /** Out of a finished portal: the day in its heart grows until it is all there is. */
  async function up(event: MouseEvent) {
    if (leaving) return;
    leaving = true;
    const heart = box?.querySelector('.mo__r')?.getBoundingClientRect();
    if (heart && sun && !reducedMotion()) {
      const x = heart.left + heart.width / 2;
      const y = heart.top + heart.height / 2;
      const far = (Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) / 160) * 1.04;
      sun.style.left = `${x}px`;
      sun.style.top = `${y}px`;
      await sun
        .animate(
          [
            { transform: `scale(${(heart.width * 0.27) / 160})`, opacity: 0 },
            { transform: `scale(${(heart.width * 0.32) / 160})`, opacity: 1, offset: 0.22 },
            { transform: `scale(${far})`, opacity: 1 },
          ],
          { duration: 950, fill: 'both', easing: 'cubic-bezier(.5,.02,.3,1)' }
        )
        .finished.catch(() => {});
    }
    await onanswer('up', event);
    // Still here: there was no line. The day draws back, and it can be pressed again.
    for (const move of sun?.getAnimations?.() ?? []) move.cancel();
    leaving = false;
  }
</script>

<Dialog.Root bind:open onOpenChange={(next) => !next && onanswer('stay')}>
  <Dialog.Content variant="drawer" maxWidth="100vw" motion="fade" flush edge={false} closeButton={false} surface="base" overlay="dim">
    <Dialog.Header><Dialog.Title class="sr-only">{m.drawn_inside_is_finished({ title: stage ?? title })}</Dialog.Title></Dialog.Header>
    <Dialog.Body>
      <div class="mo dr-over in-dark" class:is-told={told} class:is-day={day} bind:this={box}>
        <div class="mo__r">
          <LiveRings bind:this={rings} stages={shown ? now : was} next={shown ? (next ? next.n + 1 : null) : done} at={shown ? 0 : at} width={560} />
          {#if stage === null}
            <div class="mo__day pr-day"><h2>{title}.<br />{m.drawn_inside_round()}</h2></div>
          {/if}
        </div>
        <div class="mo__w">
          {#if stage !== null && next}
            <h2>{m.drawn_inside_stage_round({ stage })}</h2>
            <p>{m.drawn_inside_next_is({ stage: next.name })}{#if next.gloss}{' '}{next.gloss}{/if}</p>
            <div class="mo__b">
              <button class="dr-btn" type="button" onclick={(event) => onanswer('on', event)}>{m.drawn_inside_go_on({ stage: next.name })}</button>
              <button class="mo__q" type="button" onclick={stay}>{m.drawn_inside_stay()}</button>
            </div>
          {:else}
            <p>{total === 1 ? m.drawn_inside_whole_say_one() : m.drawn_inside_whole_say({ count: numberWord(total) })}</p>
            <div class="mo__b">
              <button class="dr-btn" type="button" onclick={up}>{m.drawn_inside_up()}</button>
              <button class="mo__q" type="button" onclick={stay}>{m.drawn_inside_stay()}</button>
            </div>
          {/if}
        </div>
        <i class="mo__sun" hidden={!leaving} bind:this={sun}></i>
      </div>
    </Dialog.Body>
  </Dialog.Content>
</Dialog.Root>
