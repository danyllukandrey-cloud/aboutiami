import { occursOn } from "./recurrence";

/** Local wall-clock moment of a user: calendar date and minutes since midnight. */
export interface LocalNow {
  date: string;
  minutes: number;
}

export interface ReminderSettings {
  remindersEnabled: boolean;
  /** Local HH:MM */
  morningAt: string;
  eveningAt: string;
}

export interface SchedulableTask {
  id: string;
  title: string;
  plannedDate: string | null;
  plannedTime: string | null;
  rrule: string | null;
}

export type Due =
  | { kind: "morning" | "evening"; key: string }
  | { kind: "task" | "nudge"; key: string; taskId: string };

/** A notification is sent only within this many minutes after its time; later it is stale. */
export const WINDOW_MIN = 30;
/** A second, softer touch for a timed task that is still not done. */
export const NUDGE_AFTER_MIN = 90;
/** No nudges or coach follow-ups at night. A task the user timed at night still reminds. */
export const QUIET_FROM = 22 * 60;
export const QUIET_TO = 8 * 60;

export const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const isQuiet = (minutes: number) => minutes >= QUIET_FROM || minutes < QUIET_TO;

const within = (now: number, at: number) => now >= at && now < at + WINDOW_MIN;

/**
 * What should be sent to a user right now. Pure: the caller records each key
 * as sent, so calling this every minute sends every notification once.
 * At most two touches per timed task: the reminder and one nudge.
 */
export function dueNotifications(
  now: LocalNow,
  settings: ReminderSettings,
  tasks: SchedulableTask[],
  isDone: (taskId: string) => boolean,
): Due[] {
  if (!settings.remindersEnabled) return [];
  const due: Due[] = [];

  if (within(now.minutes, toMinutes(settings.morningAt))) due.push({ kind: "morning", key: `morning:${now.date}` });
  if (within(now.minutes, toMinutes(settings.eveningAt))) due.push({ kind: "evening", key: `evening:${now.date}` });

  for (const task of tasks) {
    if (!task.plannedTime || !occursOn(task, now.date) || isDone(task.id)) continue;
    const at = toMinutes(task.plannedTime);
    // The time is part of the key: moving the task to a new time reminds again.
    const base = `task:${task.id}:${now.date}:${task.plannedTime.slice(0, 5).replace(":", "")}`;
    if (within(now.minutes, at)) due.push({ kind: "task", key: `${base}:1`, taskId: task.id });
    if (within(now.minutes, at + NUDGE_AFTER_MIN) && !isQuiet(now.minutes)) {
      due.push({ kind: "nudge", key: `${base}:2`, taskId: task.id });
    }
  }
  return due;
}

/** If a moment falls into quiet hours, how many minutes to wait until they end. */
export function minutesUntilQuietEnds(minutes: number): number {
  if (!isQuiet(minutes)) return 0;
  return minutes >= QUIET_FROM ? 24 * 60 - minutes + QUIET_TO : QUIET_TO - minutes;
}
