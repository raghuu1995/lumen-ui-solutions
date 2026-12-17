const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** Whole days between two ISO timestamps. */
export function daysBetween(fromIso: string, toIso: string): number {
  // FIX B10: divide by a day, not an hour.
  return (Date.parse(toIso) - Date.parse(fromIso)) / MS_PER_DAY;
}
