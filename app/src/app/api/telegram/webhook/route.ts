import { timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { handleUpdate, type Update } from "@/server/telegram/handleUpdate";

function secretMatches(given: string | null): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Telegram delivers bot updates here (set up by POST /api/telegram/setup). */
export async function POST(req: NextRequest) {
  if (!secretMatches(req.headers.get("x-telegram-bot-api-secret-token"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const update = (await req.json()) as Update;
  // Answer at once and work afterwards: a reply from the companion or a long audio
  // can take longer than Telegram waits, and a late answer makes it resend the update.
  after(async () => {
    try {
      await handleUpdate(update);
    } catch (error) {
      console.error("telegram update failed", error);
    }
  });
  return NextResponse.json({ ok: true });
}
