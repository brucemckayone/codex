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
  wrong password says so under the first field and changes nothing. What it
  does is `$lib/you/change-password.svelte`, shared with the drawn look.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { AlertCircleIcon, LockIcon, MailIcon, UserIcon } from '$lib/components/ui/Icon';
  import { changeYourPassword } from '$lib/remote/you-profile.remote';
  import type { LayoutUser } from '$lib/types';
  import { buildPlatformUrl } from '$lib/utils/subdomain';
  import { createPasswordChange } from '$lib/you/change-password.svelte';
  import { PASSWORD_MIN } from '$lib/you/password';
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

  let toggle = $state<HTMLButtonElement | null>(null);
  let first = $state<HTMLInputElement | null>(null);

  const change = createPasswordChange({
    email: () => user.email,
    toFirst: () => first?.focus(),
    toToggle: () => toggle?.focus(),
  });

  const ERRORS = {
    none: () => m.you_pw_failed(),
    wrong: () => m.you_pw_wrong(),
    short: () => m.you_pw_short(),
    busy: () => m.you_pw_busy(),
    failed: () => m.you_pw_failed(),
  } as const;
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
      aria-expanded={change.open}
      aria-controls="{uid}-pw-in"
      bind:this={toggle}
      onclick={() => change.setOpen(!change.open)}
    >
      {change.open ? m.you_close() : m.you_change()}
    </button>
  </li>
  {#if change.open}
    <li class="mem-panel" id="{uid}-pw-in" data-row="pw-form">
      <form class="mem-pwform" aria-label={m.you_pw_form()} novalidate aria-busy={change.busy} {...change.form}>
        <label class="mem-field">
          <span class="mem-field__label">{m.you_pw_now()}</span>
          <input
            {...changeYourPassword.fields._currentPassword.as(change.show ? 'text' : 'password')}
            class="mem-input"
            autocomplete="current-password"
            required
            readonly={change.busy}
            aria-invalid={change.failed === 'wrong' ? 'true' : undefined}
            aria-describedby={change.failed === 'wrong' ? `${uid}-pw-err` : undefined}
            bind:this={first}
          />
        </label>
        {#if change.failed === 'wrong'}
          <p class="mem-err" id="{uid}-pw-err" role="alert"><AlertCircleIcon /><span>{ERRORS.wrong()}</span></p>
        {/if}
        <label class="mem-field">
          <span class="mem-field__label">{m.you_pw_new()}</span>
          <input
            {...changeYourPassword.fields._newPassword.as(change.show ? 'text' : 'password')}
            class="mem-input"
            autocomplete="new-password"
            minlength={PASSWORD_MIN}
            required
            readonly={change.busy}
            aria-invalid={change.failed === 'short' ? 'true' : undefined}
            aria-describedby="{uid}-pw-rule"
          />
        </label>
        <p class="mem-quiet" id="{uid}-pw-rule">{m.you_pw_rule()}</p>
        <label class="mem-check">
          <input {...changeYourPassword.fields.signOutOthers.as('checkbox')} checked />
          <span>{m.you_pw_others()}</span>
        </label>
        {#if change.failed && change.failed !== 'wrong'}
          <p class="mem-err" role="alert"><AlertCircleIcon /><span>{ERRORS[change.failed]()}</span></p>
        {/if}
        <p class="mem-acts">
          <button type="submit" class="mem-btn" data-v="primary" disabled={change.busy}>
            {#if change.busy}<span class="mem-spin" aria-hidden="true"></span>{m.you_saving()}{:else}{m.you_pw_save()}{/if}
          </button>
          <button type="button" class="mem-btn" data-v="quiet" disabled={change.busy} onclick={() => change.setOpen(false)}>{m.you_cancel()}</button>
          <button type="button" class="mem-more" aria-pressed={change.show} onclick={change.toggleShow}>
            {change.show ? m.you_pw_hide() : m.you_pw_show()}
          </button>
        </p>
      </form>
      <form class="mem-quiet" {...change.forgot}>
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
