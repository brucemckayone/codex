/** What did not work, from the answer's status and fields, and how light it is. */
import { describe, expect, it } from 'vitest';
import { lightOf } from './light';
import { joinRefusal, signInRefusal } from './wrong';

const refused = {
  error: 'User already exists. Use another email.',
  errors: undefined,
};

describe('what did not work', () => {
  it('signing in: each answer has its own', () => {
    expect(
      [401, 403, 429, 500, 502, 400].map((s) => signInRefusal(s, refused))
    ).toEqual(['pair', 'unconfirmed', 'many', 'later', 'later', 'later']);
  });

  it('joining: an address that is here already is refused as any other is', () => {
    const known = [409, 422].map((s) => joinRefusal(s, refused));
    const other = [400, 403].map((s) => joinRefusal(s, { errors: {} }));
    expect(new Set([...known, ...other])).toEqual(new Set(['refused']));
    expect(joinRefusal(429, refused)).toBe('many');
    expect(joinRefusal(500, refused)).toBe('later');
  });

  it('a field that was refused says so itself, and nothing sent says nothing', () => {
    const fields = { errors: { email: 'Invalid email' } };
    expect(signInRefusal(400, fields)).toBeNull();
    expect(joinRefusal(400, fields)).toBeNull();
    expect(signInRefusal(200, null)).toBeNull();
    expect(joinRefusal(200, null)).toBeNull();
  });
});

describe('the light', () => {
  const SIGN_IN = '/(auth)/login';
  it('comes as the form fills, and is never day before they are in', () => {
    const night = lightOf(SIGN_IN, [0, 0], false);
    const half = lightOf(SIGN_IN, [16, 0], true);
    const full = lightOf(SIGN_IN, [300, 300], true);
    expect(night).toBe(0);
    expect(half).toBeGreaterThan(night);
    expect(full).toBeGreaterThan(half);
    expect(full).toBeLessThanOrEqual(0.5);
    expect(lightOf('/(auth)/verify-email', [300], true)).toBe(0.5);
  });

  it('does not tell a long password from a longer one', () => {
    const [twelve, thirty] = [12, 30].map((n) =>
      lightOf(SIGN_IN, [16, n], false)
    );
    expect(Math.abs((twelve ?? 0) - (thirty ?? 0))).toBeLessThan(0.02);
  });
});
