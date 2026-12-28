// @vitest-environment node

/**
 * Joining from a page and coming back to it, through the four places it goes:
 * sign up, the email's link, sign in, and asking for the link again. The auth
 * worker is a small stand-in that remembers one account; that the real one puts
 * the address in the email is `workers/auth/src/__test__/joining.test.ts`.
 */
import { COOKIES } from '@codex/constants';
import { isRedirect } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const org = vi.hoisted(() => ({ getPublicInfo: vi.fn(), follow: vi.fn() }));
const event = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));

vi.mock('$lib/observability', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock('$lib/server/api', () => ({
  serverApiUrl: () => 'http://auth.test',
  createServerApi: (_platform: unknown, cookies: Jar) => ({
    org: {
      getPublicInfo: org.getPublicInfo,
      // Follows as whoever this browser is signed in as.
      follow: (id: string) => org.follow(id, cookies.get(COOKIES.SESSION_NAME)),
    },
  }),
}));
/** Each remote runs its handler on the parsed input, as SvelteKit does. */
vi.mock('$app/server', () => {
  const remote =
    (type: string) =>
    (...args: unknown[]) => {
      const fn = args[args.length - 1] as (input: unknown) => unknown;
      const schema = args.length > 1 ? args[0] : undefined;
      const wrapped = async (input: unknown) =>
        fn(
          schema
            ? (schema as { parse: (v: unknown) => unknown }).parse(input)
            : input
        );
      return Object.assign(wrapped, { __: { type } });
    };
  return {
    form: vi.fn(remote('form')),
    query: vi.fn(remote('query')),
    command: vi.fn(remote('command')),
    getRequestEvent: () => event.current,
  };
});

const register = await import('../register/+page.server');
const login = await import('../login/+page.server');
const verify = await import('../verify-email/+page.server');
const { resendVerificationEmailForm } = await import('$lib/remote/auth.remote');

/** A space whose look draws its joining page, where joining is following. */
const SPACE = 'http://of-blood-and-bones.lvh.me:3000';
/** Any other, with today's sign-up page. */
const PLAIN = 'http://plain-space.lvh.me:3000';
const wearing = (look?: string) => ({
  id: 'the-space',
  slug: 'of-blood-and-bones',
  brandFineTune: {
    tokenOverrides: JSON.stringify(look ? { 'org-look': look } : {}),
  },
});
const PIECE = '/content/copal-and-smoke';

interface Jar {
  get(name: string): string | undefined;
  set(name: string, value: string): void;
}
/** One browser's cookies. */
function browser(): Jar {
  const kept = new Map<string, string>();
  return {
    get: (name) => kept.get(name),
    set: (name, value) => void kept.set(name, value),
  };
}

/** The auth worker, for one account. `asked` is what each request said of where it came from. */
function authWorker() {
  let confirmed = false;
  const asked: { path: string; from: string | null }[] = [];
  const session = (value: string) =>
    new Response('{}', {
      headers: { 'Set-Cookie': `better-auth.session_token=${value}; Path=/` },
    });
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    const path = url.pathname.replace('/api/auth', '');
    asked.push({ path, from: new Headers(init?.headers).get('X-Joined-From') });
    if (path === '/sign-in/email') {
      return confirmed
        ? session('signed-in')
        : new Response('{}', { status: 403 });
    }
    if (path === '/verify-email') {
      if (url.searchParams.get('token') !== 'good') {
        return new Response('{}', { status: 401 });
      }
      if (confirmed) return new Response('{"status":true,"user":null}');
      confirmed = true;
      return session('just-confirmed');
    }
    return new Response('{}');
  });
  vi.stubGlobal('fetch', fetch);
  return { asked, fetch };
}

/** Send a form; where it sends the person, or what it answers. */
async function submit(
  page: { actions: Record<string, (event: never) => unknown> },
  fields: Record<string, string | undefined>,
  cookies: Jar,
  at = SPACE
): Promise<unknown> {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined) body.set(name, value);
  }
  const url = new URL('/form', at);
  try {
    return await page.actions.default({
      request: new Request(url, { method: 'POST', body }),
      url,
      cookies,
      platform: undefined,
    } as never);
  } catch (thrown) {
    if (isRedirect(thrown)) return thrown.location;
    throw thrown;
  }
}
const person = { email: 'sam@example.com', password: 'a-password-1' };
const join = (redirect: string | undefined, cookies: Jar, at?: string) =>
  submit(
    register,
    { ...person, confirmPassword: person.password, redirect },
    cookies,
    at
  );

/** Open a page of the sign in group; where it sends the person, or its data. */
async function open(
  page: { load: (event: never) => unknown },
  address: string | URL,
  cookies: Jar,
  user: object | null = null
): Promise<unknown> {
  try {
    return await page.load({
      url: new URL(address),
      cookies,
      locals: { user },
      platform: undefined,
    } as never);
  } catch (thrown) {
    if (isRedirect(thrown)) return thrown.location;
    throw thrown;
  }
}

/** The link the email would carry: the address sent, with the token. */
function linkIn(from: string | null | undefined): URL {
  const link = new URL(from ?? 'nowhere:');
  link.searchParams.set('token', 'good');
  return link;
}

