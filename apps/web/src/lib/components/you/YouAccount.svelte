<!--
  @component YouAccount

  Your account on You (Codex-4mxee.10.7; home-you round U1, kit/you.js
  `accountRows`): the email you sign in with (shown only: changing it exists
  nowhere in the app), your password and how you sign in (email and a
  password only), and what stays on the Revelations account pages, with Open.

  Change opens the password form in place, under its row (H's panel):
  your password now, a new one (at least 8 characters), "Sign me out on my
  other devices" (ticked), Change password (Saving while it works), Cancel,
  Show the passwords, and Forgotten it? (the reset email, as sign-in's). A
  wrong password says so under the first field and changes nothing.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { AlertCircleIcon, LockIcon, MailIcon, UserIcon } from '$lib/components/ui/Icon';
  import { toast } from '$lib/components/ui/Toast';
  import { forgotPasswordForm } from '$lib/remote/auth.remote';
  import { sent } from '$lib/utils/remote-form';
  import { changeYourPassword } from '$lib/remote/you-profile.remote';
  import { PASSWORD_MIN } from '$lib/you/password';
  import type { LayoutUser } from '$lib/types';
  import { buildPlatformUrl } from '$lib/utils/subdomain';
  import * as m from '$paraglide/messages';
  import '$lib/components/membership/membership.css';

  interface Props {
    user: LayoutUser;
    /** The id of the part's heading ("Your account"). */
    labelledby: string;
  }

  const { user, labelledby }: Props = $props();

  const uid = $props.id();
  const accountHref = $derived(buildPlatformUrl(page.url, '/account'));

  let open = $state(false);
  let show = $state(false);
  let failed = $state<'' | 'wrong' | 'short' | 'busy' | 'failed'>('');
  let toggle = $state<HTMLButtonElement | null>(null);
  let first = $state<HTMLInputElement | null>(null);
  const busy = $derived(changeYourPassword.pending > 0);

  function setOpen(next: boolean) {
    open = next;
    show = false;
    failed = '';
    requestAnimationFrame(() => (next ? first?.focus() : toggle?.focus()));
  }

  const ERRORS = {
    wrong: () => m.you_pw_wrong(),
    short: () => m.you_pw_short(),
    busy: () => m.you_pw_busy(),
    failed: () => m.you_pw_failed(),
  } as const;

  const enhanced = changeYourPassword.enhance(async ({ data, submit }) => {
    if ((data._newPassword ?? '').length < PASSWORD_MIN) {
      failed = 'short';
      return;
    }
    failed = '';
    // Not sent: there is no result, which the form says below.
    await sent(submit, () => {});
    const result = changeYourPassword.result;
    if (result?.ok) {
      setOpen(false);
      toast.success(m.you_pw_changed());
      return;
    }
    failed = result?.ok === false ? result.why : 'failed';
    if (failed === 'wrong') first?.focus();
  });

  const forgot = forgotPasswordForm.enhance(async ({ submit }) => {
    if (await sent(submit)) toast.info(m.you_pw_sent({ email: user.email }));
  });
</script>

<ul class="mem-rows" aria-labelledby={labelledby}>
  <li class="mem-row" data-row="email">
    <MailIcon />
    <div>
      <b class="mem-row__head">{m.you_email()}</b>
      <p>{m.you_email_line({ email: user.email })}</p>
    </div>
    <span></span>
  </li>
  <li class="mem-row" data-row="pw">
    <LockIcon />
    <div>
      <b class="mem-row__head" id="{uid}-pw">{m.you_password()}</b>
      <p>{m.you_password_line()}</p>
    </div>
    <button
      type="button"
      class="mem-more"
      aria-expanded={open}
      aria-controls="{uid}-pw-in"
      bind:this={toggle}
      onclick={() => setOpen(!open)}
    >
      {open ? m.you_close() : m.you_change()}
    </button>
  </li>
  {#if open}
    <li class="mem-panel" id="{uid}-pw-in" data-row="pw-form">
      <form class="mem-pwform" aria-label={m.you_pw_form()} novalidate aria-busy={busy} {...enhanced}>
        <label class="mem-field">
          <span class="mem-field__label">{m.you_pw_now()}</span>
          <input
            {...changeYourPassword.fields._currentPassword.as(show ? 'text' : 'password')}
            class="mem-input"
            autocomplete="current-password"
            required
            readonly={busy}
            aria-invalid={failed === 'wrong' ? 'true' : undefined}
            aria-describedby={failed === 'wrong' ? `${uid}-pw-err` : undefined}
            bind:this={first}
          />
        </label>
        {#if failed === 'wrong'}
          <p class="mem-err" id="{uid}-pw-err" role="alert"><AlertCircleIcon /><span>{ERRORS.wrong()}</span></p>
        {/if}
        <label class="mem-field">
          <span class="mem-field__label">{m.you_pw_new()}</span>
          <input
            {...changeYourPassword.fields._newPassword.as(show ? 'text' : 'password')}
            class="mem-input"
            autocomplete="new-password"
            minlength={PASSWORD_MIN}
            required
            readonly={busy}
            aria-invalid={failed === 'short' ? 'true' : undefined}
            aria-describedby="{uid}-pw-rule"
          />
        </label>
        <p class="mem-quiet" id="{uid}-pw-rule">{m.you_pw_rule()}</p>
        <label class="mem-check">
          <input {...changeYourPassword.fields.signOutOthers.as('checkbox')} checked />
          <span>{m.you_pw_others()}</span>
        </label>
        {#if failed && failed !== 'wrong'}
          <p class="mem-err" role="alert"><AlertCircleIcon /><span>{ERRORS[failed]()}</span></p>
        {/if}
        <p class="mem-acts">
          <button type="submit" class="mem-btn" data-v="primary" disabled={busy}>
            {#if busy}<span class="mem-spin" aria-hidden="true"></span>{m.you_saving()}{:else}{m.you_pw_save()}{/if}
          </button>
          <button type="button" class="mem-btn" data-v="quiet" disabled={busy} onclick={() => setOpen(false)}>{m.you_cancel()}</button>
          <button type="button" class="mem-more" aria-pressed={show} onclick={() => (show = !show)}>
            {show ? m.you_pw_hide() : m.you_pw_show()}
          </button>
        </p>
      </form>
      <form class="mem-quiet" {...forgot}>
        {m.you_pw_forgot()}
        <input type="hidden" name="email" value={user.email} />
        <button type="submit" class="mem-more">{m.you_pw_forgot_link()}</button>
      </form>
    </li>
  {/if}
  <li class="mem-row" data-row="account">
    <UserIcon />
    <div>
      <b class="mem-row__head">{m.you_revelations()}</b>
      <p>{m.you_revelations_line()}</p>
    </div>
    <a class="mem-more" href={accountHref}>{m.you_open()}</a>
  </li>
</ul>
