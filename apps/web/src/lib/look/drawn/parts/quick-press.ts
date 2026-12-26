/**
 * TWO QUICK PRESSES on something that goes away as it is pressed: a link in
 * the Menu, "Save" in a card's menu, a sheet's Close. The second fell on what
 * it had covered, and they went somewhere they had not chosen. So just after a
 * press in something raised, a press beside it is nobody's.
 *
 * What is still up takes every press there is in it: two choices in a filter,
 * however quick. And a press made by our own code is never a second one (a
 * download is a link pressed so).
 */
const RAISED = '[role="dialog"], [role="menu"]';

/** Two taps meant as one are closer than this; nobody finds something new to press as fast. */
const QUICK_MS = 350;

type Press = Pick<Event, 'target' | 'isTrusted' | 'timeStamp'>;

/** Says of each press, in the order they come, whether it is a second one that fell through. */
export function fellThrough(): (press: Press) => boolean {
  let box: Element | null = null;
  let at = 0;
  return ({ target, isTrusted, timeStamp }) => {
    if (!isTrusted || !(target instanceof Element)) return false;
    // The time it was pressed, not the time it is heard: a busy phone is late.
    if (box && timeStamp - at < QUICK_MS && !box.contains(target)) return true;
    box = target.closest(RAISED);
    at = timeStamp;
    return false;
  };
}
