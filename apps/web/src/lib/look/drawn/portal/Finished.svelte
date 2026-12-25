<!--
  @component A stage is finished, or the whole portal: everything else goes
  away and the rings have the room. The line goes on through what was just
  done and the ring closes; for the whole portal light goes out from the
  heart, the rings open, and it is day in there. Then one way on.

  Nothing has to be waited for: its button has the focus from the start, and
  Escape stays where they were. With less motion asked for, all of it is
  there at once.
-->
<script lang="ts">
  import { onMount } from 'svelte';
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
    onanswer: (what: 'on' | 'up' | 'stay', event?: MouseEvent) => void;
  }

  const { title, was, now, done, at, stage, next, onanswer }: Props = $props();

  const total = $derived(now.reduce((sum, one) => sum + one.total, 0));
  let box = $state<HTMLDialogElement>();
  let rings = $state<LiveRings>();
  let sun = $state<HTMLElement>();
  let shown = $state(false);
  let told = $state(false);
  let day = $state(false);
  let leaving = $state(false);

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, still() ? 0 : ms));

  onMount(() => {
    const from = document.activeElement;
    box?.showModal();
    box?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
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
    return () => {
      box?.close();
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
    };
  });

  function stay(event: Event) {
    event.preventDefault();
    onanswer('stay');
  }

  /** Out of a finished portal: the day in its heart grows until it is all there is. */
  async function up(event: MouseEvent) {
    if (leaving) return;
    leaving = true;
    const heart = box?.querySelector('.mo__r')?.getBoundingClientRect();
    if (heart && sun && !still()) {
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
    onanswer('up', event);
  }
</script>

<dialog
  class="mo in-dark"
  class:is-told={told}
  class:is-day={day}
  aria-label={m.drawn_inside_is_finished({ title: stage ?? title })}
  bind:this={box}
  oncancel={stay}
>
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
</dialog>
