import { describeThrown } from '@codex/service-errors';
import type {
  EmailFrom,
  EmailMessage,
  EmailProvider,
  SendFailure,
  SendResult,
} from '../providers/types';
import type { CloudflareRoute } from './cloudflare-route';

/** Tries at one service, and the first wait between two of them. */
const TRIES = 3;
const FIRST_WAIT_MS = 1000;

/**
 * Keeps two emails with the same subject apart in Gmail. Without it Gmail puts
 * them in one conversation and folds away what repeats, so the second new
 * password looks like an empty email.
 */
const OWN_ID_HEADER = 'X-Entity-Ref-ID';

type Say = (message: string, metadata?: Record<string, unknown>) => void;

export interface EmailDeliveryConfig {
  /** Sends everything Cloudflare does not, and is the reserve for the rest. */
  standing: EmailProvider;
  cloudflare?: CloudflareRoute;
  obs: { info: Say; warn: Say; error: Say };
  wait?: (ms: number) => Promise<void>;
}

export interface Delivery {
  result: SendResult;
  /** The service whose answer `result` is. */
  service: string;
}

/** What the log says beside each try. Never an address. */
type LogContext = Record<string, string>;

/** A sender that doesn't say why it failed: tried again, as an outage is. */
const UNSAID: SendFailure = { kind: 'outage', code: 'unsaid' };

function isDone(result: SendResult): boolean {
  // `skipped` is a choice, not a failure.
  return result.success || result.skipped !== undefined;
}

/** A moment later the same service may answer otherwise. */
function isWorthRepeating({ kind }: SendFailure): boolean {
  return kind === 'busy' || kind === 'outage';
}

/**
 * Another service may send it after this answer.
 *
 * For all but `outage` that is because the email was certainly not taken. In
 * an outage it may have been, and two emails with the same link are the
 * smaller harm: otherwise nobody can join or get a new password for as long
 * as it lasts. After `unclear` we do not know even that much, and after
 * `address` no service will do better.
 */
function mayUseReserve({ kind }: SendFailure): boolean {
  return kind !== 'address' && kind !== 'unclear';
}

/**
 * Hands one email to a mail service, and decides what follows a refusal.
 *
 * Resend is the standing service. Where Cloudflare sends, Resend is the
 * reserve, so that no limit or outage of a new service keeps anybody out.
 * The table of answers: docs/notifications/sending.md.
 */
export class EmailDelivery {
  private readonly wait: (ms: number) => Promise<void>;

  constructor(private readonly config: EmailDeliveryConfig) {
    this.wait =
      config.wait ?? ((ms) => new Promise((done) => setTimeout(done, ms)));
  }

  /**
   * Never throws: a refusal by every service is a result that says so.
   *
   * `key` is random and names this one email. It goes along as a header too,
   * the same at every try: Resend refuses a key it knows with other content.
   */
  async deliver(
    content: EmailMessage,
    from: EmailFrom,
    key: string,
    context: LogContext
  ): Promise<Delivery> {
    const { standing, cloudflare, obs } = this.config;
    const message: EmailMessage = {
      ...content,
      headers: { ...content.headers, [OWN_ID_HEADER]: key },
    };
    const goesFirst = cloudflare?.sendsTo(message.to)
      ? cloudflare.provider
      : standing;

    const result = await this.tryAt(goesFirst, message, from, key, context);
    const first = { result, service: goesFirst.name };
    if (isDone(result)) return first;

    const failure = result.failure ?? UNSAID;
    if (goesFirst === standing || !mayUseReserve(failure)) {
      this.logGivenUp([first], context);
      return first;
    }

    obs.error('Email goes through the reserve', {
      ...context,
      refusedBy: goesFirst.name,
      code: failure.code,
      kind: failure.kind,
      reserve: standing.name,
    });
    const second = {
      result: await this.tryAt(standing, message, from, key, context),
      service: standing.name,
    };
    if (isDone(second.result)) return second;

    this.logGivenUp([first, second], context);
    return {
      ...second,
      result: { ...second.result, error: said([first, second]) },
    };
  }

  private async tryAt(
    provider: EmailProvider,
    message: EmailMessage,
    from: EmailFrom,
    key: string,
    context: LogContext
  ): Promise<SendResult> {
    for (let attempt = 1; ; attempt++) {
      const result = await ask(provider, message, from, key);
      if (isDone(result)) {
        this.config.obs.info('Email sent successfully', {
          ...context,
          service: provider.name,
          success: result.success,
          attempt,
          retried: attempt > 1,
        });
        return result;
      }

      const failure = result.failure ?? UNSAID;
      const again = attempt < TRIES && isWorthRepeating(failure);
      this.config.obs.warn('Email refused', {
        ...context,
        service: provider.name,
        code: failure.code,
        kind: failure.kind,
        attempt,
        again,
        reason: result.error,
      });
      if (!again) return result;
      await this.wait(FIRST_WAIT_MS * 2 ** (attempt - 1));
    }
  }

  private logGivenUp(refusals: Delivery[], context: LogContext): void {
    this.config.obs.error('Failed to send email', {
      ...context,
      success: false,
      services: refusals.map(({ service }) => service).join(', '),
      codes: refusals
        .map(({ result }) => (result.failure ?? UNSAID).code)
        .join(', '),
      errorMessage: said(refusals),
    });
  }
}

/** A sender returns its refusals. One that throws all the same is heard too. */
async function ask(
  provider: EmailProvider,
  message: EmailMessage,
  from: EmailFrom,
  key: string
): Promise<SendResult> {
  try {
    return await provider.send(message, from, key);
  } catch (error) {
    return { success: false, error: describeThrown(error) };
  }
}

function said(refusals: Delivery[]): string {
  const words = ({ result }: Delivery) => result.error || 'No reason given';
  const [only, ...more] = refusals;
  if (only && more.length === 0) return words(only);
  return refusals.map((one) => `${one.service}: ${words(one)}`).join('; ');
}
