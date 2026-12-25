/** Where a portal turns. */
import type { DocStage } from '$lib/portals/sales/document';

/** The deepest stage before the light comes back, where a page is stillest; -1 when there is none. */
export function lowestOf(
  stages: readonly Pick<DocStage, 'depth' | 'dawn'>[]
): number {
  let low = -1;
  stages.forEach((stage, i) => {
    if (!stage.dawn && (low < 0 || stage.depth >= stages[low].depth)) low = i;
  });
  return low;
}
