"use client";

import { useEffect } from "react";
import { initTelegramWebApp } from "@/lib/telegram";

/** No UI: when opened as a Telegram Mini App, wires up Telegram's SDK. */
export function TelegramBridge() {
  useEffect(() => {
    initTelegramWebApp();
  }, []);
  return null;
}
