<script lang="ts">
  import { onMount } from 'svelte';
  import { enhance } from '$app/forms';
  import { page } from '$app/state';
  import { clearUserScopedState } from '$lib/client/user-scoped-state';
  import AuthLayout from '$lib/components/auth/AuthLayout.svelte';
  import Button from '$lib/components/ui/Button/Button.svelte';
  import Input from '$lib/components/ui/Input/Input.svelte';
  import Label from '$lib/components/ui/Label/Label.svelte';
  import { pageTitle } from '$lib/utils/page-title';
  import * as m from '$paraglide/messages';

  const { data, form } = $props();
  let loading = $state(false);

  // Clear client caches after a logout redirect. This is the DEFINITIVE
  // sign-out signal, so it fires immediately rather than waiting for the next
  // user to be observed — but note it only clears THIS origin. `/logout`
  // always redirects to the platform domain (`buildPlatformUrl`), while org
  // state lives on `{slug}.<base-domain>`, a separate localStorage partition.
  // The org origin is corrected by `reconcileStateOwner()` in the root layout
  // on the next user's first visit there (Codex-1g5lh.17).
  onMount(() => {
    if (page.url.searchParams.has('logout')) {
      clearUserScopedState();
    }
  });

  function handleSubmit() {
    loading = true;
    return async ({ update }) => {
      loading = false;
      // update() handles both cases correctly:
      // - redirect: calls invalidateAll() then goto() — refreshes data.user in root layout
      // - error: updates form state with validation errors
      await update();
    };
  }
</script>

<svelte:head>
  <title>{pageTitle(m.auth_signin_title(), data.branding)}</title>
</svelte:head>

<AuthLayout title={m.auth_signin_title()}>
  <form method="POST" use:enhance={handleSubmit} class="auth-form" data-testid="login-form">
    {#if data.redirect}
      <input type="hidden" name="redirect" value={data.redirect} />
    {/if}

    {#if form?.error}
      <div class="auth-error" role="alert" data-testid="login-form-error">
        <p>{form.error}</p>
      </div>
    {/if}

    <div class="auth-field">
      <Label for="email">{m.auth_email_label()}</Label>
      <Input
        id="email"
        name="email"
        placeholder="you@example.com"
        autocomplete="email"
        value={form?.email ?? ''}
        error={form?.errors?.email}
        data-testid="login-email-input"
      />
    </div>

    <div class="auth-field">
      <Label for="password">{m.auth_password_label()}</Label>
      <Input
        id="password"
        name="password"
        type="password"
        autocomplete="current-password"
        error={form?.errors?.password}
        data-testid="login-password-input"
      />
    </div>

    <Button type="submit" {loading} class="auth-submit" data-testid="login-submit-button">
      {loading ? m.common_loading() : m.auth_signin_button()}
    </Button>

    <a href="/forgot-password" class="auth-back-link">
      {m.auth_forgot_password()}
    </a>
  </form>

  <div class="auth-divider">
    <span>{m.common_or()}</span>
  </div>

  {#snippet footer()}
    <p class="auth-footer">
      {m.auth_no_account()}
      <a href="/register{data.redirect ? `?redirect=${encodeURIComponent(data.redirect)}` : ''}" class="auth-link">
        {m.auth_signup_link()}
      </a>
    </p>
  {/snippet}
</AuthLayout>
