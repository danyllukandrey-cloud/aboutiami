import { eq } from "drizzle-orm";
import type { LocalNow } from "@/domain/schedule";
import { db } from "@/server/db";
import { userSettings } from "@/server/db/schema";

export interface Settings {
  remindersEnabled: boolean;
  timezone: string;
  morningAt: string;
  eveningAt: string;
  /** The person's main focus right now, or null. */
  focus: string | null;
  /** False until the first conversation with the companion is finished or skipped. */
  onboarded: boolean;
}

export const defaultSettings: Settings = {
  remindersEnabled: true,
  timezone: process.env.APP_TIMEZONE ?? "Europe/Kyiv",
  morningAt: "08:30",
  eveningAt: "21:00",
  focus: null,
  onboarded: false,
};

type Reader = Pick<typeof db, "select">;

export async function getSettings(userId: string, reader: Reader = db): Promise<Settings> {
  const [row] = await reader.select().from(userSettings).where(eq(userSettings.userId, userId));
  if (!row) return defaultSettings;
  return {
    remindersEnabled: row.remindersEnabled,
    timezone: row.timezone,
    morningAt: row.morningAt,
    eveningAt: row.eveningAt,
    focus: row.focus,
    onboarded: row.onboardedAt !== null,
  };
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The user's wall clock at a given instant. */
export function localNow(timezone: string, at = new Date()): LocalNow {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}
