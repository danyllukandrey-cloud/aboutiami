import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runTick } from "@/server/scheduler/tick";

/** Called every minute by the scheduler service (compose.prod.yaml) with the cron secret. */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = Buffer.from(req.headers.get("x-cron-secret") ?? "");
  if (!secret || given.length !== secret.length || !timingSafeEqual(given, Buffer.from(secret))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    return NextResponse.json(await runTick());
  } catch (error) {
    console.error("scheduler tick failed", error);
    return NextResponse.json({ error: "tick failed" }, { status: 500 });
  }
}
