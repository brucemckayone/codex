/** Pence as the emails print them (GBP). */
export function formatPounds(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}
