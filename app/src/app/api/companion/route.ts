import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getUserId } from "@/server/auth";
import { runCompanion } from "@/server/companion/run";
import { availableProviders, CompanionError, providerLabel } from "@/server/companion/shared";
import { getViewer } from "@/server/space";

const body = z.object({
  message: z.string().trim().min(1).max(4000),
  provider: z.enum(["anthropic", "openai"]).optional(),
  history: z
    .array(z.object({ role: z.enum(["me", "ai"]), text: z.string().max(8000) }))
    .max(40)
    .default([]),
});

/** Which AI providers are configured (first is the default). */
export async function GET(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ providers: availableProviders().map((id) => ({ id, label: providerLabel[id] })) });
}

/** Chat with the companion: POST { message, history, provider? } -> { reply, provider, actions }. */
export async function POST(req: NextRequest) {
  const viewer = await getViewer(req.headers);
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
  }
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Некоректний запит" }, { status: 422 });

  try {
    const { message, history, provider } = parsed.data;
    return NextResponse.json(await runCompanion(viewer.spaceId, message, history, provider, "app", { billTo: viewer.id }));
  } catch (error) {
    if (error instanceof CompanionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("companion failed", error);
    return NextResponse.json({ error: "Щось пішло не так. Спробуй ще раз." }, { status: 500 });
  }
}
