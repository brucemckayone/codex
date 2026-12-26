/**
 * A file that is no picture, sent through the whole of `multipartProcedure()`:
 * the person gets words they can act on, the log gets the field and the type.
 * The mapper logs no 400, so without the line here the cause is nowhere.
 */
import type { HonoEnv } from '@codex/shared-types';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../auth-middleware', () => ({
  createSessionMiddleware:
    () => async (_c: unknown, next: () => Promise<void>) => {
      await next();
      return undefined;
    },
}));

vi.mock('@codex/database', () => ({
  createDbClient: vi.fn(),
  schema: {},
}));

vi.mock('@codex/security', () => ({
  workerAuth: vi.fn(),
  RATE_LIMIT_PRESETS: {
    api: {
      store: 'binding',
      maxRequests: 100,
      periodSeconds: 60,
      bindingName: 'RATE_LIMIT_API',
      keyPrefix: 'rl:api:',
    },
  },
  rateLimit: () => async (_c: unknown, next: () => Promise<void>) => {
    await next();
    return undefined;
  },
  combineSubjects: () => () => null,
  sessionSubject: () => () => null,
  trustedIpSubject: () => () => null,
}));

vi.mock('../service-registry', () => ({
  createServiceRegistry: () => ({
    registry: {},
    cleanup: async () => {},
  }),
}));

import { multipartProcedure } from '../multipart-procedure';

const warn = vi.fn();
const handler = vi.fn(async () => ({ ok: true }));

async function send(file: File | null): Promise<Response> {
  const app = new Hono<HonoEnv>();
  app.use('*', async (c, next) => {
    c.set('obs', { warn, error: vi.fn(), info: vi.fn() } as never);
    await next();
  });
  app.post(
    '/',
    multipartProcedure({
      policy: { auth: 'none' },
      files: {
        cover: {
          required: true,
          maxSize: 1024,
          allowedMimeTypes: ['image/png', 'image/jpeg'],
        },
      },
      handler,
    })
  );
  const body = new FormData();
  if (file) body.append('cover', file);
  return app.fetch(
    new Request('https://api.example.com/', { method: 'POST', body }),
    {} as HonoEnv['Bindings'],
    {
      waitUntil: vi.fn(),
      passThroughOnException: vi.fn(),
      props: {},
    } as unknown as ExecutionContext
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('multipartProcedure() · a file that is no picture', () => {
  it('answers in plain words and logs the field and the type once', async () => {
    const response = await send(
      new File(['not a picture'], 'cover.png', { type: 'image/png' })
    );

    expect(response.status).toBe(400);
    const { error } = (await response.json()) as {
      error: { code: string; message: string };
    };
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.message).toBe(
      'This file is not a picture that can be read. Save it again as PNG or JPEG, and choose it once more.'
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'Upload refused: not a readable picture',
      {
        field: 'cover',
        declaredType: 'image/png',
        reason: 'bytes-do-not-match-type',
      }
    );
    expect(handler).not.toHaveBeenCalled();
  });

  it('writes no such line for a refusal of another kind', async () => {
    const response = await send(null);

    expect(response.status).toBe(400);
    expect(warn).not.toHaveBeenCalled();
  });
});
