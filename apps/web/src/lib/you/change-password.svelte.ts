/**
 * Changing your password on You (Codex-4mxee.10.7), for either look: the form
 * opens in place under its row; a new password that is too short is not sent;
 * a wrong one says so and changes nothing; and the link for somebody who has
 * forgotten it is sign-in's. The markup is the look's.
 */
import { toast } from '$lib/components/ui/Toast';
import { forgotPasswordForm } from '$lib/remote/auth.remote';
import { changeYourPassword } from '$lib/remote/you-profile.remote';
import { sent } from '$lib/utils/remote-form';
import { PASSWORD_MIN } from '$lib/you/password';
import * as m from '$paraglide/messages';

export type PasswordRefusal =
  | ''
  | 'none'
  | 'wrong'
  | 'short'
  | 'busy'
  | 'failed';

export interface PasswordChangeDeps {
  email: () => string;
  /** Where the focus goes: the password they have now, and the row's button. */
  toFirst: () => void;
  toToggle: () => void;
  /** The look says itself that the password they have now is missing; else it is sent, and refused. */
  asksForNow?: boolean;
}

export function createPasswordChange(deps: PasswordChangeDeps) {
  let open = $state(false);
  let show = $state(false);
  let failed = $state<PasswordRefusal>('');
  /** It is on its way: ours, as the profile's is (`./edit-profile.svelte`). */
  let busy = $state(false);

  function setOpen(next: boolean) {
    open = next;
    show = false;
    failed = '';
    requestAnimationFrame(next ? deps.toFirst : deps.toToggle);
  }

  const form = changeYourPassword.enhance(async ({ data, submit }) => {
    if (deps.asksForNow && !data._currentPassword) {
      failed = 'none';
      deps.toFirst();
      return;
    }
    if ((data._newPassword ?? '').length < PASSWORD_MIN) {
      failed = 'short';
      return;
    }
    failed = '';
    busy = true;
    // Not sent: there is no result, which the form says below.
    await sent(submit, () => {});
    busy = false;
    const result = changeYourPassword.result;
    if (result?.ok) {
      setOpen(false);
      toast.success(m.you_pw_changed());
      return;
    }
    failed = result?.ok === false ? result.why : 'failed';
    if (failed === 'wrong') deps.toFirst();
  });

  const forgot = forgotPasswordForm.enhance(async ({ submit }) => {
    if (await sent(submit)) toast.info(m.you_pw_sent({ email: deps.email() }));
  });

  return {
    /** Spread on the password's `<form>`, and on the link's. */
    form,
    forgot,
    get open() {
      return open;
    },
    get show() {
      return show;
    },
    get failed() {
      return failed;
    },
    get busy() {
      return busy;
    },
    setOpen,
    toggleShow: () => {
      show = !show;
    },
  };
}
