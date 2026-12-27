<!--
  @component What a year is like, ring by ring: the first night, a week, a
  month, a season, a year. One line goes round once for every week, from the
  end of the mark's own stroke. The drawings are files, inked in the page's
  own colour (`hookup/plans.tree.mjs` made them), and turn a little as they
  are passed; they say nothing the words do not.

  The first three each have one thing from the plan beside them: a recording,
  a film, a portal. The season and the year have none.
-->
<script lang="ts">
  import * as m from '$paraglide/messages';
  import FirstPiece from './FirstPiece.svelte';
  import type { PlanGives } from './holds';

  const { given, org }: { given: Promise<PlanGives | null>; org: { slug: string } } = $props();

  const TURNS = [
    { key: 'night', tree: 'month', head: m.drawn_plans_night, say: m.drawn_plans_night_say },
    { key: 'week', tree: 'month', head: m.drawn_plans_week, say: m.drawn_plans_week_say },
    { key: 'month', tree: 'month', head: m.drawn_plans_month, say: m.drawn_plans_month_say },
    { key: 'season', tree: 'season', head: m.drawn_plans_season, say: m.drawn_plans_season_say },
    { key: 'year', tree: 'year', head: m.drawn_plans_year, say: m.drawn_plans_year_say, more: m.drawn_plans_year_rings },
  ] as const;
</script>

<section class="pn-turns" aria-label={m.drawn_plans_turns()}>
  {#each TURNS as turn (turn.key)}
    <div class="pn-turn pn-turn--{turn.key}" class:in-dark={turn.key === 'night'}>
      <span class="pn-turn__t" aria-hidden="true"><i class="pn-tree" data-tree={turn.tree}></i></span>
      <div class="dr-wrap">
        <div>
          <h2>{turn.head()}</h2>
          <p class="pn-say">{turn.say()}</p>
          {#if 'more' in turn}<p>{turn.more()}</p>{/if}
        </div>
        {#if turn.key === 'night' || turn.key === 'week' || turn.key === 'month'}<FirstPiece {given} when={turn.key} {org} />{/if}
      </div>
    </div>
  {/each}
</section>
