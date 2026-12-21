<!--
  @component Awaits

  A part of a page that waits on a read (Codex-4mxee.10.18 step 6; owner
  2026-12-19: "feels like ther should be a shared component that handles all
  of this"). The one way an org page draws a part it has not read yet
  (`check-skeleton-rule.mjs` holds every page to it):

  - in already (a value, as the browser's copy gives it): drawn at once, no shape;
  - waiting (a promise, or `PENDING`): its shapes stand (`Skeleton`, each the
    size of the block it stands for, in once the wait outlasts its threshold,
    then the Breath);
  - in: the part becomes itself where they stood (Condense, `arrive.ts`), and
    the rest of it comes in from nothing, so a part never just appears. One
    in before its shapes were seen, in the frame it was asked for, is simply
    there. One that waited as itself (a plain control, no shape) changes in
    place.

  It draws no box (`display: contents`): the page lays the part out as if it
  were not there. Inside words, `as="span"`. A promise that changes for one
  already in keeps the part drawn, as `{#await}` does.

  @prop value - the read: a value is in; a promise or `PENDING` waits
  @prop {'div' | 'span'} [as='div'] - its element: a span inside words
  @prop {Snippet} [waiting] - what stands meanwhile: `Skeleton` shapes, or the part's own plain form
  @prop {Snippet<[value]>} children - the part, given what was read
  @prop {Snippet<[unknown]>} [failed] - drawn if the read fails; else its shapes go

  @example
  <Awaits value={data.topics}>
    {#snippet waiting()}<ForYouPartSkeleton shape="tile" cards={4} />{/snippet}
    {#snippet children(topics)}<ForYouTopics read={topics} />{/snippet}
  </Awaits>
-->
<script lang="ts" module>
  import { browser } from '$app/environment';

  /** Waiting on a read the page makes itself (a flag, not a promise). */
  export const PENDING: unique symbol = Symbol('pending');

  type Helper = typeof import('./arrive');
  // The arrival is read after the page: a part already in never needs it.
  const helper: Promise<Helper> | null = browser ? import('./arrive') : null;
  let arrival: Helper | null = null;
  void helper?.then(
    (h) => {
      arrival = h;
    },
    () => {}
  );

  /** The page's frame clock: one value through a frame. */
  const frame = () => {
    const time = document.timeline?.currentTime;
    return typeof time === 'number' ? time : null;
  };
</script>

<script lang="ts" generics="T">
  import { type Snippet, untrack } from 'svelte';

  interface Props {
    value: T | PromiseLike<T> | typeof PENDING;
    as?: 'div' | 'span';
    waiting?: Snippet;
    children: Snippet<[Awaited<T>]>;
    failed?: Snippet<[unknown]>;
  }

  const { value, as = 'div', waiting, children, failed }: Props = $props();

  type Shown =
    | { at: 'waiting' }
    | { at: 'in'; value: Awaited<T> }
    | { at: 'failed'; error: unknown };
  const WAIT: Shown = { at: 'waiting' };

  const read = (v: Props['value']): v is PromiseLike<T> | typeof PENDING =>
    v === PENDING ||
    (typeof v === 'object' && v !== null && typeof (v as PromiseLike<T>).then === 'function');

  // svelte-ignore state_referenced_locally
  let shown = $state.raw<Shown>(read(value) ? WAIT : { at: 'in', value: value as Awaited<T> });
  let root = $state<HTMLElement>();
  /** The frame the wait began in, to tell a part in at once from one in late. */
  let since: number | null = null;
  /** The latest read: an older one that lands late is not drawn. */
  let ask = 0;

  const show = (next: Shown, mine: number) => {
    if (mine !== ask) return;
    if (shown.at !== 'waiting') {
      if (!(next.at === 'in' && shown.at === 'in' && next.value === shown.value)) shown = next;
      return;
    }
    const late = frame() !== since;
    const land = (h: Helper | null) => {
      if (mine !== ask) return;
      since = null;
      if (h && root) h.part(root, late, () => (shown = next));
      else shown = next;
    };
    if (arrival || !helper) land(arrival);
    else void helper.then(land, () => land(null));
  };

  const wait = (mine: number) => {
    if (mine !== ask || shown.at === 'waiting') return;
    shown = WAIT;
    since = frame();
  };

  $effect.pre(() => {
    const v = value;
    const mine = ++ask;
    untrack(() => {
      if (!read(v)) return show({ at: 'in', value: v as Awaited<T> }, mine);
      if (shown.at === 'waiting') since ??= frame();
      if (v === PENDING) return wait(mine);
      let done = false;
      v.then(
        (got) => {
          done = true;
          show({ at: 'in', value: got as Awaited<T> }, mine);
        },
        (error: unknown) => {
          done = true;
          show({ at: 'failed', error }, mine);
        }
      );
      // As `{#await}`: a read in within a microtask never shows its shapes.
      queueMicrotask(() => {
        if (!done) wait(mine);
      });
    });
  });
</script>

{#snippet body()}
  {#if shown.at === 'in'}
    {@render children(shown.value)}
  {:else if shown.at === 'failed'}
    {@render failed?.(shown.error)}
  {:else}
    {@render waiting?.()}
  {/if}
{/snippet}

<!--
  A plain span or div, never <svelte:element>. Svelte (5.55, `element()`)
  re-inserts a hydrated svelte:element where it already stands
  (`anchor.before(element)`), and Chromium, rebuilding the moved
  `display: contents` box, judges a part's leading space to be the start of
  a block and draws it no box: the library's "Your portals 1" drew as
  "Your portals1" whenever its count was in at SSR (e2e/org/awaits-space.spec.ts).
  These hydrate in place.
-->
{#if as === 'span'}
  <span bind:this={root} class="awaits" aria-busy={shown.at === 'waiting'}>{@render body()}</span>
{:else}
  <div bind:this={root} class="awaits" aria-busy={shown.at === 'waiting'}>{@render body()}</div>
{/if}

<style>
  .awaits {
    display: contents;
  }
</style>
