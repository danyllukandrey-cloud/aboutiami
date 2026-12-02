import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getUserId } from "@/server/auth";
import { googleConfigured } from "@/server/google/api";
import { calendarStatus, setCalendarEnabled, syncCalendar } from "@/server/google/sync";

/** Is Google sign-in set up, is this person connected, and how is the calendar mirror doing. */
export async function GET(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ available: googleConfigured(), ...(await calendarStatus(userId)) });
}

const body = z.object({ action: z.enum(["sync", "enable", "disable"]) });

export async function POST(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
  }
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Некоректний запит" }, { status: 422 });
  if (parsed.data.action !== "sync") await setCalendarEnabled(userId, parsed.data.action === "enable");
  if (parsed.data.action !== "disable") await syncCalendar(userId);
  return NextResponse.json({ available: googleConfigured(), ...(await calendarStatus(userId)) });
}
