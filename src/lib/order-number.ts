function pad2(n: number) {
  return String(n).padStart(2, "0")
}

/**
 * Human-friendly order number in the format NN·DD·MM·YYYY, where NN is the
 * order's 1-based position among all orders created that day.
 *
 * e.g. the 1st order placed on 22 July 2026 → "0122072026".
 */
export function formatOrderNumber(
  createdAt: Date | string,
  seq: number,
): string {
  const d = new Date(createdAt)
  return `${pad2(seq)}${pad2(d.getDate())}${pad2(d.getMonth() + 1)}${d.getFullYear()}`
}
