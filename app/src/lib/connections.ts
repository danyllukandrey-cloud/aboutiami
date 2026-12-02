import { authClient } from "@/lib/auth-client";
import { telegramInitData } from "@/lib/telegram";

export interface TelegramStatus {
  enabled: boolean;
  bot?: string;
  linked?: { username: string | null; firstName: string | null } | null;
  connectUrl?: string | null;
}

export interface GoogleStatus {
  /** Google sign-in is set up on the server. */
  available: boolean;
  connected: boolean;
  calendarAllowed: boolean;
  enabled: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export async function fetchTelegramStatus(): Promise<TelegramStatus | null> {
  const res = await fetch("/api/telegram/link");
  return res.ok ? ((await res.json()) as TelegramStatus) : null;
}

export async function fetchGoogleStatus(): Promise<GoogleStatus | null> {
  const res = await fetch("/api/google");
  return res.ok ? ((await res.json()) as GoogleStatus) : null;
}

export async function googleAction(action: "sync" | "enable" | "disable"): Promise<GoogleStatus | null> {
  const res = await fetch("/api/google", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
  return res.ok ? ((await res.json()) as GoogleStatus) : null;
}

/** What became of the trip to Google: the page is leaving for it, it opened elsewhere, or it did not start. */
export type GoogleTrip = "redirecting" | "external" | "error";

interface TelegramWebApp {
  openLink?(url: string): void;
}

/**
 * Sends the person to Google. A guest signs in (and their work moves into the account);
 * someone with an account adds Google to it. Either way the calendar permission is asked for.
 * `scopes` adds permissions on top of that, for a feature the person has just asked for.
 *
 * Inside Telegram Google refuses to sign anyone in, so the same step opens in the phone's
 * browser through a one-time link that carries the person over as themselves.
 */
export async function connectGoogle(guest: boolean, backTo: string, scopes?: string[]): Promise<GoogleTrip> {
  if (telegramInitData()) {
    const res = await fetch("/api/telegram/browser-link", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const body = (await res.json().catch(() => null)) as { url?: string } | null;
    if (!res.ok || !body?.url) return "error";
    const url = new URL(body.url);
    url.searchParams.set("then", "google");
    url.searchParams.set("back", backTo);
    if (scopes?.length) url.searchParams.set("scopes", scopes.join(","));
    const app = (window as unknown as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp;
    if (app?.openLink) app.openLink(url.toString());
    else window.open(url.toString(), "_blank", "noopener");
    return "external";
  }
  const result = guest
    ? await authClient.signIn.social({ provider: "google", callbackURL: backTo, scopes })
    : await authClient.linkSocial({ provider: "google", callbackURL: backTo, scopes });
  return result?.error ? "error" : "redirecting";
}

export interface GoogleTaskList {
  id: string;
  title: string;
  /** Open tasks in the list. */
  total: number;
  /** Those of them that are not in the app yet. */
  fresh: number;
}

export type GoogleTasksAnswer =
  | { status: "ready"; lists: GoogleTaskList[] }
  | { status: "needs-permission"; scope: string }
  | { status: "done"; lists: number; tasks: number }
  | { status: "unavailable" }
  | { status: "error"; message: string };

async function tasksAnswer(res: Response): Promise<GoogleTasksAnswer> {
  const body = (await res.json().catch(() => null)) as (GoogleTasksAnswer & { error?: string }) | null;
  if (res.ok && body?.status) return body;
  return { status: "error", message: body?.error ?? "Не вдалося звернутися до Google Tasks. Спробуй ще раз." };
}

/** The person's Google Tasks lists, or what stands in the way of reading them. */
export async function fetchGoogleTasks(): Promise<GoogleTasksAnswer> {
  return tasksAnswer(await fetch("/api/google/tasks"));
}

export async function importGoogleTasks(listIds: string[]): Promise<GoogleTasksAnswer> {
  return tasksAnswer(
    await fetch("/api/google/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ listIds }) }),
  );
}
