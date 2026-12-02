import { and, desc, eq, gte, lt } from "drizzle-orm";
import type { CompanionTurn } from "@/server/companion/shared";
import { db } from "@/server/db";
import { chatTurns } from "@/server/db/schema";

const RECALL_TURNS = 16;
const RECALL_HOURS = 72;
const KEEP_DAYS = 30;
const MAX_TEXT = 4000;

/** The recent Telegram conversation, oldest first. Older talk is left to the day summaries. */
export async function recall(userId: string): Promise<CompanionTurn[]> {
  const since = new Date(Date.now() - RECALL_HOURS * 3_600_000);
  const rows = await db
    .select({ role: chatTurns.role, text: chatTurns.text })
    .from(chatTurns)
    .where(and(eq(chatTurns.userId, userId), gte(chatTurns.createdAt, since)))
    .orderBy(desc(chatTurns.createdAt), desc(chatTurns.id))
    .limit(RECALL_TURNS);
  return rows.reverse();
}

/** Adds turns in order. Also used for what the bot sends on its own, so a reply to it has context. */
export async function remember(userId: string, ...turns: CompanionTurn[]): Promise<void> {
  if (turns.length === 0) return;
  const now = Date.now();
  await db.insert(chatTurns).values(
    // Distinct timestamps keep the order of turns written together.
    turns.map((turn, i) => ({ userId, role: turn.role, text: turn.text.slice(0, MAX_TEXT), createdAt: new Date(now + i) })),
  );
  await db
    .delete(chatTurns)
    .where(and(eq(chatTurns.userId, userId), lt(chatTurns.createdAt, new Date(now - KEEP_DAYS * 86_400_000))));
}
