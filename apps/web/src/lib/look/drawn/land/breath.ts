/**
 * Lets the browser see to whoever is at the page, and then goes on. Between
 * two pieces of work for a drawing, so that they are two short stops and not
 * one long one.
 */
export const breath = (): Promise<void> =>
  new Promise((done) => setTimeout(done, 0));
