<!--
  @component ThePublish

  The last step: what will change for visitors and for people inside, what
  stands in the way, and the press that makes it so. Then what is done to a
  portal as a whole: taken off sale, put back on, deleted.

  WHAT IT MEANS IS READ BEFORE THE PRESS, where the press is. Nothing here asks
  "are you sure?" with words that weren't there already, but for deleting, which
  can't be taken back and has a second press.

  @prop maker     The portal being worked on
  @prop whole     What can be done to it here
  @prop link      Its address, as visitors have it
  @prop onfix     Go to where something is put right
  @prop onwords   Show the words of its old page
  @prop oncopy    Copy the portal's link
  @prop ongone    It was deleted
-->
<script lang="ts">
  import type { PortalDoc } from '@codex/shared-types';
  import { tick } from 'svelte';
  import { toast } from '$lib/components/ui/Toast/toast-store';
  import { type Check, hasAlready } from '$lib/portal-maker/checks';
  import type { Maker } from '$lib/portal-maker/maker.svelte';
  import type { PublishWork, Trouble } from '$lib/portal-maker/publish-work.svelte';
  import { troubleWords } from '$lib/portal-maker/trouble-words';
  import * as m from '$paraglide/messages';
  import ChangeList from './ChangeList.svelte';
  import CheckList from './CheckList.svelte';

  interface Props {
    maker: Maker;
    whole: PublishWork;
    link: string;
    onfix: (check: Check) => void;
    onwords: () => void;
    oncopy: () => void;
    ongone: () => void;
  }
  const { maker, whole, link, onfix, onwords, oncopy, ongone }: Props = $props();

  const count = $derived(maker.changes);
  const { inside, paying, missing, firstTime } = $derived(maker);
  /** A draft, live or off sale. */
  const stands = $derived(maker.state);
  const blocked = $derived(missing.length > 0);
  /** What was just published, until something is written again. */
  const done = $derived(count ? null : whole.published);
  const name = $derived(maker.desk.doc.title.trim() || m.portal_maker_out_no_name());

  const some = (n: number, one: () => string, many: (of: { count: number }) => string) =>
    n === 1 ? one() : many({ count: n });
  const dayOf = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

  const head = $derived.by((): [string, string] => {
    if (done?.first) return [m.portal_maker_out_open(), m.portal_maker_out_open_body()];
    if (done)
      return [
        m.portal_maker_out_live(),
        done.back ? m.portal_maker_out_live_back() : m.portal_maker_out_live_body(),
      ];
    if (stands === 'off')
      return [
        m.portal_maker_out_off(),
        inside
          ? some(inside, m.portal_maker_out_off_body_inside_one, m.portal_maker_out_off_body_inside)
          : m.portal_maker_out_off_body(),
      ];
    if (stands === 'live')
      return count
        ? [
            some(count, m.portal_maker_out_waiting_one, m.portal_maker_out_waiting),
            m.portal_maker_out_waiting_body(),
          ]
        : [m.portal_maker_out_all_live(), m.portal_maker_out_all_live_body()];
    return blocked
      ? [
          some(missing.length, m.portal_maker_out_first_one, m.portal_maker_out_first),
          m.portal_maker_out_first_body(),
        ]
      : [m.portal_maker_out_ready(), m.portal_maker_out_ready_body()];
  });

  const publishWord = $derived.by(() => {
    if (whole.busy === 'publish') return m.portal_maker_out_publishing();
    if (stands === 'off') return m.portal_maker_out_publish_back();
    if (stands === 'draft') return m.portal_maker_publish();
    return some(count, m.portal_maker_out_publish_it, m.portal_maker_out_publish_all);
  });
  const mayPublish = $derived(stands === 'draft' || count > 0);

  let heading: HTMLHeadingElement | undefined = $state();
  /** What was pressed is gone or says something else: the news is at the top. */
  async function toHead(): Promise<void> {
    await tick();
    heading?.focus();
  }

  /** What was put right is gone from its list, and the cursor with it. */
  async function keepPlace(): Promise<void> {
    await tick();
    if (document.activeElement === document.body) heading?.focus({ preventScroll: true });
  }

  /*
   * A press stays switched on while it works, and `whole` takes no second one:
   * one that is switched off lets go of the cursor, and a refusal would leave
   * somebody without a mouse at the top of the site.
   */
  async function publish(): Promise<void> {
    if (await whole.publish()) await toHead();
  }
  async function sell(on: boolean): Promise<void> {
    if (!(await whole.sell(on))) return;
    // Off sale is what the top says then. With changes waiting it says those.
    if (on) toast.success(m.portal_maker_out_back_done());
    await toHead();
  }
  async function throwAway(): Promise<void> {
    const mine: PortalDoc | null = await whole.discard();
    if (!mine) return;
    toast.add({
      title: m.portal_maker_out_thrown(),
      variant: 'neutral',
      action: {
        label: m.portal_maker_out_thrown_back(),
        onPress: () =>
          maker.desk.edit((doc) => {
            Object.assign(doc, structuredClone(mine));
          }),
      },
    });
    await toHead();
  }
  /** The press goes with the trouble it stands under. */
  async function tryAgain(act: () => Promise<unknown>): Promise<void> {
    heading?.focus({ preventScroll: true });
    await act();
  }
  let sure = $state(false);
  let first: HTMLButtonElement | undefined = $state();
  async function ask(on: boolean): Promise<void> {
    sure = on;
    await tick();
    first?.focus();
  }
  async function remove(): Promise<void> {
    if (await whole.remove()) ongone();
  }

  async function open(piece: string): Promise<void> {
    if (await maker.pieces.publish(piece)) {
      whole.mended();
      return keepPlace();
    }
    toast.error(maker.pieces.troubleOf(piece) ?? m.portal_maker_path_piece_unpublished());
  }
  function fix(check: Check): void {
    if (check.piece) void open(check.piece);
    else if (check.mend) {
      maker.desk.edit(check.mend);
      void keepPlace();
    } else onfix(check);
  }

  const trouble = $derived(whole.trouble && troubleWords(whole.trouble, stands));
  let told: HTMLElement | undefined = $state();
  $effect(() => {
    // It may have been pressed far below here.
    if (whole.trouble) told?.scrollIntoView({ block: 'nearest' });
  });
  /** The same press once more. A refusal that says why would say it again. */
  const AGAIN: Trouble['why'][] = ['unsent', 'unknown', 'refused'];
  const again = $derived.by(() => {
    const now = whole.trouble;
    if (!now || !AGAIN.includes(now.why) || (now.why === 'refused' && now.message)) return null;
    const { act } = now;
    if (act === 'publish') return publish;
    if (act === 'discard') return throwAway;
    if (act === 'delete') return remove;
    if (act === 'front') return () => whole.show(!maker.onFront);
    return () => sell(act === 'on');
  });
