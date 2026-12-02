import { shiftISODate } from "./dates";

/** The part of a task that decides how it looks in a calendar. */
export interface CalendarTask {
  title: string;
  description: string | null;
  plannedDate: string | null;
  /** "HH:MM" or "HH:MM:SS". */
  plannedTime: string | null;
  durationMin: number | null;
  rrule: string | null;
  completedAt: unknown;
}

export interface CalendarEvent {
  summary: string;
  description?: string;
  start: { date: string } | { dateTime: string; timeZone: string };
  end: { date: string } | { dateTime: string; timeZone: string };
  recurrence?: string[];
}

const DEFAULT_MINUTES = 30;
const pad = (n: number) => String(n).padStart(2, "0");

/** Wall-clock arithmetic without time zones: "2026-12-01", "23:50" + 30 min -> "2026-12-02T00:20:00". */
function addMinutes(date: string, time: string, minutes: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const at = new Date(Date.UTC(y, m - 1, d, hh, mm + minutes));
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}T${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}:00`;
}

/**
 * A task as a calendar event, or null when it has no day and so no place in a calendar.
 * With a time it takes its duration (half an hour by default); without one it is an all-day event.
 */
export function toCalendarEvent(task: CalendarTask, timeZone: string, link?: string): CalendarEvent | null {
  if (!task.plannedDate) return null;
  const done = !task.rrule && Boolean(task.completedAt);
  const description = [task.description?.trim(), link].filter(Boolean).join("\n\n");
  const base = {
    summary: `${done ? "✓ " : ""}${task.title}`,
    ...(description && { description }),
  };
  if (task.plannedTime) {
    const time = task.plannedTime.slice(0, 5);
    return {
      ...base,
      start: { dateTime: `${task.plannedDate}T${time}:00`, timeZone },
      end: { dateTime: addMinutes(task.plannedDate, time, task.durationMin || DEFAULT_MINUTES), timeZone },
      ...(task.rrule && { recurrence: [`RRULE:${task.rrule}`] }),
    };
  }
  return {
    ...base,
    start: { date: task.plannedDate },
    end: { date: shiftISODate(task.plannedDate, 1) },
    // An all-day series must end on a date, not on a moment.
    ...(task.rrule && { recurrence: [`RRULE:${task.rrule.replace(/UNTIL=(\d{8})T\d{6}Z?/, "UNTIL=$1")}`] }),
  };
}
