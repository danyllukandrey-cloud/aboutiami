import { NextResponse, type NextRequest } from "next/server";
import { CommandError } from "@/server/commands/define";
import { executeCommand } from "@/server/commands/execute";
import { getViewer } from "@/server/space";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/commands/[name]">) {
  const viewer = await getViewer(req.headers);
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Cookies are SameSite=None for the Telegram Mini App; requiring a JSON content type
  // forces a CORS preflight, so other sites cannot post commands with the user's cookie.
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
  }

  const { name } = await ctx.params;
  let input: unknown;
  try {
    input = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }

  try {
    const result = await executeCommand(name, input, { userId: viewer.spaceId, actor: "user" });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CommandError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(`command ${name} failed`, error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