beforeEach(() => {
  org.getPublicInfo.mockReset().mockResolvedValue(wearing('drawn'));
  org.follow.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('joining from a piece', () => {
  it('confirms, signs in, follows, and goes back to the piece, on another phone', async () => {
    const auth = authWorker();
    const laptop = browser();
    expect(await join(PIECE, laptop)).toBe(
      `/verify-email?redirect=${encodeURIComponent(PIECE)}`
    );

    const link = linkIn(auth.asked[0]?.from);
    expect(link.origin).toBe(SPACE);
    const phone = browser();
    expect(await open(verify, link, phone)).toEqual({
      status: 'success',
      next: PIECE,
      signedIn: true,
      followed: true,
    });
    expect(phone.get(COOKIES.SESSION_NAME)).toBe('just-confirmed');
    // The welcome that confirming sends is told which space this is.
    expect(auth.asked.at(-1)).toEqual({
      path: '/verify-email',
      from: `${SPACE}/`,
    });
    expect(org.getPublicInfo).toHaveBeenCalledWith('of-blood-and-bones');
    expect(org.follow.mock.calls).toEqual([['the-space', 'just-confirmed']]);
  });

  it('a mail scanner opens the link first: they sign in, and are back at the piece', async () => {
    const auth = authWorker();
    const theirs = browser();
    await join(PIECE, theirs);
    const link = linkIn(auth.asked[0]?.from);

    await open(verify, link, browser());
    expect(org.follow).toHaveBeenCalledTimes(1);

    const second = (await open(verify, link, theirs)) as { next: string };
    expect(second).toEqual({
      status: 'success',
      next: `/login?redirect=${encodeURIComponent(PIECE)}`,
      signedIn: false,
      followed: null,
    });
    expect(theirs.get(COOKIES.SESSION_NAME)).toBeUndefined();

    const signIn = await open(login, new URL(second.next, SPACE), theirs);
    const { redirect } = signIn as { redirect: string };
    expect(await submit(login, { ...person, redirect }, theirs)).toBe(PIECE);
    expect(theirs.get(COOKIES.SESSION_NAME)).toBe('signed-in');
    // Whoever unfollowed since is not followed again.
    expect(org.follow).toHaveBeenCalledTimes(1);
  });

  it('the link opened again by somebody signed in: they simply go on', async () => {
    const auth = authWorker();
    await join(PIECE, browser());
    const link = linkIn(auth.asked[0]?.from);
    const theirs = browser();
    await open(verify, link, theirs);
    expect(await open(verify, link, theirs, { id: 'sam' })).toEqual({
      status: 'success',
      next: PIECE,
      signedIn: true,
      followed: null,
    });
    expect(org.follow).toHaveBeenCalledTimes(1);
  });

  it('the link sent again carries the piece: asked for, or signing in unconfirmed', async () => {
    const auth = authWorker();
    const from = `${SPACE}/verify-email?redirect=${encodeURIComponent(PIECE)}`;

    const refused = await submit(
      login,
      { ...person, redirect: PIECE },
      browser()
    );
    expect(refused).toMatchObject({ status: 403 });
    expect(auth.asked.at(-1)).toEqual({ path: '/sign-in/email', from });

    const url = new URL('/verify-email', SPACE);
    event.current = { url, request: new Request(url), platform: undefined };
    await (
      resendVerificationEmailForm as unknown as (
        fields: object
      ) => Promise<unknown>
    )({ email: person.email, redirect: PIECE });
    expect(auth.asked.at(-1)).toEqual({
      path: '/send-verification-email',
      from,
    });
  });
});

describe('joining from nowhere in particular', () => {
  it.each([
    [SPACE, '/', true],
    [PLAIN, '/', null],
    ['http://lvh.me:3000', '/library', null],
    ['http://creators.lvh.me:3000', '/library', null],
  ])('at %s goes to %s', async (at, next, followed) => {
    const auth = authWorker();
    expect(await join(undefined, browser(), at)).toBe('/verify-email');
    expect(auth.asked[0]?.from).toBe(`${at}/verify-email`);
    expect(await open(verify, linkIn(auth.asked[0]?.from), browser())).toEqual({
      status: 'success',
      next,
      signedIn: true,
      followed,
    });
    expect(org.follow).toHaveBeenCalledTimes(followed ? 1 : 0);
  });

  it('is told the follow did not work, and has joined all the same', async () => {
    const link = linkIn(`${SPACE}/verify-email`);
    const joined = { status: 'success', next: '/', signedIn: true };

    authWorker();
    org.follow.mockRejectedValue(new Error('down'));
    const theirs = browser();
    expect(await open(verify, link, theirs)).toEqual({
      ...joined,
      followed: false,
    });
    expect(theirs.get(COOKIES.SESSION_NAME)).toBe('just-confirmed');

    authWorker();
    org.getPublicInfo.mockResolvedValue(null);
    expect(await open(verify, link, browser())).toEqual({
      ...joined,
      followed: false,
    });
  });
});

describe('following on signing up', () => {
  /** Sign up there, and open the link in the email, later and elsewhere. */
  async function joined(at: string) {
    const auth = authWorker();
    await join(PIECE, browser(), at);
    expect(org.follow).not.toHaveBeenCalled();
    const phone = browser();
    const answer = await open(verify, linkIn(auth.asked[0]?.from), phone);
    expect(phone.get(COOKIES.SESSION_NAME)).toBe('just-confirmed');
    return answer;
  }
  const into = { status: 'success', next: PIECE, signedIn: true };

  it('where the joining page is drawn: whoever joined there follows, though they confirm later', async () => {
    expect(await joined(SPACE)).toEqual({ ...into, followed: true });
    expect(org.follow.mock.calls).toEqual([['the-space', 'just-confirmed']]);
  });

  it('at every other space nobody is followed, and nothing is asked', async () => {
    // Even one that says it has the look: it is not on the list.
    expect(await joined(PLAIN)).toEqual({ ...into, followed: null });
    expect(org.getPublicInfo).not.toHaveBeenCalled();
    expect(org.follow).not.toHaveBeenCalled();
  });

  it.each([
    ['today’s look saved', wearing('today')],
    ['no look saved', wearing()],
    ['a look nobody knows', wearing('other')],
    // The leaner answer, when the brand could not be read.
    ['its brand not read', { id: 'the-space', slug: 'of-blood-and-bones' }],
  ])('a space that may have the look, with %s: nobody is followed', async (_what, space) => {
    org.getPublicInfo.mockResolvedValue(space);
    expect(await joined(SPACE)).toEqual({ ...into, followed: null });
    expect(org.follow).not.toHaveBeenCalled();
  });

  it('a space that cannot be read at that moment: they are in, and nobody is followed', async () => {
    org.getPublicInfo.mockRejectedValue(new Error('down'));
    expect(await joined(SPACE)).toEqual({ ...into, followed: false });
    expect(org.follow).not.toHaveBeenCalled();
  });
});

describe('a link that does not confirm', () => {
  it('no link yet, or one that is no use: keeps the email and the page', async () => {
    authWorker();
    const theirs = browser();
    await join(PIECE, theirs);
    const kept = { email: person.email, redirect: PIECE };
    const at = `${SPACE}/verify-email?redirect=${encodeURIComponent(PIECE)}`;
    expect(await open(verify, at, theirs)).toEqual({
      status: 'pending',
      ...kept,
    });
    expect(await open(verify, `${at}&token=old`, theirs)).toEqual({
      status: 'error',
      why: 'expired',
      ...kept,
    });
    expect(org.follow).not.toHaveBeenCalled();
  });

  it.each([
    ['too many asked', async () => new Response('{}', { status: 429 })],
    ['the worker failed', async () => new Response('{}', { status: 500 })],
    ['it was not reached', () => Promise.reject(new Error('down'))],
  ])('%s: says it failed, not that the link is old', async (_why, answer) => {
    vi.stubGlobal('fetch', vi.fn(answer));
    expect(
      await open(verify, `${SPACE}/verify-email?token=good`, browser())
    ).toEqual({ status: 'error', why: 'failed', email: null, redirect: null });
  });
});

describe('somebody signed in who opens sign in or sign up', () => {
  it.each([
    ['login', login],
    ['register', register],
  ])('%s: goes to the page asked for, or the Library', async (name, page) => {
    const at = `${SPACE}/${name}`;
    const plan = '/pricing?tierId=7f1c&billingInterval=year';
    const to = `${at}?redirect=${encodeURIComponent(plan)}`;
    expect(await open(page, to, browser(), { id: 'sam' })).toBe(plan);
    expect(await open(page, at, browser(), { id: 'sam' })).toBe('/library');
    // Signed out, the page has it for its form.
    expect(await open(page, to, browser())).toEqual({ redirect: plan });
  });
});

describe('an address that is not a page of this space', () => {
  it.each([
    'https://elsewhere.example/x',
    '//elsewhere.example/x',
    '/\\elsewhere.example/x',
    '/\t/elsewhere.example/x',
    '/.//elsewhere.example/x',
    'javascript:alert(1)',
    '/login?redirect=/login',
  ])('%j is dropped at every step', async (bad) => {
    const auth = authWorker();
    const carried = `redirect=${encodeURIComponent(bad)}`;
    expect(await join(bad, browser())).toBe('/verify-email');
    expect(auth.asked[0]?.from).toBe(`${SPACE}/verify-email`);
    expect(
      await open(verify, `${SPACE}/verify-email?${carried}`, browser())
    ).toMatchObject({ redirect: null });
    // Written into the link by hand.
    const link = `${SPACE}/verify-email?token=good&${carried}`;
    expect(await open(verify, link, browser())).toMatchObject({ next: '/' });
    expect(await open(verify, link, browser())).toMatchObject({
      next: '/login',
    });
    for (const [name, page] of [
      ['login', login],
      ['register', register],
    ] as const) {
      const at = `${SPACE}/${name}?${carried}`;
      expect(await open(page, at, browser(), { id: 'sam' })).toBe('/library');
      expect(await open(page, at, browser())).toEqual({ redirect: null });
    }
  });
});
