<!-- @component Sign in, drawn: the same action, fields and answers as today's (`routes/(auth)/login`). -->
<script lang="ts">
  import type { SubmitFunction } from '@sveltejs/kit';
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import { createSending } from '$lib/auth/form-sending.svelte';
  import * as m from '$paraglide/messages';
  import Field from './Field.svelte';
  import { joiningOf } from './going-in.svelte';
  import Place from './Place.svelte';
  import Said from './Said.svelte';
  import { HOME, to } from './ways';
  import { FIELD, signInRefusal } from './wrong';

  interface Props {
    data: { redirect: string | null };
    form: { email?: unknown; errors?: { email?: string; password?: string } } | null | undefined;
  }

  const { data, form }: Props = $props();
  const going = joiningOf();
  let lost = $state<string | null>(null);
  const sending = createSending({
    onlost: (words) => (lost = words),
    onleave: (address) => going.arrive('back', address),
  });
  const submit: SubmitFunction = (sent) => {
    lost = null;
    return sending.submit(sent);
  };
  const refusal = $derived(lost ? null : signInRefusal(page.status, form ?? null));
  const pair = $derived(refusal === 'pair');
</script>

<Place title={m.drawn_joining_in_h()} answer={form}>
  {#snippet say()}<p class="jn-lead">{m.drawn_joining_in_say()}</p>{/snippet}
  <form method="POST" use:enhance={submit} novalidate data-testid="login-form">
    <input type="hidden" name="redirect" value={data.redirect ?? HOME} />
    {#if lost}
      <Said testid="login-form-error">{lost}</Said>
    {:else if refusal}
      <Said testid="login-form-error">
        {#if pair}
          {m.drawn_joining_no_pair()} <a href="/forgot-password">{m.drawn_joining_no_pair_link()}</a>.
        {:else if refusal === 'unconfirmed'}
          {m.drawn_joining_not_confirmed()}
        {:else if refusal === 'many'}
          {m.drawn_joining_many()}
        {:else}
          {m.drawn_joining_not_now()}
        {/if}
      </Said>
    {/if}
    <Field
      id="email"
      name="email"
      type="email"
      label={m.drawn_joining_email()}
      value={typeof form?.email === 'string' ? form.email : ''}
      wrong={form?.errors?.email ? FIELD.email() : null}
      inputmode="email"
      autocomplete="username"
      enterkeyhint="next"
      testid="login-email-input"
    />
    <Field
      id="password"
      name="password"
      type="password"
      label={m.drawn_joining_password()}
      wrong={form?.errors?.password ? FIELD.password() : null}
      doubted={pair}
      autocomplete="current-password"
      enterkeyhint="go"
      testid="login-password-input"
    />
    <div class="jn-acts">
      <button class="dr-btn" type="submit" aria-disabled={sending.sending} data-testid="login-submit-button">{sending.sending ? m.drawn_joining_signing_in() : m.drawn_visit_sign_in()}</button>
      <a href="/forgot-password">{m.drawn_joining_forgotten()}</a>
    </div>
    <p class="jn-turn">{m.drawn_joining_new_here()} <a href={to('/register', data.redirect)}>{m.drawn_visit_join()}</a></p>
  </form>
</Place>
