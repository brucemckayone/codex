<!--
  The space's portals, in the portal maker. Today's list (`studio/journeys`)
  stays beside it until its last portal has moved.
-->
<script lang="ts">
  import type { PortalRow } from '@codex/shared-types';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import PortalList from '$lib/components/studio/portal-maker/list/PortalList.svelte';
  import { troubleWords } from '$lib/portal-maker/trouble-words';
  import {
    listPortals,
    readPortalEarnings,
    setPortalOnFront,
  } from '$lib/remote/portal-maker.remote';
  import { toast } from '$lib/components/ui/Toast/toast-store';
  import { queryErrorMessage } from '$lib/remote/query-result';
  import * as m from '$paraglide/messages';

  const { data } = $props();

  /** As many as one answer holds. */
  const AT_A_TIME = 50;
  const first = $derived(listPortals(1));
  const rest = $derived(
    Array.from({ length: Math.ceil((first.current?.total ?? 0) / AT_A_TIME) - 1 }, (_, i) =>
      listPortals(i + 2)
    )
  );
  const answers = $derived([first, ...rest]);
  // The filters count them, so a part of the list is not shown as all of it.
  const rows = $derived(
    answers.every((answer) => answer.current)
      ? answers.flatMap((answer) => answer.current?.portals ?? [])
      : null
  );
  const lost = $derived(answers.find((answer) => answer.error));
  const failed = $derived(
    rows ? null : queryErrorMessage(lost?.error, m.portal_maker_list_failed_body())
  );

  const money = $derived(readPortalEarnings('30d'));

  let busy = false;
  async function onfront({ id, state }: PortalRow, on: boolean): Promise<void> {
    if (busy) return;
    busy = true;
    const answer = await setPortalOnFront({ id, on }).catch(() => null);
    busy = false;
    if (answer?.ok) {
      toast.success(on ? m.portal_maker_front_on_done() : m.portal_maker_front_off_done());
    } else {
      toast.error(
        troubleWords(
          answer
            ? { act: 'front', why: 'refused', message: answer.message ?? '' }
            : { act: 'front', why: 'unknown' },
          state
        )
      );
    }
    // Read again after no answer too: the list says whether it was done.
    if (answer?.ok || !answer) for (const page of answers) void page.refresh();
  }

  const FILTERS = ['live', 'draft', 'off'] as const;
  const filter = $derived(
    FILTERS.find((one) => one === page.url.searchParams.get('show')) ?? 'all'
  );
</script>

<svelte:head>
  <title>{m.portal_maker_list_title()} | {data.org.name}</title>
</svelte:head>

<PortalList
  {rows}
  {failed}
  onagain={() => void lost?.refresh()}
  earnings={money.current ?? null}
  moneyFailed={!!money.error}
  {filter}
  onfilter={(next) =>
    void goto(next === 'all' ? '?' : `?show=${next}`, {
      replaceState: true,
      keepFocus: true,
      noScroll: true,
    })}
  onfront={(row, on) => void onfront(row, on)}
/>
