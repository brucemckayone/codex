import {
  R2_IMMUTABLE_OBJECT_CACHE_CONTROL,
  R2_OVERWRITTEN_OBJECT_CACHE_CONTROL,
} from '@codex/constants';
import { NotFoundError } from '@codex/service-errors';
import { describe, expect, it, vi } from 'vitest';

// The policy and the services are proven elsewhere; this is what goes out.
vi.mock('../service-registry', () => ({
  createServiceRegistry: async () => ({
    registry: {},
    cleanup: async () => {},
  }),
}));

import { Hono } from 'hono';
import { FileResult } from '../file-result';
import { procedure } from '../procedure';

const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0x7f]);
async function answer(handler: () => Promise<unknown>) {
  const app = new Hono();
  app.get('/', procedure({ policy: { auth: 'none' }, handler }) as never);
  return app.request('/', {}, { ENVIRONMENT: 'test' }, {
    waitUntil: () => {},
    passThroughOnException: () => {},
  } as never);
}

describe('a file as a route’s answer', () => {
  it.each([
    ['year', R2_IMMUTABLE_OBJECT_CACHE_CONTROL],
    ['hour', R2_OVERWRITTEN_OBJECT_CACHE_CONTROL],
  ] as const)('goes out as it is, to keep for a %s', async (keep, says) => {
    const res = await answer(
      async () =>
        new FileResult(bytes.slice().buffer, {
          contentType: 'image/jpeg',
          keep,
        })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/jpeg');
    expect(res.headers.get('Cache-Control')).toBe(says);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
  });

  it('an error in its place is the usual envelope, and nobody is told to keep it', async () => {
    const res = await answer(async () => {
      throw new NotFoundError('Picture not found');
    });
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBeNull();
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });
});
