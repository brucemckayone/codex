import type { ActionResult } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as m from '$paraglide/messages';

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('$lib/components/ui/Toast/toast-store', () => ({
  toast: { error: toastError },
}));

import { createSending } from './form-sending.svelte';

/** Presses, and answers what Kit would hand the callback. */
function press(sending: ReturnType<typeof createSending>) {
  const cancel = vi.fn();
  const back = sending.submit({ cancel } as never) as
    | ((answer: never) => Promise<void>)
    | undefined;
  const update = vi.fn(async () => {});
  return {
    cancel,
    update,
    answer: (result: ActionResult) => back?.({ result, update } as never),
  };
}

beforeEach(() => toastError.mockReset());

describe('sending sign in or register', () => {
  it('keeps the page when the line drops, and says that it did', async () => {
    const sending = createSending();
    const { answer, update } = press(sending);
    expect(sending.sending).toBe(true);
    await answer({ type: 'error', error: new TypeError('Failed to fetch') });
    expect(update).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledExactlyOnceWith(
      m.offline_could_not_reach()
    );
    expect(sending.sending).toBe(false);
  });

  it('keeps it too when the server fails, and does not blame the line', async () => {
    const { answer, update } = press(createSending());
    await answer({ type: 'error', status: 500, error: { message: 'x' } });
    expect(update).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledExactlyOnceWith(m.form_request_failed());
  });

  it('a refusal and a redirect are Kit’s to carry out', async () => {
    for (const result of [
      { type: 'failure', status: 401, data: {} },
      { type: 'redirect', status: 303, location: '/library' },
    ] as const) {
      const { answer, update } = press(createSending());
      await answer(result);
      expect(update).toHaveBeenCalledOnce();
    }
    expect(toastError).not.toHaveBeenCalled();
  });

  it('pressed twice, it is sent once', () => {
    const sending = createSending();
    expect(press(sending).cancel).not.toHaveBeenCalled();
    expect(press(sending).cancel).toHaveBeenCalledOnce();
  });

  it('says it in its own place where a page has one, and tells of leaving first', async () => {
    const onlost = vi.fn();
    const onleave = vi.fn();
    await press(createSending({ onlost, onleave })).answer({
      type: 'error',
      error: new Error('gone'),
    });
    expect(onlost).toHaveBeenCalledExactlyOnceWith(m.offline_could_not_reach());
    expect(toastError).not.toHaveBeenCalled();
    expect(onleave).not.toHaveBeenCalled();
    const { answer, update } = press(createSending({ onlost, onleave }));
    await answer({ type: 'redirect', status: 303, location: '/' });
    expect(onleave).toHaveBeenCalledExactlyOnceWith('/');
    expect(onleave).toHaveBeenCalledBefore(update);
  });
});
