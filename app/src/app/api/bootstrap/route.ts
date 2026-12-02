import { NextResponse, type NextRequest } from "next/server";
import { loadBootstrap } from "@/server/bootstrap";
import { getViewer } from "@/server/space";

export async function GET(req: NextRequest) {
  const viewer = await getViewer(req.headers);
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const data = await loadBootstrap(viewer.spaceId);
  return NextResponse.json({ ...data, user: { ...data.user, guest: viewer.guest, admin: viewer.admin }, demo: viewer.demo });
}
