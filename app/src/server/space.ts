import { eq, sql } from "drizzle-orm";
import { isAdminName } from "./admin";
import { auth } from "./auth";
import { db } from "./db";
import { user, userSettings } from "./db/schema";
import { demoIdOf } from "./demo/id";
import { hasData, seedDemo } from "./demo/seed";

/** The client sends this header with the value "demo" while the Demo tab is on. */
export const SPACE_HEADER = "x-iami-space";

export interface Viewer {
  /** The signed-in person (a guest is one too). AI usage is billed to them. */
  id: string;
  guest: boolean;
  /** May open the admin page. */
  admin: boolean;
  /** Whose data the request reads and writes: the person's own, or their demo sandbox. */
  spaceId: string;
  demo: boolean;
}

/**
 * Who is asking and which data they are looking at.
 * The Demo tab is a sandbox: a separate data owner, filled with the sample life,
 * so trying things there never touches the person's own goals.
 */
export async function getViewer(headers: Headers): Promise<Viewer | null> {
  const result = await auth.api.getSession({ headers });
  if (!result) return null;
  const id = result.user.id;
  const guest = Boolean(result.user.isAnonymous);
  const admin = isAdminName(result.user.username);
  if (headers.get(SPACE_HEADER) !== "demo") return { id, guest, admin, spaceId: id, demo: false };
  return { id, guest, admin, spaceId: await ensureDemoSpace(id), demo: true };
}

const DEMO_FOCUS = "Вивчити англійську до C1 — по кроку щодня";

async function ensureDemoSpace(ownerId: string): Promise<string> {
  const id = demoIdOf(ownerId);
  await db.transaction(async (tx) => {
    // Two first requests at once must not both fill the sandbox.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
    await tx.insert(user).values({ id, name: "Демо", email: `${id}@demo.invalid` }).onConflictDoNothing();
    if (await hasData(tx, id)) return;
    await seedDemo(tx, id);
    const settings = { focus: DEMO_FOCUS, onboardedAt: new Date() };
    await tx.insert(userSettings).values({ userId: id, ...settings }).onConflictDoUpdate({ target: userSettings.userId, set: settings });
  });
  return id;
}

/** Throws the sandbox away; the next request fills it afresh. */
export async function resetDemoSpace(ownerId: string): Promise<void> {
  await db.delete(user).where(eq(user.id, demoIdOf(ownerId)));
}
