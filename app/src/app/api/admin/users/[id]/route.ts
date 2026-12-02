import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { deleteUser, getAdminId, resetUser } from "@/server/admin";

const body = z.object({ action: z.enum(["reset", "delete"]) });

/**
 * reset: wipe the person's data so they start as a newcomer, keeping their logins and connections.
 * delete: remove the person entirely.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/admin/users/[id]">) {
  const adminId = await getAdminId(req.headers);
  if (!adminId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  // A JSON body forces a CORS preflight, so another site cannot trigger this with the admin's cookie.
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
  }
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Некоректний запит" }, { status: 422 });
  const { id } = await ctx.params;
  if (id.startsWith("demo_")) return NextResponse.json({ error: "Це демо-простір, а не людина." }, { status: 422 });
  if (parsed.data.action === "delete" && id === adminId) {
    return NextResponse.json({ error: "Себе видалити не можна: інакше в адмінку не буде як зайти." }, { status: 422 });
  }
  try {
    const result = parsed.data.action === "reset" ? await resetUser(id) : await deleteUser(id);
    console.log(`admin ${adminId} ${parsed.data.action} ${id}`);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("admin action failed", error);
    return NextResponse.json({ error: "Не вдалося виконати. Подивись журнал сервера." }, { status: 500 });
  }
}
