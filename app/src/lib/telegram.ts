"use client";

const KEY = "tg-init-data";

/**
 * Signed init data when the app runs as a Telegram Mini App, otherwise null.
 * Telegram passes it in the URL hash on first load; we keep it for the tab's lifetime.
 */
export function telegramInitData(): string | null {
  if (typeof window === "undefined") return null;
  const fromHash = new URLSearchParams(window.location.hash.slice(1)).get("tgWebAppData");
  try {
    if (fromHash) sessionStorage.setItem(KEY, fromHash);
    return fromHash ?? sessionStorage.getItem(KEY);
  } catch {
    return fromHash;
  }
}

interface TelegramWebApp {
  ready(): void;
  expand(): void;
}

/** Loads Telegram's Mini App SDK (only inside Telegram) and tells Telegram the app is ready. */
export function initTelegramWebApp() {
  if (!telegramInitData()) return;
  const done = () => {
    const app = (window as unknown as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp;
    app?.ready();
    app?.expand();
  };
  if (document.getElementById("tg-sdk")) return done();
  const script = document.createElement("script");
  script.id = "tg-sdk";
  script.src = "https://telegram.org/js/telegram-web-app.js";
  script.onload = done;
  document.head.appendChild(script);
}

/** Signs in through the linked Telegram account. Returns true on success. */
export async function signInWithTelegram(initData: string): Promise<boolean> {
  const res = await fetch("/api/auth/telegram/mini-app", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData }),
  });
  return res.ok;
}

/** Remembers this Telegram account for the signed-in user. */
export async function linkTelegram(initData: string): Promise<void> {
  await fetch("/api/telegram/link", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData }),
  });
}
