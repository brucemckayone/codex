/**
 * No unit test asks anybody but this machine.
 *
 * WHY. `$app/environment` is mocked with `dev: false` (`./mocks`), and with
 * that the real `$lib/server/api` picks the LIVE workers' addresses. On
 * 2026-12-26 a test that used it for a proof sent some forty requests there
 * before anybody saw it. So what stands under every test is a `fetch` that
 * refuses. A test that puts its own `fetch` in its place goes on as before.
 */
const HERE = new Set(['localhost', '127.0.0.1', '[::1]', 'lvh.me']);

/** Every space has a name of its own before `lvh.me`, which is this machine. */
const isHere = (host: string): boolean =>
  HERE.has(host) || host.endsWith('.lvh.me');

type Asked = Parameters<typeof fetch>[0];

/** Null: no address of the web (`data:`, `blob:`), or none that can be read, which `fetch` itself says best. */
function addressOf(asked: Asked): URL | null {
  const said = asked instanceof Request ? asked.url : String(asked);
  const base = globalThis.location?.href;
  const url = URL.parse(said) ?? (base ? URL.parse(said, base) : null);
  return url && /^https?:$/.test(url.protocol) ? url : null;
}

/** `ask`, for this machine alone. What it refuses never leaves. */
export const onlyThisMac =
  (ask: typeof fetch): typeof fetch =>
  async (asked, init) => {
    const url = addressOf(asked);
    if (url && !isHere(url.hostname)) {
      // Without its query: that may hold what nobody should read in a log.
      throw new Error(
        `A test asked ${url.origin}${url.pathname}. Tests ask this machine only: put your own fetch there, or mock the module that asks.`
      );
    }
    return ask(asked, init);
  };
