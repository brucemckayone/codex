<!-- @component Under the greeting: where they stand here, in one quiet line, and one way on from it. -->
<script lang="ts">
  import type { ForYouStanding } from '$lib/for-you/types';
  import { formatPriceSaid, formatSentenceDate } from '$lib/utils/format';
  import * as m from '$paraglide/messages';

  const { standing, orgName }: { standing: ForYouStanding; orgName: string } = $props();

  interface Said {
    words: string;
    go?: { href: string; label: string };
  }

  const said = $derived.by((): Said => {
    const s = standing;
    if (s.kind === 'team') return { words: m.for_you_team_line() };
    if (s.kind === 'member') {
      if (s.ending) {
        return {
          words: s.periodEnd
            ? m.drawn_place_ending({ tier: s.tierName, date: formatSentenceDate(s.periodEnd) })
            : m.drawn_place_ending_plain({ tier: s.tierName }),
          go: { href: '/membership', label: m.drawn_place_keep() },
        };
      }
      const renews = s.periodEnd && !s.due ? ` ${m.drawn_place_renews({ date: formatSentenceDate(s.periodEnd) })}` : '';
      if (s.yearly) return { words: m.drawn_place_yearly({ tier: s.tierName }) + renews };
      const words = m.drawn_place_member({ tier: s.tierName }) + renews;
      // No offer of a year while a payment is due: the line above says that first.
      return s.saving && !s.due
        ? { words, go: { href: '/membership?change=year', label: m.drawn_place_year({ percent: String(s.saving.percent) }) } }
        : { words };
    }
    const words = s.following ? m.for_you_follows_kicker({ org: orgName }) : m.for_you_bought_kicker({ org: orgName });
    return {
      words: `${words}.`,
      go: s.offer
        ? { href: '/pricing', label: m.drawn_place_offer({ price: formatPriceSaid(s.offer.monthlyCents) }) }
        : undefined,
    };
  });
</script>

<p class="fy-place">{said.words}{#if said.go}{' '}<a href={said.go.href}>{said.go.label}</a>{/if}</p>
