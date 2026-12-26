// @vitest-environment node

/**
 * A new password that is sent before the page's script is awake, or with none:
 * the browser posts the form to its `action`, and the server draws the page
 * from what Kit kept of it. All of that is Kit's own here, from the form as it
 * is drawn to the page that answers. Only the auth worker is stood in for.
 */
import type { RequestEvent } from '@sveltejs/kit';
// @ts-expect-error what Kit keeps of a request: its own, and it gives it no types.
import { with_request_store } from '@sveltejs/kit/internal/server';
import { render } from 'svelte/server';
import { afterEach, expect, it, vi } from 'vitest';

vi.unmock('$app/server');
vi.mock('$app/environment', () => ({ browser: false, dev: true }));
vi.mock('$app/navigation', () => ({}));
const at = vi.hoisted(() => ({ url: new URL('https://revelations.test/') }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return at.url;
    },
  },
}));

import { resetPasswordForm } from '$lib/remote/auth.remote';
import Page from '../reset-password/+page.svelte';

const LINK = 'https://revelations.test/reset-password?token=good%2Bcode';

/** The form as Kit's server runs it. */
const { fn } = (
  resetPasswordForm as unknown as {
    __: {
      fn: (data: object, meta: object, sent: FormData) => Promise<unknown>;
    };
  }
).__;

const store = () => ({
  event: { url: at.url, platform: undefined } as unknown as RequestEvent,
  state: { tracing: { record_span: ({ fn }: never) => fn } } as never,
});
const draw = (kept = store()): Promise<string> =>
  with_request_store(kept, async () => {
    const drawn = await render(Page, {
      props: { data: { branding: null } } as never,
    });
    return drawn.body;
  });

const attribute = (html: string, of: RegExp) =>
  of.exec(html)?.[1]?.replaceAll('&amp;', '&') ?? null;
const codeIn = (html: string) =>
  attribute(html, /<input[^>]*name="token"[^>]*value="([^"]*)"/);

/** Opens the link, types, and sends it as a browser does by itself. */
async function send(password: string, again = password) {
  at.url = new URL(LINK);
  const opened = await draw();
  const typed = {
    token: codeIn(opened) ?? '',
    _password: password,
    _confirmPassword: again,
  };
  const sent = new FormData();
  for (const [name, value] of Object.entries(typed)) sent.set(name, value);
  at.url = new URL(attribute(opened, /<form[^>]*action="([^"]*)"/) ?? '', LINK);
  const kept = store();
  await with_request_store(kept, () => fn(typed, {}, sent));
  return draw(kept);
}

const answers = (status: number, message: string) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ message }, { status }))
  );
afterEach(() => vi.unstubAllGlobals());

it('a password mistyped keeps the link’s code, and says what was wrong', async () => {
  const page = await send('NewPass456', 'Other789');
  expect(page).toContain('Passwords do not match');
  expect(codeIn(page)).toBe('good+code');
  expect(page).not.toContain('Request a new one');
});

it('so does a refusal that is not the link’s', async () => {
  answers(500, 'Try again in a moment');
  const page = await send('NewPass456');
  expect(page).toContain('Try again in a moment');
  expect(codeIn(page)).toBe('good+code');
});

it('a code that was refused leads to a new link, not to the form again', async () => {
  answers(400, 'Invalid token');
  const page = await send('NewPass456');
  expect(page).toContain('Request a new one');
  expect(page).toContain('role="alert"');
  expect(page).not.toContain('<form');
});

it('a link without a code does too, and is no alarm', async () => {
  at.url = new URL('https://revelations.test/reset-password');
  const page = await draw();
  expect(page).toContain('Request a new one');
  expect(page).not.toContain('role="alert"');
  expect(page).not.toContain('<form');
});
