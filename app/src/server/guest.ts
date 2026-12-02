import { and, eq, gte, inArray, like, lt, notInArray, sql } from "drizzle-orm";
import { db } from "./db";
import { session, telegramAccounts, user } from "./db/schema";
import { demoIdOf } from "./demo/id";
import { mergeUsers } from "./identity";

/**
 * A guest signed in or signed up: what they made as a guest joins the account.
 * Better Auth removes the guest row itself afterwards.
 */
export async function adoptGuestData(guestId: string, userId: string): Promise<void> {
  await mergeUsers(guestId, userId, { keepSource: true });
}

const GUEST_KEEP_DAYS = 30;

/** Guests who have not come back for a month, and demo sandboxes left without an owner. */
export async function removeStaleGuests(now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - GUEST_KEEP_DAYS * 86_400_000);
  const active = db.select({ id: session.userId }).from(session).where(gte(session.updatedAt, before));
  const gone = await db
    .delete(user)
    .where(
      and(
        eq(user.isAnonymous, true),
        lt(user.createdAt, before),
        notInArray(user.id, active),
        // Someone who came through Telegram has no login either, but the bot knows them: they stay.
        notInArray(user.id, db.select({ id: telegramAccounts.userId }).from(telegramAccounts)),
      ),
    )
    .returning({ id: user.id });
  if (gone.length) await db.delete(user).where(inArray(user.id, gone.map((g) => demoIdOf(g.id))));
  // Sandboxes whose owner was removed some other way.
  await db
    .delete(user)
    .where(and(like(user.id, "demo\\_%"), sql`substr(${user.id}, 6) not in (select id from "user")`));
  return gone.length;
}
