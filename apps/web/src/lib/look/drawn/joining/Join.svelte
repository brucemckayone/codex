<!--
  @component Join, drawn: the same action and answers as today's
  (`routes/(auth)/register`). One password, which can be shown, and no word of
  whether an address is here already.
-->
<script lang="ts">
  import type { SubmitFunction } from '@sveltejs/kit';
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import { createSending } from '$lib/auth/form-sending.svelte';
  import * as m from '$paraglide/messages';
  import Field from './Field.svelte';
  import Place from './Place.svelte';
  import Said from './Said.svelte';
  import { to } from './ways';
  import { FIELD, joinRefusal } from './wrong';

  interface Props {
    data: { redirect: string | null };
    form:
      | { name?: unknown; email?: unknown; errors?: { name?: string; email?: string; password?: string; confirmPassword?: string } }
      | null
      | undefined;
  }

  const { data, form }: Props = $props();
  let lost = $state<string | null>(null);
  const sending = createSending({ onlost: (words) => (lost = words) });
  const submit: SubmitFunction = (sent) => {
    lost = null;
    return sending.submit(sent);
  };
  const refusal = $derived(lost ? null : joinRefusal(page.status, form ?? null));
  const typed = (value: unknown) => (typeof value === 'string' ? value : '');
</script>

<Place title={m.drawn_joining_begin_h()} answer={form}>
  {#snippet say()}
    <ul class="jn-gives">
      <li>{m.drawn_joining_gives_free()}</li>
      <li>{m.drawn_joining_gives_library()}</li>
      <li>{m.drawn_joining_gives_new()}</li>
    </ul>
    <p class="jn-card">{m.drawn_visit_free()}</p>
  {/snippet}
  <form method="POST" use:enhance={submit} novalidate data-testid="register-form">
    {#if data.redirect}<input type="hidden" name="redirect" value={data.redirect} />{/if}
    {#if lost}
      <Said testid="register-form-error">{lost}</Said>
    {:else if refusal}
      <Said testid="register-form-error">
        {#if refusal === 'refused'}
          {m.drawn_joining_refused()}
          <a href={to('/login', data.redirect)}>{m.drawn_visit_sign_in()}</a>
          <a href="/forgot-password">{m.drawn_joining_refused_password()}</a>
        {:else if refusal === 'many'}
          {m.drawn_joining_many()}
        {:else}
          {m.drawn_joining_not_now()}
        {/if}
      </Said>
    {/if}
    <Field
      id="name"
      name="name"
      label={m.drawn_joining_name()}
      value={typed(form?.name)}
      wrong={form?.errors?.name ? FIELD.name() : null}
      autocomplete="name"
      enterkeyhint="next"
      testid="register-name-input"
    />
    <Field
      id="email"
      name="email"
      type="email"
      label={m.drawn_joining_email()}
      value={typed(form?.email)}
      wrong={form?.errors?.email ? FIELD.email() : null}
      inputmode="email"
      autocomplete="email"
      enterkeyhint="next"
      testid="register-email-input"
    />
    <Field
      id="password"
      name="password"
      type="password"
      label={m.drawn_joining_password()}
      hint={m.drawn_joining_rule()}
      wrong={form?.errors?.password ? FIELD.newPassword() : null}
      autocomplete="new-password"
      enterkeyhint="go"
      testid="register-password-input"
    />
    <div class="jn-acts">
      <button class="dr-btn" type="submit" aria-disabled={sending.sending} data-testid="register-submit-button">{sending.sending ? m.drawn_joining_joining() : m.drawn_visit_join()}</button>
    </div>
    <p class="jn-turn">{m.drawn_joining_already()} <a href={to('/login', data.redirect)}>{m.drawn_visit_sign_in()}</a></p>
  </form>
</Place>
