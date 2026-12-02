import { createHash } from "node:crypto";
import { and, eq, isNotNull } from "drizzle-orm";
import { toCalendarEvent } from "@/domain/calendarEvent";
import { db } from "@/server/db";
import { account, calendarEvents, googleSync, tasks } from "@/server/db/schema";
import { getSettings } from "@/server/scheduler/settings";
import { appUrl } from "@/server/telegram/api";
import { accessTokenFor, calendar, GoogleError, googleAccountOf, hasCalendarScope } from "./api";

const CALENDAR_NAME = "AboutIAmI";
/** Calls to Google per run; the rest waits for the next run. */
const MAX_CHANGES = 60;
const NO_ACCESS = "Немає доступу до Google Календаря. Підключи Google ще раз і дозволь календар.";

const fingerprint = (event: unknown) => createHash("sha1").update(JSON.stringify(event)).digest("hex");
const gone = (error: unknown) => error instanceof GoogleError && (error.status === 404 || error.status === 410);

async function mirror(userId: string): Promise<{ changed: number }> {
  const google = await googleAccountOf(userId);
  if (!google) return { changed: 0 };
  const [state] = await db.select().from(googleSync).where(eq(googleSync.userId, userId));
  if (state && !state.enabled) return { changed: 0 };
  if (!hasCalendarScope(google.scope)) throw new GoogleError(NO_ACCESS, 403);

  const [token, settings] = await Promise.all([accessTokenFor(userId), getSettings(userId)]);
  let calendarId = state?.calendarId ?? null;
  if (!calendarId) {
    const created = await calendar<{ id: string }>(token, "POST", "/calendars", { summary: CALENDAR_NAME, timeZone: settings.timezone });
    calendarId = created!.id;
    await db
      .insert(googleSync)
      .values({ userId, calendarId })
      .onConflictDoUpdate({ target: googleSync.userId, set: { calendarId } });
  }
  const events = `/calendars/${encodeURIComponent(calendarId)}/events`;

  const [rows, links] = await Promise.all([
    db.select().from(tasks).where(and(eq(tasks.userId, userId), isNotNull(tasks.plannedDate))),
    db.select().from(calendarEvents).where(eq(calendarEvents.userId, userId)),
  ]);
  const linkOf = new Map(links.map((l) => [l.taskId, l]));
  const wanted = new Set<string>();
  let changed = 0;

  for (const task of rows) {
    const event = toCalendarEvent(task, settings.timezone, appUrl("/plan"));
    if (!event) continue;
    wanted.add(task.id);
    const hash = fingerprint(event);
    const link = linkOf.get(task.id);
    if (link?.hash === hash) continue;
    if (changed >= MAX_CHANGES) continue;
    changed++;
    let eventId = link?.eventId;
    if (eventId) {
      try {
        await calendar(token, "PUT", `${events}/${eventId}`, event);
      } catch (error) {
        // Removed by hand in Google: put it back as a new event.
        if (!gone(error)) throw error;
        eventId = undefined;
      }
    }
    if (!eventId) eventId = (await calendar<{ id: string }>(token, "POST", events, event))!.id;
    await db
      .insert(calendarEvents)
      .values({ taskId: task.id, userId, eventId, hash })
      .onConflictDoUpdate({ target: calendarEvents.taskId, set: { eventId, hash, syncedAt: new Date() } });
  }

  // Tasks that were deleted or lost their day take their events with them.
  for (const link of links) {
    if (wanted.has(link.taskId) || changed >= MAX_CHANGES) continue;
    changed++;
    await calendar(token, "DELETE", `${events}/${link.eventId}`).catch((error) => {
      if (!gone(error)) throw error;
    });
    await db.delete(calendarEvents).where(eq(calendarEvents.taskId, link.taskId));
  }
  return { changed };
}

/** One run at a time per user; a request that arrives meanwhile triggers one more run afterwards. */
const running = new Map<string, { again: boolean }>();

/**
 * Brings the person's Google calendar in line with their tasks. Safe to call often:
 * unchanged tasks cost nothing, and it does nothing for people without Google.
 */
export async function syncCalendar(userId: string): Promise<void> {
  const current = running.get(userId);
  if (current) {
    current.again = true;
    return;
  }
  const slot = { again: false };
  running.set(userId, slot);
  try {
    do {
      slot.again = false;
      try {
        const { changed } = await mirror(userId);
        if (changed > 0 || (await hasState(userId))) {
          await db.update(googleSync).set({ lastSyncedAt: new Date(), lastError: null }).where(eq(googleSync.userId, userId));
        }
      } catch (error) {
        const message = error instanceof GoogleError ? error.message : "Не вдалося синхронізувати з Google Календарем.";
        if (!(error instanceof GoogleError)) console.error("calendar sync failed", error);
        await db
          .insert(googleSync)
          .values({ userId, lastError: message })
          .onConflictDoUpdate({ target: googleSync.userId, set: { lastError: message } });
        // The calendar was deleted in Google: forget it, the next run makes a new one.
        if (gone(error)) {
          await db.update(googleSync).set({ calendarId: null }).where(eq(googleSync.userId, userId));
          await db.delete(calendarEvents).where(eq(calendarEvents.userId, userId));
        }
      }
    } while (slot.again);
  } finally {
    running.delete(userId);
  }
}

async function hasState(userId: string): Promise<boolean> {
  const [row] = await db.select({ id: googleSync.userId }).from(googleSync).where(eq(googleSync.userId, userId));
  return Boolean(row);
}

/** Safety net from the scheduler: everyone with Google connected. */
export async function syncAllCalendars(): Promise<void> {
  const users = await db.selectDistinct({ userId: account.userId }).from(account).where(eq(account.providerId, "google"));
  for (const { userId } of users) await syncCalendar(userId);
}

/** What Settings shows about the calendar mirror. */
export async function calendarStatus(userId: string) {
  const google = await googleAccountOf(userId);
  const [state] = await db.select().from(googleSync).where(eq(googleSync.userId, userId));
  return {
    connected: Boolean(google),
    calendarAllowed: google ? hasCalendarScope(google.scope) : false,
    enabled: state?.enabled ?? true,
    lastSyncedAt: state?.lastSyncedAt ?? null,
    lastError: state?.lastError ?? null,
  };
}

export async function setCalendarEnabled(userId: string, enabled: boolean): Promise<void> {
  await db.insert(googleSync).values({ userId, enabled }).onConflictDoUpdate({ target: googleSync.userId, set: { enabled } });
}
