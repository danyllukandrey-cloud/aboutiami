/** Minimal Telegram Bot API client (https://core.telegram.org/bots/api). */

export function botToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  return token;
}

/** Overridable so tests can point the bot at a local fake of the Bot API. */
export const apiBase = () => process.env.TELEGRAM_API_BASE || "https://api.telegram.org";

export async function tg<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${apiBase()}/bot${botToken()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(params),
  });
  const body = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!body.ok) throw new Error(`Telegram ${method}: ${body.description ?? res.status}`);
  return body.result;
}

export function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/** Public app address; the Mini App opens it inside Telegram. */
export function appUrl(path = ""): string {
  return `${process.env.BETTER_AUTH_URL ?? "http://localhost:3060"}${path}`;
}

/** Today's date (YYYY-MM-DD) in the app's time zone. */
export function todayInAppZone(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: process.env.APP_TIMEZONE ?? "Europe/Kyiv" }).format(
    new Date(),
  );
}

export interface InlineButton {
  text: string;
  callback_data?: string;
  web_app?: { url: string };
  url?: string;
}
export type InlineKeyboard = { inline_keyboard: InlineButton[][] };

export const openAppKeyboard = (): InlineKeyboard => ({
  inline_keyboard: [[{ text: "Відкрити AboutIAmI", web_app: { url: appUrl("/sign-in") } }]],
});

/** Telegram refuses messages over 4096 characters; long text is cut at paragraph or line breaks. */
export function splitMessage(text: string, limit = 3500): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > limit) {
    const window = rest.slice(0, limit);
    const cut = Math.max(window.lastIndexOf("\n\n"), window.lastIndexOf("\n"), window.lastIndexOf(" "));
    const at = cut > limit / 2 ? cut : limit;
    parts.push(rest.slice(0, at).trimEnd());
    rest = rest.slice(at).trimStart();
  }
  parts.push(rest);
  return parts;
}
