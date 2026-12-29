<!--
  @component A portal's rings, alive: when one more practice is done the line
  goes on through it, slowly, and if that was the last of its stage the two
  ends meet and the ring warms. What is taken back is only drawn again.

  It follows what it is given: hand it the path as it is now and it walks
  there from what it last showed. `open()` is the portal finished: light goes
  out from the heart and the rings make room for words. With less motion
  asked for, each of these is simply so.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { reducedMotion } from '$lib/motion/view-transition';
  import { ringStep, ringsOpening } from '../draw/rings';
  import Rings from '../parts/Rings.svelte';
  import { doneIn, type PathRing } from './words';

  interface Props {
    stages: readonly PathRing[];
    /** The practice to do now, counted from 1, and how far they are in it. */
    next?: number | null;
    at?: number;
    /** Finished, and it has been told: the rings stand open. */
    whole?: boolean;
    /** How wide it is until its box has been measured (the server's drawing). */
    width?: number;
    names?: boolean;
    href?: (n: number) => string;
    label?: string;
    picked?: number | null;
    near?: number | null;
    /** Take what comes without walking to it: it is being told somewhere else. */
    calm?: boolean;
  }

  const {
    stages,
    next = null,
    at = 0,
    whole = false,
    width = 560,
    names = true,
    href,
    label,
    picked = null,
    near = null,
    calm = false,
  }: Props = $props();

  let box = $state<HTMLElement>();
  let wide = $state(0);
  // A few pixels more or less (a scroll bar) are not a new drawing.
  const size = $derived(Math.round((wide || width) / 6) * 6);

  let drawn = $state.raw(untrack(() => ({ stages, next, at, whole })));
  /** A walk moves the drawing's own lines, so what stands after it is drawn afresh. */
  let turn = $state(0);
  let asked = untrack(() => drawn);
  let busy: Promise<void> = Promise.resolve();
  let gone = false;

  const soft = (t: number) => t * t * (3 - 2 * t);
  const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
  const svg = () => box?.querySelector<SVGSVGElement>('svg.pr-drawing') ?? null;

  /** Call `step` from 0 to 1 over this long. */
  const over = (ms: number, step: (q: number) => void) =>
    new Promise<void>((done) => {
      let from: number | null = null;
      const go = (now: number) => {
        if (gone) return done();
        from ??= now;
        const q = Math.min(1, (now - from) / ms);
        step(q);
        if (q < 1) requestAnimationFrame(go);
        else done();
      };
      requestAnimationFrame(go);
    });

  $effect(() => {
    const to = { stages, next, at, whole };
    untrack(() => {
      const more = !calm && doneIn(to.stages) > doneIn(asked.stages);
      asked = to;
      busy = busy.then(async () => {
        if (more && !gone && !reducedMotion()) {
          await walk(to.stages);
          turn += 1;
        }
        if (!gone) drawn = to;
      });
    });
  });

  async function walk(to: readonly PathRing[]) {
    let now = drawn.stages;
    let n = 0;
    for (const [i, stage] of to.entries()) {
      for (const [j, practice] of stage.practices.entries()) {
        n += 1;
        if (!practice.done || now[i]?.practices[j]?.done) continue;
        await ink(now, i, j, n, n === drawn.next ? drawn.at : 0);
        if (gone) return;
        now = now.map((one, k) =>
          k === i
            ? { ...one, done: one.done + 1, practices: one.practices.map((p, q) => (q === j ? { done: true } : p)) }
            : one
        );
      }
    }
  }

  /** The line goes on through practice `j` of ring `i`, the `n`th of the path, from where they were in it. */
  async function ink(now: readonly PathRing[], i: number, j: number, n: number, from: number) {
    const drawing = svg();
    const ring = drawing?.querySelector(`.pr-ring[data-ring="${i}"]`);
    const line = ring?.querySelector<SVGPathElement>('.pr-ink');
    if (!drawing || !ring || !line) return;
    const step = ringStep(now, i, j, size);
    const hot = drawing.querySelector('.pr-hot');
    const dot = drawing.querySelector<SVGElement>(`.pr-bead[data-n="${n}"]`);
    if (hot) {
      hot.classList.remove('cool');
      line.style.fill = `url(#${hot.id})`;
    }
    const ms = Math.min(step.last ? 2800 : 2200, Math.max(700, step.length(from) * 3.2));
    await over(ms, (q) => {
      const at = from + (1 - from) * soft(q);
      const pen = step.ink(at);
      line.setAttribute('d', pen.d);
      hot?.setAttribute('cx', String(pen.x));
      hot?.setAttribute('cy', String(pen.y));
      if (at >= 0.5 && dot && dot.dataset.s !== 'done') {
        dot.dataset.s = 'done';
        dot.querySelector('.halo')?.remove();
      }
    });
    if (gone) return;
    if (!step.last) {
      hot?.classList.add('cool');
      await wait(1100);
      return;
    }
    ring.querySelector('.pale')?.setAttribute('d', '');
    await over(620, (q) => line.setAttribute('d', step.meet(soft(q))));
    const name = drawing.querySelector(`text[data-ring="${i}"]`);
    ring.setAttribute('data-shut', '');
    ring.classList.add('shut');
    name?.classList.add('shut');
    line.style.fill = '';
    await wait(1300);
  }

  /** Once it stands still again. */
  export const settled = () => tick().then(() => busy);

  /** The portal is finished: the rings open. Settles when there is room for the words. */
  export async function open() {
    await settled();
    const drawing = svg();
    if (drawing && !gone && !reducedMotion()) {
      const count = drawn.stages.length;
      const to = ringsOpening(count, size);
      drawing.classList.add('lit');
      await wait(900 + count * 160);
      for (const [i, ring] of drawing.querySelectorAll<SVGElement>('.pr-ring').entries()) {
        ring.style.setProperty('--k', (to.rings[i] ?? 1).toFixed(4));
      }
      drawing.style.setProperty('--open', to.light.toFixed(3));
      drawing.style.setProperty('--away', to.mark.toFixed(3));
      drawing.classList.add('opening');
      await wait(2600);
      turn += 1;
    }
    if (gone) return;
    drawn = { ...drawn, whole: true };
    await tick();
    if (!reducedMotion()) svg()?.classList.add('settled');
  }

  onMount(() => () => {
    gone = true;
  });
</script>

<div class="pr-box" bind:this={box} bind:clientWidth={wide}>
  {#key turn}
    <Rings
      stages={drawn.stages}
      width={size}
      next={drawn.next}
      at={drawn.at}
      whole={drawn.whole}
      {names}
      {href}
      {label}
      {picked}
      {near}
    />
  {/key}
</div>
