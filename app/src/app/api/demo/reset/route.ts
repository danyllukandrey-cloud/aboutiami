import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/server/auth";
import { resetDemoSpace } from "@/server/space";

/** Puts the demo sandbox back to its starting state. */
export async function POST(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Same guard as for commands: a JSON content type cannot come from another site's form.
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
  }
  await resetDemoSpace(userId);
  return NextResponse.json({ ok: true });
}
