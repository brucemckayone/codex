<!--
  @component Check your email, and the link in it, drawn: the same answers as
  today's (`routes/(auth)/verify-email`). Opened the first time the link signs
  them in, and the sun comes up on the way to where they were going.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { resendVerificationEmailForm as form } from '$lib/remote/auth.remote';
  import { keepPage } from '$lib/utils/remote-form';
  import * as m from '$paraglide/messages';
  import Arrived from './Arrived.svelte';
  import Field from './Field.svelte';
  import { joiningOf } from './going-in.svelte';
  import { lostWords } from './lost';
  import Place from './Place.svelte';
  import Said from './Said.svelte';
  import { to } from './ways';
  import { FIELD } from './wrong';

  type Email = { email: string | null; redirect: string | null };
  interface Props {
    data:
      | ({ status: 'pending' } & Email)
      | ({ status: 'error'; why: 'expired' | 'failed' } & Email)
      | { status: 'success'; next: string; signedIn: boolean; followed: boolean | null };
    org: { name: string };
  }

  const { data, org }: Props = $props();
  const going = joiningOf();

  onMount(() => {
    if (data.status !== 'success' || !data.signedIn) return;
    going.arrive('first');
    // Every load again: the page was drawn before the link signed them in.
    void goto(data.next, { invalidateAll: true });
  });

  let lost = $state<string | null>(null);
  const attrs = keepPage(form, (thrown) => (lost = lostWords(thrown)));
  const sending = $derived(form.pending > 0);
  const sent = $derived(!!form.result?.success && !sending);
  const issues = $derived(form.fields.email.issues());
</script>

{#snippet again(email: string | null, redirect: string | null, known: boolean)}
  {#if sent}
    <p class="jn-sent" role="status">{m.drawn_joining_sent_again()}</p>
  {:else}
    <form {...attrs} onsubmit={() => (lost = null)} novalidate>
      {#if lost}<Said>{lost}</Said>{/if}
      {#if redirect}<input type="hidden" name="redirect" value={redirect} />{/if}
      {#if known && !issues?.length}
        <input type="hidden" name="email" value={email} />
      {:else}
        <Field
          id="email"
          name="email"
          type="email"
          label={m.drawn_joining_email()}
          value={email ?? ''}
          wrong={issues?.length ? FIELD.email() : null}
          inputmode="email"
          autocomplete="email"
          enterkeyhint="send"
          required
        />
      {/if}
      <div class="jn-acts">
        <button class="dr-btn" type="submit" aria-disabled={sending}>{sending ? m.drawn_joining_sending() : m.drawn_joining_send_again()}</button>
      </div>
    </form>
  {/if}
{/snippet}

{#if data.status === 'success'}
  {#if data.signedIn}
    <Arrived first href={data.next}>
      {#if data.followed}{m.drawn_you_follow({ org: org.name })}{:else if data.followed === false}{m.drawn_joining_arrived_not({ org: org.name })}{/if}
    </Arrived>
  {:else}
    <Place title={m.drawn_joining_confirmed_h()}>
      {#snippet say()}<p class="jn-lead" role="status">{m.drawn_joining_confirmed_say()}</p>{/snippet}
      <div class="jn-acts"><a class="dr-btn" href={data.next}>{m.drawn_visit_sign_in()}</a></div>
    </Place>
  {/if}
{:else if data.status === 'pending'}
  <Place title={m.drawn_joining_check_h()} answer={issues}>
    {#snippet say()}<p class="jn-lead">{data.email ? m.drawn_joining_check_join({ email: data.email }) : m.drawn_joining_check_join_plain()}</p>{/snippet}
    <p>{m.drawn_joining_nothing_yet()}</p>
    {@render again(data.email, data.redirect, !!data.email)}
    <p class="jn-turn">
      {#if data.email}{m.drawn_joining_wrong_address()} <a href={to('/register', data.redirect)}>{m.drawn_joining_change_it()}</a>{/if}
      <span>{m.drawn_joining_confirmed_before()} <a href={to('/login', data.redirect)}>{m.drawn_visit_sign_in()}</a></span>
    </p>
  </Place>
{:else}
  <Place title={data.why === 'expired' ? m.drawn_joining_old_h() : m.drawn_joining_later_h()} answer={issues}>
    {#snippet say()}<p class="jn-lead" role="alert">{data.why === 'expired' ? m.drawn_joining_old_say() : m.drawn_joining_later_say()}</p>{/snippet}
    {@render again(data.email, data.redirect, false)}
    <p class="jn-turn">{m.drawn_joining_confirmed_before()} <a href={to('/login', data.redirect)}>{m.drawn_visit_sign_in()}</a></p>
  </Place>
{/if}
