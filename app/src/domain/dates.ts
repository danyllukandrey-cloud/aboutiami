import { addDays, format, parseISO } from "date-fns";

/** Local calendar date as YYYY-MM-DD. */
export function toISODate(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

export function shiftISODate(iso: string, days: number): string {
  return toISODate(addDays(parseISO(iso), days));
}

/** Inclusive range check on YYYY-MM-DD strings (they sort lexicographically). */
export function inRange(iso: string, from: string, to: string): boolean {
  return iso >= from && iso <= to;
}
