/** What is said when something done to a whole portal didn't end well. */
import type { PortalState } from '@codex/shared-types';
import * as m from '$paraglide/messages';
import type { Trouble } from './publish-work.svelte';

export function troubleWords(trouble: Trouble, state: PortalState): string {
  const isPublish = trouble.act === 'publish';
  switch (trouble.why) {
    case 'unsent':
      return m.portal_maker_out_trouble_unsent();
    case 'unknown':
      return isPublish
        ? m.portal_maker_out_trouble_unknown_publish()
        : m.portal_maker_out_trouble_unknown();
    case 'moved':
      return m.portal_maker_out_trouble_moved();
    case 'taken-off':
      return m.portal_maker_out_trouble_taken_off();
    case 'put-back':
      return m.portal_maker_out_trouble_put_back();
    case 'checkout':
      return m.portal_maker_out_trouble_checkout();
    case 'needs':
      // That is nothing it needs: it is over by itself.
      return trouble.needs.every((need) => need === 'plan_checkout')
        ? m.portal_maker_out_trouble_busy()
        : m.portal_maker_out_trouble_needs();
    case 'refused':
      if (trouble.message) return trouble.message;
      if (!isPublish) return m.portal_maker_out_trouble();
      return state === 'draft'
        ? m.portal_maker_out_trouble_publish_first()
        : m.portal_maker_out_trouble_publish();
  }
}
