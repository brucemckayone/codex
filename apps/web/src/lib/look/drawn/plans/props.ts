import type { Change } from '$lib/pricing/change.svelte';
import type { createCheckout } from '$lib/pricing/checkout.svelte';
import type { Keep } from '$lib/pricing/keep.svelte';
import type { BillingInterval } from '$lib/pricing/offer';
import type { Standing } from '$lib/pricing/standing.svelte';

/** Everything on the page that asks the server for something, once. */
export interface Till {
  standing: Standing;
  keep: Keep;
  change: Change;
  checkout: ReturnType<typeof createCheckout>;
  /** The billing the prices are shown by. */
  by: BillingInterval;
}
