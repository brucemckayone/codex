/**
 * A read that a page is drawn from but does not wait for: its value once it
 * is in, and undefined until then. What was in stays while a newer one is on
 * its way. Where a part of the page is nothing without its read, that part
 * is an `Awaits` and not this.
 *
 * Call it while the page is made. The read must never reject.
 */
export function landed<T extends object>(read: () => T | Promise<T>) {
  let come = $state.raw<T | undefined>(undefined);
  $effect(() => {
    const value = read();
    if (!(value instanceof Promise)) return;
    let live = true;
    void value.then((got) => {
      if (live) come = got;
    });
    return () => {
      live = false;
    };
  });
  return {
    get now(): T | undefined {
      const value = read();
      return value instanceof Promise ? come : value;
    },
  };
}
