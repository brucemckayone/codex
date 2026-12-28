/**
 * Whether a plan includes a portal, by what its row says. Only this makes it
 * "With membership": having no price does not. A row that does not say it is
 * not known to be in one. The front page is sent the answer alone (`onPlan`),
 * every other list the plans.
 */
export const comesWithAPlan = (row: {
  includedInTierIds?: readonly string[] | null;
  onPlan?: boolean;
}): boolean => row.onPlan ?? (row.includedInTierIds ?? []).length > 0;
