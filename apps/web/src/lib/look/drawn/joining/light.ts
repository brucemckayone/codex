/**
 * How much of the morning there is before they are in: 0 is night, a half is
 * as light as it gets with the sun still down. Each field that fills brings a
 * little, from how much is in it.
 */
const BEGINS: Readonly<Record<string, number>> = {
  '/(auth)/verify-email': 0.44,
  '/(auth)/reset-password': 0.2,
};
const MOST = 0.5;

/** A few letters count, and many hardly more: it says nothing of how long a password is. */
const filled = (letters: number) => 1 - Math.exp(-letters / 5);

export function lightOf(
  route: string | null,
  letters: readonly number[],
  writing: boolean
): number {
  const share = letters.length
    ? letters.reduce((sum, n) => sum + filled(n), 0) / letters.length
    : 0;
  return Math.min(
    MOST,
    (BEGINS[route ?? ''] ?? 0) + (writing ? 0.05 : 0) + share * 0.42
  );
}
