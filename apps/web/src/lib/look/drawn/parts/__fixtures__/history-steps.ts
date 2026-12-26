/**
 * `window.navigation` for a test: jsdom has none. Every step has a key of its
 * own, a new one is never given an old key, and the change is told while the
 * page they leave still stands, as a browser does.
 */
interface Step {
  key: string;
  url: string;
}

let given = 0;
const step = (path: string): Step => ({
  key: `k${++given}`,
  url: new URL(path, location.origin).href,
});

export class HistorySteps extends EventTarget {
  #steps: Step[] = [step(location.pathname)];
  #at = 0;

  get currentEntry(): Step {
    return this.#steps[this.#at];
  }

  #to(at: number, from: Step, navigationType: NavigationType) {
    this.#at = at;
    history.replaceState(null, '', this.currentEntry.url);
    this.dispatchEvent(
      Object.assign(new Event('currententrychange'), { from, navigationType })
    );
  }

  /** A link was pressed. */
  go(path: string) {
    const from = this.currentEntry;
    this.#steps = [...this.#steps.slice(0, this.#at + 1), step(path)];
    this.#to(this.#at + 1, from, 'push');
  }

  /** The same step, under another address. */
  replace(path: string) {
    const from = this.currentEntry;
    this.#steps[this.#at] = { ...step(path), key: from.key };
    this.#to(this.#at, from, 'replace');
  }

  back() {
    this.#to(this.#at - 1, this.currentEntry, 'traverse');
  }

  forward() {
    this.#to(this.#at + 1, this.currentEntry, 'traverse');
  }
}
