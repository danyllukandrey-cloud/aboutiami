import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/server/auth";
import { botToken, tg } from "@/server/telegram/api";
import { verifyInitData } from "@/server/telegram/initData";
import { createLinkToken, linkTelegram, telegramOf, unlinkTelegram } from "@/server/telegram/link";

let botName: string | null = null;
async function botUsername(): Promise<string> {
  botName ??= (await tg<{ username: string }>("getMe")).username;
  return botName;
}

/** Link status plus a fresh one-tap connect link for Settings. */
export async function GET(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.TELEGRAM_BOT_TOKEN) return NextResponse.json({ enabled: false });
  const linked = await telegramOf(userId);
  let bot: string;
  try {
    bot = await botUsername();
  } catch {
    return NextResponse.json({ enabled: false });
  }
  return NextResponse.json({
    enabled: true,
    bot,
    linked,
    connectUrl: linked ? null : `https://t.me/${bot}?start=${await createLinkToken(userId)}`,
  });
}

/** Called from the Mini App after a normal sign-in: remembers this Telegram account. */
export async function POST(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { initData } = (await req.json().catch(() => ({}))) as { initData?: string };
  const tgUser = initData ? verifyInitData(initData, botToken()) : null;
  if (!tgUser) return NextResponse.json({ error: "Invalid Telegram data" }, { status: 400 });
  await linkTelegram(userId, tgUser);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
  }
  await unlinkTelegram(userId);
  return NextResponse.json({ ok: true });
}
