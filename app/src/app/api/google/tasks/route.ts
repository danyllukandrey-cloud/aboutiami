import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getUserId } from "@/server/auth";
import { GoogleError, googleConfigured, TASKS_SCOPE } from "@/server/google/api";
import { importGoogleTasks, previewGoogleTasks } from "@/server/google/tasks";

function failure(error: unknown) {
  if (error instanceof GoogleError) return NextResponse.json({ error: error.message }, { status: error.status >= 500 || error.status === 413 ? error.status : 502 });
  console.error("google tasks failed", error);
  return NextResponse.json({ error: "Не вдалося прочитати Google Tasks. Спробуй ще раз." }, { status: 500 });
}

/** The scope travels with the answer so the browser knows what to ask Google for. */
const needsPermission = () => NextResponse.json({ status: "needs-permission", scope: TASKS_SCOPE });

/** The person's Google Tasks lists, or a note that Google has to be asked for access first. */
export async function GET(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!googleConfigured()) return NextResponse.json({ status: "unavailable" });
  try {
    const preview = await previewGoogleTasks(userId);
    return preview.status === "ready" ? NextResponse.json(preview) : needsPermission();
  } catch (error) {
    return failure(error);
  }
}

const body = z.object({ listIds: z.array(z.string().min(1).max(200)).min(1).max(100) });

/** Copies the chosen lists and their open tasks into the app. */
export async function POST(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
  }
  if (!googleConfigured()) return NextResponse.json({ status: "unavailable" });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Обери хоча б один список." }, { status: 422 });
  try {
    const result = await importGoogleTasks(userId, parsed.data.listIds);
    return result.status === "done" ? NextResponse.json(result) : needsPermission();
  } catch (error) {
    return failure(error);
  }
}
