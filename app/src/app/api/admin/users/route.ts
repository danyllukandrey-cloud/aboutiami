import { NextResponse, type NextRequest } from "next/server";
import { getAdminId, listUsers } from "@/server/admin";

/** The people in the app, for the admin page. */
export async function GET(req: NextRequest) {
  const adminId = await getAdminId(req.headers);
  if (!adminId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json({ me: adminId, users: await listUsers() });
}
