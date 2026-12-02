import { eq, inArray, sql } from "drizzle-orm";
import { auth } from "./auth";
import { db } from "./db";
import {
  areas,
  calendarEvents,
  chatTurns,
  commandLog,
  completions,
  daySummaries,
  followups,
  goals,
  googleSync,
  lists,
  notes,
  notificationLog,
  resources,
  tasks,
  user,
  userSettings,
  worldEntries,
} from "./db/schema";
import { demoIdOf } from "./demo/id";
import { accessTokenFor, calendar, googleAccountOf } from "./google/api";

/** Who may open the admin page: usernames from ADMIN_USERNAMES (comma-separated), "admin" by default. */
const adminNames = () =>
  (process.env.ADMIN_USERNAMES ?? "admin")
    .split(",")
    .map((n) => n.trim().toLowerCase())
    .filter(Boolean);

export const isAdminName = (username: string | null | undefined) => Boolean(username && adminNames().includes(username.toLowerCase()));

/** The signed-in admin's user id, or null for anyone else. */
export async function getAdminId(headers: Headers): Promise<string | null> {
  const result = await auth.api.getSession({ headers });
  return result && isAdminName(result.user.username) ? result.user.id : null;
}

export interface AdminUser {
  id: string;
  name: string;
  /** Null for guests: their address is a placeholder. */
  email: string | null;
  username: string | null;
  guest: boolean;
  admin: boolean;
  createdAt: string;
  lastSeenAt: string | null;
  onboarded: boolean;
  focus: string | null;
  telegram: string | null;
  password: boolean;
  google: { calendar: boolean; tasks: boolean; lastSyncedAt: string | null; lastError: string | null } | null;
  counts: { areas: number; lists: number; goals: number; tasks: number; notes: number; fromGoogleTasks: number; inCalendar: number };
}

type Row = Record<string, unknown>;
const count = (v: unknown) => Number(v ?? 0);
const date = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

/** Everyone who has an account or a guest session, newest first. Demo sandboxes are not people. */
export async function listUsers(): Promise<AdminUser[]> {
  const result = await db.execute(sql`
    select u.id, u.name, u.email, u.username, u.is_anonymous, u.created_at,
      (select max(s.updated_at) from session s where s.user_id = u.id) as last_seen,
      us.onboarded_at, us.focus,
      t.username as tg_username, t.first_name as tg_name,
      exists (select 1 from account a where a.user_id = u.id and a.provider_id = 'credential') as has_password,
      (select a.scope from account a where a.user_id = u.id and a.provider_id = 'google' limit 1) as google_scope,
      exists (select 1 from account a where a.user_id = u.id and a.provider_id = 'google') as has_google,
      gs.last_synced_at, gs.last_error,
      (select count(*) from areas x where x.user_id = u.id) as areas,
      (select count(*) from lists x where x.user_id = u.id) as lists,
      (select count(*) from goals x where x.user_id = u.id) as goals,
      (select count(*) from tasks x where x.user_id = u.id) as tasks,
      (select count(*) from notes x where x.user_id = u.id) as notes,
      (select count(*) from tasks x where x.user_id = u.id and x.source = 'google_tasks') as from_google_tasks,
      (select count(*) from calendar_events x where x.user_id = u.id) as in_calendar
    from "user" u
    left join user_settings us on us.user_id = u.id
    left join telegram_accounts t on t.user_id = u.id
    left join google_sync gs on gs.user_id = u.id
    where u.id not like 'demo\\_%'
    order by u.created_at desc
    limit 300`);
  return (result.rows as Row[]).map((r) => {
    const guest = Boolean(r.is_anonymous);
    const scope = String(r.google_scope ?? "");
    return {
      id: String(r.id),
      name: String(r.name),
      email: guest ? null : String(r.email),
      username: (r.username as string | null) ?? null,
      guest,
      admin: isAdminName(r.username as string | null),
      createdAt: date(r.created_at)!,
      lastSeenAt: date(r.last_seen),
      onboarded: Boolean(r.onboarded_at),
      focus: (r.focus as string | null) ?? null,
      telegram: r.tg_username ? `@${r.tg_username}` : ((r.tg_name as string | null) ?? null),
      password: Boolean(r.has_password),
      google: r.has_google
        ? {
            calendar: scope.includes("calendar"),
            tasks: scope.includes("tasks"),
            lastSyncedAt: date(r.last_synced_at),
            lastError: (r.last_error as string | null) ?? null,
          }
        : null,
      counts: {
        areas: count(r.areas),
        lists: count(r.lists),
        goals: count(r.goals),
        tasks: count(r.tasks),
        notes: count(r.notes),
        fromGoogleTasks: count(r.from_google_tasks),
        inCalendar: count(r.in_calendar),
      },
    };
  });
}

const revokeUrl = () => process.env.GOOGLE_REVOKE_URL || "https://oauth2.googleapis.com/revoke";

/**
 * Removes the app's own calendar from the person's Google, so a fresh start does not leave a second "AboutIAmI" behind.
 * Best effort: returns what could not be done instead of failing the whole operation.
 */
async function removeGoogleCalendar(userId: string): Promise<string | null> {
  const [state] = await db.select().from(googleSync).where(eq(googleSync.userId, userId));
  if (!state?.calendarId) return null;
  try {
    const token = await accessTokenFor(userId);
    await calendar(token, "DELETE", `/calendars/${encodeURIComponent(state.calendarId)}`);
    return null;
  } catch (error) {
    return `Календар «AboutIAmI» у Google лишився (${error instanceof Error ? error.message : "помилка"}): видали його вручну.`;
  }
}

/** Takes back the access the person gave the app in Google; the next sign-in asks for it again. */
async function revokeGoogle(userId: string): Promise<string | null> {
  const row = await googleAccountOf(userId);
  const token = row?.refreshToken ?? row?.accessToken;
  if (!token) return null;
  try {
    const res = await fetch(revokeUrl(), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
    });
    return res.ok ? null : `Доступ у Google не відкликано (${res.status}): його можна прибрати в налаштуваннях Google-акаунта.`;
  } catch {
    return "Доступ у Google не відкликано: Google не відповів.";
  }
}

/** Everything a person has made, by table. Logins and the Telegram and Google links are not here. */
const DATA = [
  completions,
  tasks,
  lists,
  goals,
  areas,
  notes,
  worldEntries,
  resources,
  commandLog,
  followups,
  notificationLog,
  daySummaries,
  chatTurns,
  calendarEvents,
  googleSync,
  userSettings,
];

/**
 * Back to a newcomer: all data and settings are gone, the first conversation starts again.
 * The person stays signed in, and Telegram and Google stay connected.
 */
export async function resetUser(userId: string): Promise<{ notes: string[] }> {
  const note = await removeGoogleCalendar(userId);
  await db.transaction(async (tx) => {
    for (const table of DATA) await tx.execute(sql`delete from ${table} where user_id = ${userId}`);
    await tx.delete(user).where(eq(user.id, demoIdOf(userId)));
  });
  return { notes: note ? [note] : [] };
}

/** Removes the person entirely: data, sessions, logins, the Telegram link, and the access given in Google. */
export async function deleteUser(userId: string): Promise<{ notes: string[] }> {
  const notes = [await removeGoogleCalendar(userId), await revokeGoogle(userId)].filter((n): n is string => Boolean(n));
  // Every table that belongs to a user goes with it (on delete cascade).
  await db.delete(user).where(inArray(user.id, [userId, demoIdOf(userId)]));
  return { notes };
}
