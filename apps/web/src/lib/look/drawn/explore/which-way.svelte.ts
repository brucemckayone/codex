/**
 * "Which way today?", or tonight. The hour is London's at first, so the
 * server's page and the browser's first one say the same; then it is the hour
 * where this person is. Call it while the page is made.
 */
import * as m from '$paraglide/messages';

const isNight = (hour: number): boolean => hour >= 17 || hour < 4;

const homeHour = (): number =>
  Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: 'Europe/London',
    }).format(new Date())
  );

export function whichWay() {
  let night = $state(isNight(homeHour()));
  $effect(() => {
    night = isNight(new Date().getHours());
  });
  return {
    get words(): string {
      return night ? m.drawn_explore_tonight() : m.drawn_explore_today();
    },
  };
}
