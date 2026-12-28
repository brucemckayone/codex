/**
 * Closing a space: its plans end, their unused days are paid back, and only
 * then is it gone (docs/payments/closing-a-space.md).
 *
 * `start` marks it as closing and writes the list of its plans in one
 * transaction; from then on nothing is joined or bought there. `carryOn` works
 * the list: at once for the owner who pressed the button, and hourly for what
 * is left (ecom-api's `space-closing-sweep.ts`). A plan that fails three times
 * is held, and support is told. The space closes when nothing is left.
 */
import type { AgreementService } from '@codex/agreements';
import {
  agreementProposals,
  courseSubscriptions,
  courses,
  creatorOrganizationAgreements,
  organizationMemberships,
  organizationOwnershipOffers,
  organizations,
  spaceClosingPlans,
  subscriptions,
  subscriptionTiers,
  users,
} from '@codex/database/schema';
import { type CheckoutReservations, stripeErrorCode } from '@codex/purchase';
import {
  BaseService,
  NotFoundError,
  type ServiceConfig,
} from '@codex/service-errors';
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  notExists,
  or,
  sql,
} from 'drizzle-orm';
import type Stripe from 'stripe';
import { SpaceNameMismatchError } from '../errors';
import {
  type ClosingForecast,
  type ClosingProgress,
  type ClosingTx,
  forecastClosing,
  listPlans,
  openPaymentPages,
  readProgress,
} from './space-closing-list';
import {
  type ClosingLedger,
  type ClosingLine,
  closePlan,
} from './space-closing-plan';
import {
  type ClosingMoney,
  closingDate,
  moneySentence,
} from './space-closing-words';

/** Tries before a plan is held for support: as a price move's. */
export const CLOSING_TRIES = 3;
/** Plans per run; anything left waits for the next. About ten calls each. */
export const PLANS_PER_RUN = 50;
/** Work after an answer is cut off at 30 s; a plan begun by then may finish. */
const AFTER_ANSWER_MS = 18_000;
/** Plans worked at once. Each takes about ten calls to Stripe. */
const AT_ONCE = 5;
/** Whoever works on a plan has it for so long; then it is taken up again. */
const LEASE_MS = 10 * 60 * 1000;
/** A plan that failed waits this long, so the next hourly run has it. */
const RETRY_AFTER_MS = 50 * 60 * 1000;
/** Why the agreements of a closed space ended. */
const CLOSED_REASON = 'The space was closed';

export interface SpaceClosingLetter {
  to: string;
  toName?: string;
  templateName: 'space-closing';
  category: 'transactional';
  userId: string;
  organizationId: string;
  data: {
    userName: string;
    orgName: string;
    planName: string;
    endedOn: string;
    moneySentence: string;
  };
}

export interface SpaceClosingConfig extends ServiceConfig {
  reservations: Pick<CheckoutReservations, 'giveUp'>;
  agreements: Pick<AgreementService, 'terminateAgreement'>;
  /** Sends the letter, after the response. It never fails. */
  mailer: (letter: SpaceClosingLetter) => void;
  /** The space is gone: its copies and cached lists go too. */
  onClosed: (space: { id: string; slug: string }) => void;
}

export interface ClosingState {
  state: 'open' | 'closing' | 'closed';
  progress: ClosingProgress;
}

/** A line with what its letter says, read before the letter is claimed. */
interface AddressedLine extends ClosingLine {
  periodEnd: Date;
  spaceName: string;
  planName: string;
  userId: string;
  userName: string | null;
  /** Null once the account is deleted: nobody is told. */
  email: string | null;
}

const sameName = (a: string, b: string): boolean => {
  const plain = (name: string) =>
    name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-GB');
  return plain(a) === plain(b);
};

export class SpaceClosingService extends BaseService {
  constructor(
    private readonly config: SpaceClosingConfig,
    private readonly stripe: Stripe
  ) {
    super(config);
  }

  /** What closing it would do. It changes nothing. */
  async forecast(organizationId: string): Promise<ClosingForecast> {
    try {
      return await forecastClosing(this.db, organizationId, new Date());
    } catch (error) {
      this.handleError(error, 'SpaceClosingService.forecast');
    }
  }

