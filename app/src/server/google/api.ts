import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { account } from "@/server/db/schema";

/** The app only touches a calendar it created itself: it never sees the person's other events. */
export const CALENDAR_SCOPE = process.env.GOOGLE_CALENDAR_SCOPE || "https://www.googleapis.com/auth/calendar.app.created";

/** Asked for only when the person presses "import": reading their Google Tasks, never changing them. */
export const TASKS_SCOPE = process.env.GOOGLE_TASKS_SCOPE || "https://www.googleapis.com/auth/tasks.readonly";

export const googleConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** Overridable so tests can point at a local fake of the Google APIs. */
const calendarBase = () => process.env.GOOGLE_API_BASE || "https://www.googleapis.com/calendar/v3";
const tasksBase = () => process.env.GOOGLE_TASKS_API_BASE || "https://tasks.googleapis.com/tasks/v1";
const tokenUrl = () => process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token";

export class GoogleError extends Error {
  constructor(
    message: string,
    public status: number,
    /** Google's machine-readable cause, when it gives one (e.g. ACCESS_TOKEN_SCOPE_INSUFFICIENT). */
    public reason?: string,
  ) {
    super(message);
  }
}

/** The Google account connected to this user (through Better Auth), or null. */
export async function googleAccountOf(userId: string) {
  const [row] = await db
    .select()
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "google")));
  return row ?? null;
}

export const hasCalendarScope = (scope: string | null) => Boolean(scope?.split(/[\s,]+/).includes(CALENDAR_SCOPE));

/** A valid access token for the user's Google account; refreshed and stored when it has run out. */
export async function accessTokenFor(userId: string): Promise<string> {
  const row = await googleAccountOf(userId);
  if (!row) throw new GoogleError("Google не підключено", 401);
  const fresh = row.accessToken && row.accessTokenExpiresAt && row.accessTokenExpiresAt.getTime() > Date.now() + 60_000;
  if (fresh) return row.accessToken!;
  if (!row.refreshToken) throw new GoogleError("Доступ до Google закінчився. Підключи Google ще раз.", 401);

  const res = await fetch(tokenUrl(), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      grant_type: "refresh_token",
      refresh_token: row.refreshToken,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !body.access_token) {
    // invalid_grant: the person revoked access, or the refresh token expired.
    throw new GoogleError("Доступ до Google закінчився. Підключи Google ще раз.", body.error === "invalid_grant" ? 401 : 502);
  }
  await db
    .update(account)
    .set({ accessToken: body.access_token, accessTokenExpiresAt: new Date(Date.now() + (body.expires_in ?? 3600) * 1000) })
    .where(eq(account.id, row.id));
  return body.access_token;
}

interface GoogleFailure {
  error?: { message?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] };
}

async function call<T>(label: string, url: string, token: string, method: string, body?: unknown): Promise<T | null> {
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body !== undefined && { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => null)) as GoogleFailure | null;
    const reason = detail?.error?.details?.find((d) => d.reason)?.reason ?? detail?.error?.errors?.[0]?.reason;
    throw new GoogleError(detail?.error?.message ?? `${label} ${res.status}`, res.status, reason);
  }
  return res.status === 204 ? null : ((await res.json().catch(() => null)) as T | null);
}

/** One call to the Calendar API. Returns the parsed body, or null for an empty one (DELETE). */
export const calendar = <T = unknown>(token: string, method: string, path: string, body?: unknown) =>
  call<T>("Google Calendar", `${calendarBase()}${path}`, token, method, body);

/** One read from the Tasks API. */
export const readTasks = <T = unknown>(token: string, path: string) => call<T>("Google Tasks", `${tasksBase()}${path}`, token, "GET");
