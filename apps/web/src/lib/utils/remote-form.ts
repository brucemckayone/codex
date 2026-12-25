/**
 * Helpers for SvelteKit remote `form()` functions.
 *
 * @see apps/web/src/lib/utils/__tests__/remote-form.test.ts
 */

import { isHttpError, type RemoteForm } from '@sveltejs/kit';
import { describeThrown } from '$lib/client-log';
import { toast } from '$lib/components/ui/Toast/toast-store';
import { logger } from '$lib/observability';
import * as m from '$paraglide/messages';

/** What a `<form>` is given in place of the form object. */
type FormAttrs = ReturnType<RemoteForm<void, unknown>['enhance']>;

/**
 * As much of a remote form as these use, whatever it sends and answers: the
 * form itself, or the one made for a key (`form.for(id)`).
 */
interface AnyForm {
  enhance(
    callback: (sending: {
      form: HTMLFormElement;
      submit: () => PromiseLike<unknown>;
    }) => Promise<void>
  ): FormAttrs;
  fields: { allIssues(): readonly unknown[] | undefined };
}

/** What to do when a form's request failed. The default says so in a toast. */
type OnLost = (thrown: unknown) => void;

/** The default. For a picker that sends as soon as a file is picked, call it
 * after emptying the input: the same file picked again is no change, so
 * "try again" would do nothing. */
export const sayLost: OnLost = (thrown) =>
  toast.error(
    isHttpError(thrown) ? m.form_request_failed() : m.offline_could_not_reach()
  );

/**
 * Send a form inside its own `enhance` callback, and keep the page when the
 * request fails. Answers whether it got through (a refusal the server sent
 * back got through: read it from `form.result`).
 *
 * Kit lets a failed request out of `submit()`, and then puts its error page in
 * place of the WHOLE page (`set_nearest_error_page`): on a line that dropped,
 * everything they were reading or had typed was gone. So never `await
 * submit()` bare; `remote-form.guard.test.ts` holds every form to it.
 *
 * Pass `onlost` where the form has its own place to say it.
 */
export async function sent(
  submit: () => PromiseLike<unknown>,
  onlost: OnLost = sayLost
): Promise<boolean> {
  try {
    await submit();
    return true;
  } catch (thrown) {
    logger.warn('form.request_failed', describeThrown(thrown));
    onlost(thrown);
    return false;
  }
}

/**
 * Spread THIS instead of the bare form object: the same submission, cleared
 * after a success as kit clears it, but a request that fails keeps the page
 * (`sent`). For an editor, whose values must stay, `keepValuesOnSave`.
 */
export function keepPage(form: AnyForm, onlost?: OnLost): FormAttrs {
  return form.enhance(async ({ form: element, submit }) => {
    if ((await sent(submit, onlost)) && !form.fields.allIssues()) {
      element.reset();
    }
  });
}

/**
 * Spread THIS instead of the bare form object on any long-lived EDITOR form,
 * so a successful save does not wipe the fields.
 *
 * ## Why
 *
 * The default attachment SvelteKit installs when you spread the form object
 * (`<form {...myForm}>`) is, verbatim from
 * `@sveltejs/kit/src/runtime/client/remote-functions/form.svelte.js` (2.55.0,
 * lines 444-452):
 *
 * ```js
 * instance[createAttachmentKey()] = create_attachment(
 *   form_onsubmit(({ submit, form }) =>
 *     submit().then(() => {
 *       if (!issues.$) {
 *         form.reset();          // <- native HTMLFormElement.reset()
 *       }
 *     })
 *   )
 * );
 * ```
 *
 * `form.reset()` returns every control to its DOM *default* value. Fields
 * driven by `fields.<name>.as('text')` (or by `bind:value`) carry no `value`
 * ATTRIBUTE — only a property — so their default is `''` and reset blanks
 * them. The runtime's own `reset` listener (lines 424-432) then re-derives the
 * reactive field state from the now-blank DOM:
 *
 * ```js
 * const handle_reset = async () => {
 *   await tick();
 *   input = convert_formdata(new FormData(form));
 * };
 * ```
 *
 * So after ONE successful save an editor is left visually empty AND holding
 * empty field state, and the NEXT submit posts those empties — which the server
 * schema rejects ("Title is required" / "Slug is required"). Because kit skips
 * the reset when the submission returned issues, the form then stays blank and
 * every further click re-posts the same empty payload.
 * (Codex-1g5lh.2 · Codex-1g5lh.5)
 *
 * `enhance()` returns a COMPLETE replacement for the spread — `{ method,
 * action, [attachment] }`, lines 569-578 — running our callback in place of the
 * default one. `submit()` performs the identical submission, so validation
 * issues, `result`, `pending` and single-flight query refreshes all behave
 * exactly as before; the only difference is that nothing calls `reset()`, so
 * the values the user just saved stay on screen and stay in the field state,
 * and that a request which fails keeps the page (`sent`).
 *
 * ## When NOT to use this
 *
 * Reset-on-success is the RIGHT behaviour for fire-and-forget forms — an "add
 * item" form, a resend-verification-email button, a file-upload widget — where
 * a cleared form is the signal that the action landed. Those take `keepPage`.
 *
 * @example
 * ```svelte
 * <script lang="ts">
 *   import { keepValuesOnSave } from '$lib/utils/remote-form';
 *   import { updateThingForm } from '$lib/remote/thing.remote';
 *
 *   const formAttrs = keepValuesOnSave(updateThingForm);
 * </script>
 *
 * <form {...formAttrs}>...</form>
 * ```
 */
export function keepValuesOnSave(form: AnyForm, onlost?: OnLost): FormAttrs {
  return form.enhance(async ({ submit }) => {
    await sent(submit, onlost);
  });
}
