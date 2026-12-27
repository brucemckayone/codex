/**
 * A `ResizeObserver` for tests, as the browser has it: it tells of what it
 * begins to watch, and somebody who asks again for what it watches already is
 * not answered. `told` says when it tells, for jsdom lays nothing out.
 */
export const watcher = (told: (tell: () => void) => void = () => {}) =>
  class {
    readonly #on = new Set<Element>();
    readonly #tell: () => void;
    constructor(tell: () => void) {
      this.#tell = tell;
    }
    observe(el: Element): void {
      if (this.#on.has(el)) return;
      this.#on.add(el);
      told(this.#tell);
    }
    unobserve(el: Element): void {
      this.#on.delete(el);
    }
    disconnect(): void {
      this.#on.clear();
    }
  };
