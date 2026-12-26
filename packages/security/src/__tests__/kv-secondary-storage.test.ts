/**
 * What is logged about a session names no session: the kind of key and what
 * was being done, and neither the key nor a part of it. And a refusal is never
 * thrown, so it stops nothing else.
 */
import type { Logger } from '@codex/observability';
import { describe, expect, it, vi } from 'vitest';
import { createKVSecondaryStorage } from '../kv-secondary-storage';

/** As long as BetterAuth makes them. */
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz012345';
const PARTS = [TOKEN.slice(0, 4), TOKEN.slice(-4)];

function storageOver(kv: object) {
  const obs = { warn: vi.fn() };
  const storage = createKVSecondaryStorage(
    kv as KVNamespace,
    obs as unknown as Logger
  );
  const logged = () => obs.warn.mock.calls;
  return { storage, logged };
}
const refuse = async () => {
  throw new Error('KV failed: 429 Too Many Requests');
};

describe('what is logged about a session', () => {
  it.each([
    'get',
    'set',
    'delete',
  ] as const)('names no session when KV refuses to %s', async (what) => {
    const { storage, logged } = storageOver({
      get: refuse,
      put: refuse,
      delete: refuse,
    });
    for (const key of [TOKEN, 'active-sessions-u1', 'something-else']) {
      const asked =
        what === 'set' ? storage.set(key, '{}', 60) : storage[what](key);
      expect((await asked) ?? null).toBeNull();
    }

    const error = 'KV failed: 429 Too Many Requests';
    expect(logged().map(([, said]) => said)).toEqual([
      expect.objectContaining({ kind: 'session', error }),
      expect.objectContaining({ kind: 'active-sessions', error }),
      expect.objectContaining({ kind: 'other', error }),
    ]);
    for (const [message] of logged()) {
      expect(message.toLowerCase()).toContain(what);
    }
    for (const part of [...PARTS, 'u1', 'something-else']) {
      expect(JSON.stringify(logged())).not.toContain(part);
    }
  });

  it('nor when what was kept cannot be read', async () => {
    const { storage, logged } = storageOver({ get: async () => TOKEN });
    expect(await storage.get(TOKEN)).toBeNull();
    expect(logged()).toHaveLength(1);
    for (const part of PARTS) {
      expect(JSON.stringify(logged())).not.toContain(part);
    }
  });
});
