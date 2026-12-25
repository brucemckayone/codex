<script lang="ts">
  import { enhance } from '$app/forms';
  import AuthLayout from '$lib/components/auth/AuthLayout.svelte';
  import Button from '$lib/components/ui/Button/Button.svelte';
  import Input from '$lib/components/ui/Input/Input.svelte';
  import Label from '$lib/components/ui/Label/Label.svelte';
  import * as m from '$paraglide/messages';

  const { data, form } = $props();
  let loading = $state(false);

  function handleSubmit() {
    loading = true;
    return async ({ update }) => {
      loading = false;
      await update();
    };
  }
</script>

<svelte:head>
  <title>{m.auth_signup_title()} | Codex</title>
</svelte:head>

<AuthLayout title={m.auth_signup_title()}>
  <form method="POST" use:enhance={handleSubmit} class="auth-form" data-testid="register-form">
    {#if data.redirect}
      <input type="hidden" name="redirect" value={data.redirect} />
    {/if}

    {#if form?.error}
      <div class="auth-error" role="alert" data-testid="register-form-error">
        <p>{form.error}</p>
      </div>
    {/if}

    <div class="auth-field">
      <Label for="name">{m.auth_name_label()}</Label>
      <Input
        id="name"
        name="name"
        placeholder="Your Name"
        autocomplete="name"
        value={form?.name ?? ''}
        error={form?.errors?.name}
        data-testid="register-name-input"
      />
    </div>

    <div class="auth-field">
      <Label for="email">{m.auth_email_label()}</Label>
      <Input
        id="email"
        name="email"
        placeholder="you@example.com"
        autocomplete="email"
        value={form?.email ?? ''}
        error={form?.errors?.email}
        data-testid="register-email-input"
      />
    </div>

    <div class="auth-field">
      <Label for="password">{m.auth_password_label()}</Label>
      <Input
        id="password"
        name="password"
        type="password"
        autocomplete="new-password"
        error={form?.errors?.password}
        data-testid="register-password-input"
      />
      <p class="auth-hint">At least 8 characters, one letter and one number.</p>
    </div>

    <div class="auth-field">
      <Label for="confirmPassword">{m.auth_confirm_password_label()}</Label>
      <Input
        id="confirmPassword"
        name="confirmPassword"
        type="password"
        autocomplete="new-password"
        error={form?.errors?.confirmPassword}
        data-testid="register-confirm-password-input"
      />
    </div>

    <Button type="submit" {loading} class="auth-submit" data-testid="register-submit-button">
      {loading ? m.common_loading() : m.auth_signup_button()}
    </Button>
  </form>

  <div class="auth-divider">
    <span>{m.common_or()}</span>
  </div>

  {#snippet footer()}
    <p class="auth-footer">
      {m.auth_have_account()}
      <a href="/login{data.redirect ? `?redirect=${encodeURIComponent(data.redirect)}` : ''}" class="auth-link">
        {m.auth_signin_link()}
      </a>
    </p>
  {/snippet}
</AuthLayout>
