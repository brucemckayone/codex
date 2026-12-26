<!--
  @component NewPortal

  A new portal: its name, and nothing else. It is written where it will stand,
  on the page itself. The stages come next, one at a time, on the path.

  On a phone the keyboard lies over the page. So this screen becomes the part
  that can still be seen, and the name stays in it.

  Nothing is kept until it is made, so a name that could not be made stays where
  it was written, and pressing again tries again. When the page itself does not
  open, the name is asked for in a plain box: nobody needs the picture of a
  portal to begin one.

  @prop org     The space
  @prop make    Make it; says why when it can't
  @prop onmade  It is made: go to its path
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowLeftIcon } from '$lib/components/ui/Icon';
  import Button from '$lib/components/ui/Button/Button.svelte';
  import { blankPortal, pageOf } from '$lib/portal-maker/blank';
  import { LIMIT } from '$lib/portal-maker/limits';
  import type { ShownPortal } from '$lib/portal-maker/page-talk';
  import { salesInputOf } from '$lib/portal-maker/visitor';
  import * as m from '$paraglide/messages';
  import PageBeside from './PageBeside.svelte';

  interface Props {
    org: { id: string; name: string } & NonNullable<Parameters<typeof pageOf>[1]>;
    make: (title: string) => Promise<{ ok: true; id: string } | { ok: false; message?: string }>;
    onmade: (made: { id: string; title: string }) => void;
  }
  const { org, make, onmade }: Props = $props();

  let title = $state('');
  let making = $state(false);
  let trouble = $state<string | null>(null);
  let beside: ReturnType<typeof PageBeside> | undefined = $state();
  let plain: HTMLInputElement | undefined = $state();

  const shown = $derived.by<ShownPortal>(() => {
    const doc = blankPortal(title);
    const page = pageOf(doc, org);
    const around = {
      id: 'new',
      orgId: org.id,
      orgName: org.name,
      pictures: {},
      pieces: {},
      memberships: [],
    };
    return {
      input: salesInputOf(doc, around, { page }),
      page,
      world: '',
      guidePicture: null,
      asks: m.portal_maker_new_ask(),
    };
  });

  function typed(next: string): void {
    title = next;
    if (next.trim()) trouble = null;
  }

  async function begin(): Promise<void> {
    const name = title.replace(/\s+/g, ' ').trim();
    if (!name) {
      trouble = m.portal_maker_new_no_name();
      if (plain) plain.focus();
      else beside?.write();
      return;
    }
    if (making) return;
    making = true;
    trouble = null;
    const made = await make(name).catch(() => ({ ok: false as const, message: undefined }));
    if (made.ok === false) {
      making = false;
      trouble = made.message ?? m.portal_maker_new_failed();
      return;
    }
    onmade({ id: made.id, title: name });
  }

  /** The part of the screen a keyboard leaves. Only a phone's covers any. */
  let left = $state<{ top: number; height: number } | null>(null);
  onMount(() => {
    beside?.write();
    const view = window.visualViewport;
    if (!view) return;
    const measure = () => {
      left = matchMedia('(max-width: 47.9375rem)').matches
        ? { top: view.offsetTop, height: view.height }
        : null;
    };
    measure();
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    return () => {
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
    };
  });
</script>

<div
  class="new"
  data-studio-fullbleed
  style:top={left ? `${left.top}px` : undefined}
  style:height={left ? `${left.height}px` : undefined}
>
  <header class="new__bar">
    <a class="new__back" href="/studio/portals" aria-label={m.portal_maker_bar_all()}>
      <ArrowLeftIcon size={20} />
    </a>
    <h1>{m.portal_maker_new_title()}</h1>
    <Button loading={making} data-wait={title.trim() ? undefined : ''} onclick={begin}>{m.portal_maker_new_make()}</Button>
  </header>
  <p class="new__trouble" role="alert">{trouble ?? ''}</p>
  <PageBeside
    bind:this={beside}
    portal={shown}
    start="desktop"
    whole
    kept={false}
    ontyped={typed}
    ondone={begin}
  >
    {#snippet instead()}
      <label class="new__plain">
        {m.portal_maker_new_ask()}
        <input
          bind:this={plain}
          value={title}
          maxlength={LIMIT.title}
          enterkeyhint="go"
          oninput={(event) => typed(event.currentTarget.value)}
          onkeydown={(event) => {
            if (event.key === 'Enter' && !event.isComposing) void begin();
          }}
        />
      </label>
    {/snippet}
  </PageBeside>
</div>

<style>
  .new {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto minmax(0, 1fr);
    height: 100dvh;
    background-color: var(--color-background);
  }

  .new__bar {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
  }

  .new__bar h1 {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
    color: var(--color-text);
  }

  .new__back {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--space-11);
    height: var(--space-11);
    border-radius: var(--radius-full);
    color: var(--color-text);
  }

  .new__back:hover {
    background-color: var(--color-surface-secondary);
  }

  .new__bar :global(.button) {
    flex: none;
    min-height: var(--space-11);
  }

  /* It can be pressed, and then it says what is missing. */
  .new__bar :global(.button[data-wait]) {
    opacity: var(--opacity-60);
  }

  .new__trouble {
    margin: 0;
    padding-inline: var(--space-4);
    background-color: var(--color-surface-secondary);
    color: var(--color-text);
  }

  .new__trouble:not(:empty) {
    padding-block: var(--space-3);
  }

  .new__plain {
    display: grid;
    gap: var(--space-2);
    width: min(100%, 28rem);
    color: var(--color-text);
    text-align: start;
  }

  .new__plain input {
    min-height: var(--space-12);
    padding-inline: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background-color: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-lg);
  }

  .new :is(a, input):focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  @media (--below-md) {
    /* Over the studio's own bar: a keyboard leaves no room for both. */
    .new {
      position: fixed;
      inset: 0 0 auto;
      z-index: var(--z-fixed);
    }
  }
</style>
