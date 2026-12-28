import type { CloudflareEmailBinding } from '@codex/shared-types';
import { CloudflareProvider } from '../providers/cloudflare-provider';
import type { EmailProvider } from '../providers/types';

/** Cloudflare beside the standing service, and whose emails it sends. */
export interface CloudflareRoute {
  provider: EmailProvider;
  sendsTo(address: string): boolean;
}

/** The worker's settings about it. */
export interface CloudflareEmailSettings {
  EMAIL?: CloudflareEmailBinding;
  EMAIL_SERVICE?: string;
  EMAIL_TRY_CLOUDFLARE?: string;
}

const plain = (address: string) => address.trim().toLowerCase();

/**
 * Whose emails Cloudflare sends: everybody's once `EMAIL_SERVICE` is
 * `cloudflare`, and until then only those to the addresses it is tried with.
 * Any other word there leaves Resend sending, so a slip of the pen is safe.
 */
export function cloudflareRoute(
  settings: CloudflareEmailSettings
): CloudflareRoute {
  const everybody = settings.EMAIL_SERVICE === 'cloudflare';
  const triedWith = new Set(
    (settings.EMAIL_TRY_CLOUDFLARE ?? '')
      .split(/[\s,;]+/)
      .map(plain)
      .filter(Boolean)
  );
  return {
    provider: new CloudflareProvider(settings.EMAIL),
    sendsTo: (address) => everybody || triedWith.has(plain(address)),
  };
}
