import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { appUrl, tg } from "@/server/telegram/api";
import { visibleCommands } from "@/server/telegram/commands";

/**
 * Points the bot at this deployment: webhook, command menu and the Mini App
 * button. Called by scripts/deploy.sh with the webhook secret.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  const given = Buffer.from(req.headers.get("x-setup-secret") ?? "");
  if (!secret || given.length !== secret.length || !timingSafeEqual(given, Buffer.from(secret))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await tg("setWebhook", {
    url: appUrl("/api/telegram/webhook"),
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
  });
  await tg("setMyCommands", {
    commands: visibleCommands().map((c) => ({ command: c.command, description: c.description })),
  });
  await tg("setChatMenuButton", {
    menu_button: { type: "web_app", text: "Застосунок", web_app: { url: appUrl("/sign-in") } },
  });
  const info = await tg<{ url: string; pending_update_count: number; last_error_message?: string }>(
    "getWebhookInfo",
  );
  return NextResponse.json({ webhook: info.url, pending: info.pending_update_count, lastError: info.last_error_message });
}
