import { sql } from "drizzle-orm";
import { NextResponse, connection } from "next/server";
import { db } from "@/server/db";

/** Liveness + database reachability, used by the container healthcheck. */
export async function GET() {
  await connection();
  try {
    await db.execute(sql`select 1`);
    return NextResponse.json({ status: "ok" });
  } catch {
    return NextResponse.json({ status: "db_unreachable" }, { status: 503 });
  }
}
