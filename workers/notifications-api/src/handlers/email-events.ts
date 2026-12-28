import { createDbClient } from '@codex/database';
import { EmailOutcomeService } from '@codex/notifications';
import { ObservabilityClient } from '@codex/observability';
import type { Bindings } from '@codex/shared-types';
import { cloudflareEmailEventSchema } from '@codex/validation';

/**
 * Cloudflare's news of emails it took and did not deliver, by a queue.
 *
 * The queue and its subscription are made in the dashboard, and the worker is
 * told of the queue in wrangler.jsonc when Cloudflare sends to everybody:
 * docs/notifications/sending.md.
 */
export async function handleEmailEvents(
  batch: MessageBatch<unknown>,
  env: Bindings,
  outcomes?: Pick<EmailOutcomeService, 'note'>
): Promise<void> {
  const environment = env.ENVIRONMENT ?? 'development';
  const obs = new ObservabilityClient('notifications-api', environment);
  const service =
    outcomes ??
    new EmailOutcomeService({ db: createDbClient(env), environment });

  for (const message of batch.messages) {
    const event = cloudflareEmailEventSchema.safeParse(message.body);
    if (!event.success) {
      // Asking again would bring the same words. Their paths, not their values.
      obs.warn('An email event we do not read', {
        queueMessageId: message.id,
        paths: event.error.issues.map(({ path }) => path.join('.')).join(', '),
      });
      message.ack();
      continue;
    }
    try {
      await service.note(event.data);
      message.ack();
    } catch (error) {
      obs.error('An email event could not be noted', {
        queueMessageId: message.id,
        error: error instanceof Error ? error.message : String(error),
      });
      message.retry();
    }
  }
}
