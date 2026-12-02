import { RRule } from "rrule";

interface Schedulable {
  plannedDate: string | null;
  rrule: string | null;
}

/** rrule works in UTC; we treat calendar dates as UTC midnight to avoid TZ drift. */
function utcMidnight(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Does the task appear on this calendar date (YYYY-MM-DD)? */
export function occursOn(task: Schedulable, iso: string): boolean {
  if (!task.rrule) return task.plannedDate === iso;
  if (!task.plannedDate || iso < task.plannedDate) return false;
  const options = RRule.parseString(task.rrule.replace(/^RRULE:/, ""));
  const rule = new RRule({ ...options, dtstart: utcMidnight(task.plannedDate) });
  const day = utcMidnight(iso);
  return rule.between(day, day, true).length > 0;
}
