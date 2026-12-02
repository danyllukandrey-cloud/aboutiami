import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/server/auth";
import { appUrl } from "@/server/telegram/api";
import { createEnterToken } from "@/server/telegram/link";

/**
 * A one-time address that opens the app in an ordinary browser as the person asking.
 * The Mini App uses it to send them out for Google sign-in, which Google refuses inside Telegram.
 */
export async function POST(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
  }
  return NextResponse.json({ url: appUrl(`/enter?token=${await createEnterToken(userId)}`) });
}