</script>

<div class="out">
  <header>
    <h2 bind:this={heading} tabindex="-1">{head[0]}</h2>
    <p>{head[1]}</p>
    {#if done?.notice}
      {@const { people, from } = done.notice}
      <p>
        {people === 1
          ? m.portal_maker_out_notice_one({ day: dayOf(from) })
          : m.portal_maker_out_notice({ count: people, day: dayOf(from) })}
      </p>
    {/if}
    {#if stands === 'live' && !count}
      <p class="out__address">
        {link.replace(/^https?:\/\//, '')}
        <button
          type="button"
          class="out__in-line"
          aria-label={m.portal_maker_menu_copy_link()}
          onclick={oncopy}>{m.portal_maker_about_address_copy()}</button>
      </p>
    {/if}
  </header>

  {#if firstTime && mayPublish}
    <!-- It is said first, and never folded: it is what somebody would miss. -->
    <section class="out__first">
      <h3>{m.portal_maker_out_first_time()}</h3>
      <p>{m.portal_maker_out_first_time_body()}</p>
      {#if firstTime.titles.length}
        <p>{m.portal_maker_out_titles()}</p>
        <ul>
          {#each firstTime.titles as over, i (i)}<li>{m.portal_maker_out_title_over(over)}</li>{/each}
        </ul>
      {/if}
      {#if firstTime.order}
        <p>{m.portal_maker_out_order({ parts: firstTime.order.join(', ') })}</p>
      {/if}
      {#if firstTime.line}
        <p>
          {firstTime.line.now
            ? m.portal_maker_out_old_line(firstTime.line)
            : m.portal_maker_out_old_line_none(firstTime.line)}
        </p>
      {/if}
      {#if maker.desk.doc.oldWords.length}
        <p>
          {m.portal_maker_out_old_words()}
          <button type="button" class="out__in-line" onclick={onwords}>
            {m.portal_maker_out_old_words_see()}
          </button>
        </p>
      {/if}
    </section>
  {/if}

  {#if maker.changeList.length}
    <ChangeList changes={maker.changeList} onputback={(change) => maker.putBack(change)} />
  {/if}

  {#if stands === 'draft' || blocked}
    <CheckList
      fine={stands === 'draft' ? hasAlready(maker.needs, maker.desk.doc) : []}
      checks={missing}
      onfix={fix}
    />
  {/if}
  {#if maker.look.length}
    <section>
      <h3>
        {#if blocked}
          {m.portal_maker_out_checks_wait()}
        {:else if mayPublish}
          {m.portal_maker_out_checks_look()}
        {:else}
          {m.portal_maker_out_checks_look_live()}
        {/if}
      </h3>
      <CheckList
        checks={maker.look}
        doing={({ piece }) => !!piece && maker.pieces.isPublishing(piece)}
        onfix={fix}
      />
    </section>
  {/if}

  {#if count && inside && !maker.takesAway}
    <p class="out__loud">
      {some(inside, m.portal_maker_out_keeps_one, m.portal_maker_out_keeps)}
    </p>
  {/if}

  {#if trouble}
    <div bind:this={told} class="out__trouble" role="alert">
      <p>{trouble}</p>
      {#if whole.trouble?.why === 'needs'}
        <CheckList checks={maker.said(whole.trouble.needs)} onfix={fix} />
      {:else if again}
        <button type="button" onclick={() => void tryAgain(again)}>{m.portal_maker_out_again()}</button>
      {/if}
    </div>
  {/if}

  {#if mayPublish || stands === 'off'}
    <div class="out__go">
      {#if mayPublish}
        <button
          type="button"
          class="out__publish"
          disabled={blocked}
          aria-disabled={!!whole.busy}
          onclick={() => void publish()}>{publishWord}</button>
      {/if}
      {#if stands === 'off'}
        <button
          type="button"
          class={count ? undefined : 'out__publish'}
          aria-disabled={!!whole.busy}
          onclick={() => void sell(true)}
        >
          {count ? m.portal_maker_out_as_it_was() : m.portal_maker_menu_on()}
        </button>
      {/if}
      {#if count}
        <button
          type="button"
          class="out__quiet"
          aria-disabled={!!whole.busy}
          onclick={() => void throwAway()}>{m.portal_maker_out_throw()}</button>
      {/if}
      {#if blocked && mayPublish}<p>{m.portal_maker_out_once_done()}</p>{/if}
    </div>
  {/if}

  {#if stands === 'live'}
    <section id="sale">
      <h3>{m.portal_maker_out_sale()}</h3>
      <p>
        {inside
          ? some(inside, m.portal_maker_out_sale_inside_one, m.portal_maker_out_sale_inside)
          : m.portal_maker_out_sale_nobody()}
      </p>
      {#if paying}
        <p class="out__loud">
          {some(paying, m.portal_maker_out_sale_paying_one, m.portal_maker_out_sale_paying)}
        </p>
      {/if}
      <button type="button" aria-disabled={!!whole.busy} onclick={() => void sell(false)}>
        {whole.busy === 'off' ? m.portal_maker_out_working() : m.portal_maker_out_sale()}
      </button>
    </section>
  {/if}

  <section id="delete">
    <h3>{m.portal_maker_out_delete()}</h3>
    {#if inside}
      <p>{some(inside, m.portal_maker_out_delete_inside_one, m.portal_maker_out_delete_inside)}</p>
    {:else if paying}
      <p>{m.portal_maker_out_delete_paying()}</p>
    {:else}
      <p>{m.portal_maker_out_delete_body()}</p>
      {#if sure}
        <div class="out__go">
          <button
            bind:this={first}
            type="button"
            class="out__delete"
            aria-disabled={!!whole.busy}
            onclick={() => void remove()}
          >
            {whole.busy === 'delete'
              ? m.portal_maker_out_working()
              : m.portal_maker_out_delete_sure({ title: name })}
          </button>
          <button type="button" class="out__quiet" onclick={() => void ask(false)}>
            {m.portal_maker_out_delete_keep()}
          </button>
        </div>
      {:else}
        <button bind:this={first} type="button" onclick={() => void ask(true)}>
          {m.portal_maker_out_delete()}
        </button>
      {/if}
    {/if}
  </section>
</div>

<style>
  .out {
    display: grid;
    gap: var(--space-6);
    max-width: 52rem;
  }

  header,
  section {
    display: grid;
    justify-items: start;
    gap: var(--space-2);
  }

  section > :global(ul) {
    width: 100%;
  }

  /* With their class: the brand has a rule for headings as strong as `h2` alone. */
  .out h2 {
    margin: 0;
    font-size: var(--text-3xl);
    line-height: var(--leading-tight);
    color: var(--color-text);
    /* Under the bar that stays, the news would be there and not seen. */
    scroll-margin-top: calc(var(--maker-top, 0px) + var(--space-6));
  }

  /* The news is put under the cursor to be read out. It is no control. */
  .out h2:focus {
    outline: none;
  }

  .out h3 {
    margin: 0;
    font-size: var(--text-lg);
    color: var(--color-text);
  }

  p {
    margin: 0;
    max-width: 62ch;
    color: var(--color-text-secondary);
  }

  .out__first {
    padding: var(--space-4);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
  }

  .out__first ul {
    display: grid;
    gap: var(--space-1);
    margin: 0;
    padding-inline-start: var(--space-5);
    color: var(--color-text);
    overflow-wrap: anywhere;
  }

  .out__trouble {
    scroll-margin-block: calc(var(--maker-top, 0px) + var(--space-4)) var(--space-8);
    display: grid;
    justify-items: start;
    gap: var(--space-3);
    padding: var(--space-4);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
  }

  .out__trouble p,
  .out__loud,
  .out__address {
    color: var(--color-text);
  }

  .out__go {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3) var(--space-4);
  }

  #sale,
  #delete {
    padding-top: var(--space-6);
    border-top: var(--border-width) var(--border-style) var(--color-border);
    scroll-margin-top: calc(var(--maker-top, 0px) + var(--space-4));
  }

  button {
    min-height: var(--space-11);
    padding-inline: var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  button:hover:not(:disabled, [aria-disabled='true']) {
    background-color: var(--color-surface-secondary);
  }

  button:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  button:disabled,
  button[aria-disabled='true'] {
    opacity: 0.6;
    cursor: default;
  }

  .out__publish {
    min-height: var(--space-12);
    padding-inline: var(--space-6);
    border-color: transparent;
    background-color: var(--color-interactive);
    color: var(--color-on-interactive);
    font-weight: var(--font-semibold);
  }

  .out__publish:hover:not(:disabled, [aria-disabled='true']) {
    background-color: var(--color-interactive-hover);
    color: var(--color-on-interactive-hover);
  }

  .out__delete {
    border-color: var(--color-error);
    color: var(--color-error);
  }

  .out__quiet,
  .out__in-line {
    border-color: transparent;
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .out__address {
    max-width: none;
    overflow-wrap: anywhere;
  }

  /* In a line of words it is as high as a finger, and the line is not. */
  .out__in-line {
    margin-block: calc(-1 * var(--space-3));
    padding-inline: var(--space-1);
  }
</style>
