import { describeThrown } from '@codex/service-errors';
import type { SendFailureKind, SendResult } from './types';

/** A service's words may repeat the address they are about. Our log must not. */
function withoutAddresses(words: string): string {
  return words.replace(/[^\s<>"'(),:;]+@[^\s<>"'(),:;]+/g, '[address]');
}

/** A service said no: what it means, its name for it, and its words. */
export function refused(
  kind: SendFailureKind,
  code: string,
  said: unknown
): SendResult {
  const words =
    typeof said === 'object' && said !== null && 'message' in said
      ? String(said.message)
      : describeThrown(said);
  return {
    success: false,
    error: withoutAddresses(words.includes(code) ? words : `${code}: ${words}`),
    failure: { kind, code },
  };
}
