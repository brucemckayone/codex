<!--
  @component The little menu of a card or a line: what can be done with this
  one (`./choices`). One at a time, over the page and never cut by its row;
  Escape and a press elsewhere close it and hand the focus back.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import * as m from '$paraglide/messages';
  import { type Choice, type ChoicesOf, choicesOf, savedIsFresh } from './choices';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    /** What its choices are made from, asked as it opens. */
    of: () => ChoicesOf;
    class?: string;
  }

  const { title, of, class: name = 'cd__more' }: Props = $props();
  const uid = $props.id();

  let open = $state(false);
  let choices = $state.raw<Choice[]>([]);
  let spot = $state({ left: 0, top: 0 });
  let dots = $state<HTMLButtonElement>();
  let sheet = $state<HTMLDivElement>();

  async function show() {
    choices = choicesOf(of());
    open = true;
    void savedIsFresh().then((read) => {
      if (read && open) choices = choicesOf(of());
    });
    await tick();
    if (!dots || !sheet) return;
    sheet.showPopover?.();
    // Under the dots, inside the window; above them where there is no room.
    const at = dots.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = sheet;
    const below = at.bottom + 4;
    spot = {
      left: Math.max(12, Math.min(innerWidth - w - 12, at.right - w)),
      top: below + h + 90 > innerHeight ? Math.max(8, at.top - h - 4) : below,
    };
    sheet.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
  }

  function hide(back = false) {
    if (!open) return;
    open = false;
    if (back) dots?.focus({ preventScroll: true });
  }

  function press(choice: Choice) {
    hide(!choice.href);
    choice.act?.();
  }

  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      event.preventDefault();
      return hide(true);
    }
    if (event.key === 'Tab') return hide(true);
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const all = [...(sheet?.querySelectorAll<HTMLElement>('a, button') ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    all.at((i + (event.key === 'ArrowDown' ? 1 : -1)) % all.length)?.focus();
  }

  // A press elsewhere, or the page moving under it, puts it away.
  $effect(() => {
    if (!open) return;
    const elsewhere = (event: Event) => {
      const to = event.target;
      if (to instanceof Node && (sheet?.contains(to) || dots?.contains(to))) return;
      hide();
    };
    addEventListener('pointerdown', elsewhere, true);
    addEventListener('scroll', elsewhere, true);
    return () => {
      removeEventListener('pointerdown', elsewhere, true);
      removeEventListener('scroll', elsewhere, true);
    };
  });
</script>

<button
  class={name}
  type="button"
  bind:this={dots}
  aria-haspopup="menu"
  aria-expanded={open}
  aria-controls={open ? `${uid}-menu` : undefined}
  aria-label={m.for_you_card_more({ title })}
  onclick={() => (open ? hide(true) : void show())}
>
  <Icon name="more" />
</button>
{#if open}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div
    class="cmenu"
    id="{uid}-menu"
    role="menu"
    popover="manual"
    aria-label={title}
    bind:this={sheet}
    style:left="{spot.left}px"
    style:top="{spot.top}px"
    onkeydown={keys}
  >
    {#each choices as choice (choice.icon)}
      <svelte:element
        this={choice.href ? 'a' : 'button'}
        role="menuitem"
        type={choice.href ? undefined : 'button'}
        href={choice.href}
        onclick={() => press(choice)}
      >
        <Icon name={choice.icon} />{choice.words}
      </svelte:element>
    {/each}
  </div>
{/if}
