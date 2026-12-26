/** What is said in a form's own place when its request failed (`keepPage`). */
import { isHttpError } from '@sveltejs/kit';
import * as m from '$paraglide/messages';

export const lostWords = (thrown: unknown): string =>
  isHttpError(thrown) ? m.form_request_failed() : m.offline_could_not_reach();