  async read(organizationId: string): Promise<ClosingState> {
    try {
      const [space] = await this.db
        .select({
          closingAt: organizations.closingAt,
          deletedAt: organizations.deletedAt,
        })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1);
      if (!space) throw new NotFoundError('Space not found');
      return {
        state: space.deletedAt
          ? 'closed'
          : space.closingAt
            ? 'closing'
            : 'open',
        progress: await readProgress(this.db, organizationId),
      };
    } catch (error) {
      this.handleError(error, 'SpaceClosingService.read');
    }
  }

  /**
   * Mark the space as closing and write its list, in one step. The row is
   * locked against a new plan's foreign key, so a plan is either on the list
   * or recorded after it (`closedBeforePlan`). One that is closing already
   * goes on with the list it has.
   */
  async start(input: {
    organizationId: string;
    ownerId: string;
    typedName: string;
  }): Promise<ClosingProgress> {
    const { organizationId, ownerId } = input;
    try {
      await this.db.transaction(async (tx) => {
        const [space] = await tx
          .select({
            name: organizations.name,
            closingAt: organizations.closingAt,
          })
          .from(organizations)
          .where(
            and(
              eq(organizations.id, organizationId),
              isNull(organizations.deletedAt)
            )
          )
          .for('update');
        if (!space) throw new NotFoundError('Space not found');
        if (!sameName(input.typedName, space.name)) {
          throw new SpaceNameMismatchError();
        }
        if (space.closingAt) return;
        await tx
          .update(organizations)
          .set({ closingAt: new Date(), closingByUserId: ownerId })
          .where(eq(organizations.id, organizationId));
        await listPlans(tx, organizationId);
      });
      const progress = await readProgress(this.db, organizationId);
      this.obs.info('A space is closing', { organizationId, ...progress });
      return progress;
    } catch (error) {
      this.handleError(error, 'SpaceClosingService.start');
    }
  }

  /**
   * Work the lists that are open, oldest first: one space's, or everybody's.
   * Starts no plan after `budgetMs`, and closes each space whose list is done.
   */
  async carryOn(options: {
    organizationId?: string;
    limit: number;
    budgetMs: number;
  }): Promise<{ done: number; failed: number; closed: number }> {
    const until = Date.now() + options.budgetMs;
    const result = { done: 0, failed: 0, closed: 0 };
    await this.holdStopped();
    for (const id of await this.closingSpaces(options.organizationId)) {
      await this.shutPaymentPages(id);
    }

    let left = options.limit;
    while (left > 0 && Date.now() < until) {
      const lines = await this.claim(
        Math.min(AT_ONCE, left),
        options.organizationId
      );
      if (lines.length === 0) break;
      left -= lines.length;
      const worked = await Promise.all(lines.map((line) => this.work(line)));
      for (const isDone of worked) {
        if (isDone) result.done += 1;
        else result.failed += 1;
      }
    }

    for (const id of await this.closingSpaces(options.organizationId, 'done')) {
      try {
        if (await this.close(id)) result.closed += 1;
      } catch (error) {
        // The next run tries it again: nothing else is left to do for it.
        this.obs.error('A space with no plans left could not be closed', {
          errorId: crypto.randomUUID(),
          organizationId: id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return result;
  }

  /**
   * {@link carryOn} for one space, after the answer to whoever pressed. Never
   * throws: what it doesn't get to is the hourly job's.
   */
  async carryOnNow(organizationId: string): Promise<void> {
    try {
      await this.carryOn({
        organizationId,
        limit: PLANS_PER_RUN,
        budgetMs: AFTER_ANSWER_MS,
      });
    } catch (error) {
      this.obs.error(
        'A closing space could not be worked on after its answer',
        {
          errorId: crypto.randomUUID(),
          organizationId,
          error: error instanceof Error ? error.message : String(error),
        }
      );
    }
  }

  /** Support has seen to the cause: its held plans are tried again. */
  async letGo(organizationId: string): Promise<number> {
    try {
      const freed = await this.db
        .update(spaceClosingPlans)
        .set({ heldReason: null, tries: 0, claimedUntil: null })
        .where(
          and(
            eq(spaceClosingPlans.organizationId, organizationId),
            ne(spaceClosingPlans.state, 'told'),
            isNotNull(spaceClosingPlans.heldReason)
          )
        )
        .returning();
      return freed.length;
    } catch (error) {
      this.handleError(error, 'SpaceClosingService.letGo');
    }
  }

  /** The spaces that are closing; `'done'`, those with nothing left to do. */
  private async closingSpaces(
    only?: string,
    which?: 'done'
  ): Promise<string[]> {
    const rows = await this.db
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        and(
          isNotNull(organizations.closingAt),
          isNull(organizations.deletedAt),
          only ? eq(organizations.id, only) : undefined,
          which === 'done'
            ? notExists(
                this.db
                  .select({ one: sql`1` })
                  .from(spaceClosingPlans)
                  .where(
                    and(
                      eq(spaceClosingPlans.organizationId, organizations.id),
                      ne(spaceClosingPlans.state, 'told')
                    )
                  )
              )
            : undefined
        )
      );
    return rows.map(({ id }) => id);
  }

  /** Best effort: what is paid on one all the same is paid back in full. */
  private async shutPaymentPages(organizationId: string): Promise<void> {
    for (const page of await openPaymentPages(this.db, organizationId)) {
      try {
        await this.config.reservations.giveUp(page);
      } catch (error) {
        this.obs.warn("A closing space's payment page could not be shut", {
          organizationId,
          checkoutId: page.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  /** Up to `limit` plans nobody is working on, for this run alone. */
  private async claim(
    limit: number,
    organizationId?: string
  ): Promise<AddressedLine[]> {
    const now = new Date();
    const ids = await this.db.transaction(async (tx) => {
      const free = await tx
        .select({ id: spaceClosingPlans.id })
        .from(spaceClosingPlans)
        .where(
          and(
            ne(spaceClosingPlans.state, 'told'),
            isNull(spaceClosingPlans.heldReason),
            lt(spaceClosingPlans.tries, CLOSING_TRIES),
            or(
              isNull(spaceClosingPlans.claimedUntil),
              lt(spaceClosingPlans.claimedUntil, now)
            ),
            organizationId
              ? eq(spaceClosingPlans.organizationId, organizationId)
              : undefined
          )
        )
        .orderBy(asc(spaceClosingPlans.createdAt), asc(spaceClosingPlans.id))
        .limit(limit)
        .for('update', { skipLocked: true });
      if (free.length === 0) return [];
      const claimed = free.map(({ id }) => id);
      await tx
        .update(spaceClosingPlans)
        .set({
          tries: sql`${spaceClosingPlans.tries} + 1`,
          claimedUntil: new Date(now.getTime() + LEASE_MS),
        })
        .where(inArray(spaceClosingPlans.id, claimed));
      return claimed;
    });
    return ids.length === 0 ? [] : this.addressed(ids);
  }

  private async addressed(ids: string[]): Promise<AddressedLine[]> {
    const rows = await this.db
      .select({
        id: spaceClosingPlans.id,
        organizationId: spaceClosingPlans.organizationId,
        state: spaceClosingPlans.state,
        endedAt: spaceClosingPlans.endedAt,
        wasSetToEnd: spaceClosingPlans.wasSetToEnd,
        setToEndByMember: spaceClosingPlans.setToEndByMember,
        offSaleAt: courses.offSaleAt,
        membershipEnd: subscriptions.currentPeriodEnd,
        portalPlanEnd: courseSubscriptions.currentPeriodEnd,
        stripeSubscriptionId: sql<string>`COALESCE(${subscriptions.stripeSubscriptionId}, ${courseSubscriptions.stripeSubscriptionId})`,
        planName: sql<string>`COALESCE(${subscriptionTiers.name}, ${courses.title})`,
        spaceName: organizations.name,
        userId: users.id,
        userName: users.name,
        email: sql<
          string | null
        >`CASE WHEN ${users.deletedAt} IS NULL THEN ${users.email} END`,
      })
      .from(spaceClosingPlans)
      .innerJoin(
        organizations,
        eq(organizations.id, spaceClosingPlans.organizationId)
      )
      .leftJoin(
        subscriptions,
        eq(subscriptions.id, spaceClosingPlans.subscriptionId)
      )
      .leftJoin(
        subscriptionTiers,
        eq(subscriptionTiers.id, subscriptions.tierId)
      )
      .leftJoin(
        courseSubscriptions,
        eq(courseSubscriptions.id, spaceClosingPlans.courseSubscriptionId)
      )
      .leftJoin(courses, eq(courses.id, courseSubscriptions.courseId))
      .innerJoin(
        users,
        or(
          eq(users.id, subscriptions.userId),
          eq(users.id, courseSubscriptions.userId)
        )
      )
      .where(inArray(spaceClosingPlans.id, ids));
    return rows.map(({ membershipEnd, portalPlanEnd, ...row }) => ({
      ...row,
      state: row.state as ClosingLine['state'],
      // One of the two is there: a line is of the one or of the other.
      periodEnd: membershipEnd ?? portalPlanEnd ?? new Date(),
    }));
  }

  /** One plan. A failure is this plan's alone. */
  private async work(line: AddressedLine): Promise<boolean> {
    try {
      await closePlan(
        {
          stripe: this.stripe,
          ledger: this.ledger(),
          environment: this.environment,
          obs: this.obs,
          tell: (_, paid) => this.tell(line, paid),
        },
        line
      );
      return true;
    } catch (error) {
      await this.failed(line, error);
      return false;
    }
  }

  private tell(
    line: AddressedLine,
    paid: Parameters<Parameters<typeof closePlan>[0]['tell']>[1]
  ): void {
    if (!line.email) return;
    this.config.mailer({
      to: line.email,
      toName: line.userName ?? undefined,
      templateName: 'space-closing',
      category: 'transactional',
      userId: line.userId,
      organizationId: line.organizationId,
      data: {
        userName: line.userName || 'there',
        orgName: line.spaceName,
        planName: line.planName,
        endedOn: closingDate(paid.endedAt),
        moneySentence: moneySentence(paid, line.periodEnd),
      },
    });
  }

  /** Each step moves a line on from where it stood, and only once. */
  private ledger(): ClosingLedger {
    const { db } = this;
    return {
      async ended(lineId, { at, setToEndByMember }) {
        await db
          .update(spaceClosingPlans)
          .set({ state: 'ended', endedAt: at, setToEndByMember })
          .where(
            and(
              eq(spaceClosingPlans.id, lineId),
              eq(spaceClosingPlans.state, 'listed')
            )
          );
      },
      async paidBack(lineId, paid) {
        await db
          .update(spaceClosingPlans)
          .set({ state: 'paid_back', ...paid })
          .where(
            and(
              eq(spaceClosingPlans.id, lineId),
              eq(spaceClosingPlans.state, 'ended')
            )
          );
      },
      async claimLetter(lineId) {
        const [told] = await db
          .update(spaceClosingPlans)
          .set({ state: 'told', claimedUntil: null })
          .where(
            and(
              eq(spaceClosingPlans.id, lineId),
              eq(spaceClosingPlans.state, 'paid_back')
            )
          )
          .returning();
        if (!told?.endedAt) return undefined;
        return {
          endedAt: told.endedAt,
          money: told.money as ClosingMoney,
          daysLeft: told.daysLeft,
          refundCents: told.refundCents,
          refundParts: told.refundParts,
        };
      },
    };
  }

  /** Written down for the next try, or held once it was the last. */
  private async failed(line: AddressedLine, error: unknown): Promise<void> {
    const errorId = crypto.randomUUID();
    const code = stripeErrorCode(error) ?? 'failed';
    const details = {
      errorId,
      organizationId: line.organizationId,
      closingPlanId: line.id,
      stripeSubscriptionId: line.stripeSubscriptionId,
      code,
      error: error instanceof Error ? error.message : String(error),
    };
    try {
      const [row] = await this.db
        .update(spaceClosingPlans)
        .set({
          claimedUntil: new Date(Date.now() + RETRY_AFTER_MS),
          lastErrorId: errorId,
          heldReason: sql`CASE WHEN ${spaceClosingPlans.tries} >= ${CLOSING_TRIES}::int THEN ${code.slice(0, 64)}::text END`,
        })
        .where(eq(spaceClosingPlans.id, line.id))
        .returning();
      if (row?.heldReason) this.alertHeld(details);
      else {
        this.obs.warn(
          'A plan of a closing space failed, and is tried again in an hour',
          details
        );
      }
    } catch (writeError) {
      // Its lease runs out by itself, and the try is counted already.
      this.obs.error(
        "A closing space's failed plan could not be written down",
        {
          ...details,
          writeError:
            writeError instanceof Error
              ? writeError.message
              : String(writeError),
        }
      );
    }
  }

  private alertHeld(details: Record<string, unknown>): void {
    this.obs.error(
      `Closing a space: a plan failed ${CLOSING_TRIES} times and is held; support must see to it and let it go`,
      details
    );
  }

  /** A last try that never came back, cut off with its worker. */
  private async holdStopped(): Promise<void> {
    const stopped = await this.db
      .update(spaceClosingPlans)
      .set({ heldReason: 'stopped' })
      .where(
        and(
          ne(spaceClosingPlans.state, 'told'),
          isNull(spaceClosingPlans.heldReason),
          gte(spaceClosingPlans.tries, CLOSING_TRIES),
          lt(spaceClosingPlans.claimedUntil, new Date())
        )
      )
      .returning();
    for (const { id, organizationId } of stopped) {
      this.alertHeld({
        errorId: crypto.randomUUID(),
        organizationId,
        closingPlanId: id,
        code: 'stopped',
      });
    }
  }

  /**
   * The space is gone, with all that was open in it. False when a plan turned
   * up on the way: it is on the list now, and the space waits for it.
   */
  private async close(organizationId: string): Promise<boolean> {
    await this.endAgreements(organizationId);
    const closed = await this.db.transaction(async (tx) => {
      // Not FOR UPDATE: somebody accepting an agreement holds its offer and
      // then needs this row for a foreign key.
      const [space] = await tx
        .select({ id: organizations.id, slug: organizations.slug })
        .from(organizations)
        .where(
          and(
            eq(organizations.id, organizationId),
            isNotNull(organizations.closingAt),
            isNull(organizations.deletedAt)
          )
        )
        .for('no key update');
      if (!space) return undefined;
      if ((await listPlans(tx, organizationId)) > 0) return undefined;
      await endWhatIsOpen(tx, organizationId, new Date());
      await tx
        .update(organizations)
        .set({ deletedAt: new Date() })
        .where(eq(organizations.id, organizationId));
      return space;
    });
    if (!closed) return false;
    this.obs.info('A space is closed', { organizationId });
    this.config.onClosed(closed);
    return true;
  }

  /**
   * Each creator's agreement ends as if the owner had ended it, with its
   * letter. The owner's own needs none, and one that fails here still ends
   * with the space.
   */
  private async endAgreements(organizationId: string): Promise<void> {
    const running = await this.db
      .select({
        id: creatorOrganizationAgreements.id,
        ownerId: organizations.closingByUserId,
      })
      .from(creatorOrganizationAgreements)
      .innerJoin(
        organizations,
        eq(organizations.id, creatorOrganizationAgreements.organizationId)
      )
      .where(
        and(
          eq(creatorOrganizationAgreements.organizationId, organizationId),
          eq(creatorOrganizationAgreements.status, 'active'),
          ne(
            creatorOrganizationAgreements.creatorId,
            organizations.closingByUserId
          )
        )
      );
    for (const { id, ownerId } of running) {
      if (!ownerId) continue;
      try {
        await this.config.agreements.terminateAgreement({
          agreementId: id,
          terminatedByUserId: ownerId,
          reason: CLOSED_REASON,
        });
      } catch (error) {
        this.obs.warn(
          'An agreement of a closed space ended without its letter',
          {
            organizationId,
            agreementId: id,
            error: error instanceof Error ? error.message : String(error),
          }
        );
      }
    }
  }
}

/** Agreements and their offers, invitations, and the offer of the space. */
async function endWhatIsOpen(
  tx: ClosingTx,
  organizationId: string,
  at: Date
): Promise<void> {
  // The offers first: accepting one locks it before the membership.
  await tx
    .update(agreementProposals)
    .set({ status: 'withdrawn', respondedAt: at, respondedByUserId: null })
    .where(
      and(
        eq(agreementProposals.organizationId, organizationId),
        eq(agreementProposals.status, 'open')
      )
    );
  await tx
    .update(creatorOrganizationAgreements)
    .set({
      status: 'terminated',
      terminatedAt: at,
      terminatedByUserId: null,
      terminationReason: CLOSED_REASON,
    })
    .where(
      and(
        eq(creatorOrganizationAgreements.organizationId, organizationId),
        eq(creatorOrganizationAgreements.status, 'active')
      )
    );
  await tx
    .update(organizationMemberships)
    .set({ status: 'inactive', updatedAt: at })
    .where(
      and(
        eq(organizationMemberships.organizationId, organizationId),
        eq(organizationMemberships.status, 'invited')
      )
    );
  await tx
    .update(organizationOwnershipOffers)
    .set({
      status: 'withdrawn',
      withdrawnReason: 'owner_cancelled',
      respondedAt: at,
    })
    .where(
      and(
        eq(organizationOwnershipOffers.organizationId, organizationId),
        eq(organizationOwnershipOffers.status, 'open')
      )
    );
}
